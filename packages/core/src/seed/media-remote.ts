/**
 * Remote media seed (Task 23): the pure parts. Given the staged photos it works out which R2
 * objects to upload and the additive SQL that creates their `media` rows and links them to the
 * already-seeded items. `scripts/seed-media-remote.ts` runs it through Wrangler.
 *
 * Guarantees the SQL keeps (tests in media-remote.test.ts run it on a scratch D1):
 *  - Only adds. No DELETE, no DROP, no REPLACE, no transaction statements.
 *  - A `media` row is inserted only `WHERE NOT EXISTS` one with the same R2 key (the natural key;
 *    the key comes from `prepareAsset`, so it is the same one the local seed derives).
 *  - A link (a service/fleet photo, the logo) is written only where the column is still NULL, so
 *    a photo the owner already picked in the admin is never replaced.
 *  - The five gallery items are created only while the gallery has no item at all (the same rule
 *    `applyContentSeed` has for every list kind), so items the owner deleted or reordered are not
 *    brought back as long as the gallery is not empty.
 *  - Every statement sits on one line (D1 `exec` and `--file` treat a newline as the separator)
 *    and every value is a quoted literal or an integer.
 *  - Each created or changed row also gets the audit entry the admin would write, guarded the same
 *    way, so a re-run adds none.
 */
import { assetNames, seedContent, SEED_ACTOR, type AssetName, type SeedContent } from './content'
import { MEDIA_CACHE_CONTROL, type PreparedAsset } from './media'

// ------------------------------------------------------------------ arguments

export type RemoteOptions = {
  apply: boolean
  bucket: string | undefined
  database: string | undefined
  config: string | undefined
  /** Directory of the staged files; the script defaults to `.local-assets/`. */
  assets: string | undefined
}

export type ParsedArgs = { ok: true; options: RemoteOptions } | { ok: false; error: string }

const valueFlags = ['--bucket', '--database', '--config', '--assets'] as const
/** Starts with a letter or digit, so a value can never be read as a flag. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/**
 * `--apply` is opt-in and needs an explicit bucket, database and Wrangler config: there is no
 * default pointing anywhere, so the script cannot hit a wrong target by accident. The backups
 * bucket is refused outright.
 */
export function parseRemoteArgs(argv: readonly string[]): ParsedArgs {
  const options: RemoteOptions = { apply: false, bucket: undefined, database: undefined, config: undefined, assets: undefined }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg === '--apply') {
      options.apply = true
    } else if ((valueFlags as readonly string[]).includes(arg)) {
      const value = argv[++i]
      if (value === undefined || value === '' || value.startsWith('--')) return { ok: false, error: `${arg} needs a value` }
      options[arg.slice(2) as 'bucket' | 'database' | 'config' | 'assets'] = value
    } else {
      return { ok: false, error: `unknown argument "${arg}"` }
    }
  }
  if (options.bucket !== undefined && !NAME.test(options.bucket)) return { ok: false, error: `--bucket "${options.bucket}" is not a bucket name` }
  if (options.database !== undefined && !NAME.test(options.database)) return { ok: false, error: `--database "${options.database}" is not a database name` }
  if (options.bucket !== undefined && /backups/i.test(options.bucket)) return { ok: false, error: 'refusing to write media into a backups bucket' }
  if (options.apply) {
    const missing = (['bucket', 'database', 'config'] as const).filter((k) => options[k] === undefined)
    if (missing.length > 0) return { ok: false, error: `--apply needs ${missing.map((k) => `--${k}`).join(', ')}` }
  }
  return { ok: true, options }
}

// ----------------------------------------------------------------------- SQL

const CONTROL = /[\u0000-\u001f\u007f]/

/** A quoted SQL text literal. Throws on a control character: one statement per line, no NUL. */
export function sqlText(value: string): string {
  if (CONTROL.test(value)) throw new Error(`control character in SQL value: ${JSON.stringify(value)}`)
  return `'${value.replaceAll("'", "''")}'`
}

function sqlInt(value: number | null): string {
  if (value === null) return 'NULL'
  if (!Number.isSafeInteger(value)) throw new Error(`not an integer: ${value}`)
  return String(value)
}

const NOW = 'unixepoch() * 1000'
const mediaId = (key: string) => `(SELECT id FROM media WHERE key = ${sqlText(key)})`
const mediaExists = (key: string) => `EXISTS (SELECT 1 FROM media WHERE key = ${sqlText(key)})`

export type Upload = { name: string; key: string; mime: string; size: number }
export type Link = { target: string; asset: string; key: string }
export type GalleryEntry = { asset: string; key: string; category: string }
export type RemotePlan = {
  uploads: Upload[]
  links: Link[]
  gallery: GalleryEntry[]
  /** `<target> (<asset>)` for each thing left alone because its file was not staged. */
  skipped: string[]
  /** Staged files that are not seed assets and so are not uploaded. */
  ignored: string[]
  statements: string[]
}

type LinkSpec = {
  /** Human label, also what the dry run prints. */
  target: string
  asset: AssetName | undefined
  table: string
  entity: string
  /** Matches the row by its natural key, e.g. `slug = '...'`. */
  where: string
  column: string
}

function linkSpecs(content: SeedContent): LinkSpec[] {
  return [
    { target: 'settings logo', asset: content.settings.logo, table: 'settings', entity: 'settings', where: 'id = 1', column: 'logo_media_id' },
    ...content.services.map((s) => ({
      target: `service ${s.slug}`,
      asset: s.photo,
      table: 'service',
      entity: 'service',
      where: `slug = ${sqlText(s.slug)}`,
      column: 'photo_media_id',
    })),
    ...content.fleet.map((f) => ({
      target: `fleet_item ${f.name}`,
      asset: f.photo,
      table: 'fleet_item',
      entity: 'fleet_item',
      where: `name = ${sqlText(f.name)}`,
      column: 'photo_media_id',
    })),
  ]
}

/** `content` defaults to the real seed; tests pass a modified copy. */
export function buildRemotePlan(assets: readonly PreparedAsset[], content: SeedContent = seedContent): RemotePlan {
  const known = new Set<string>(assetNames)
  const seedAssets = assets.filter((a) => known.has(a.name))
  const ignored = assets.filter((a) => !known.has(a.name)).map((a) => a.name)
  const keyOf = new Map(seedAssets.map((a) => [a.name, a.key]))
  const statements: string[] = []
  const skipped: string[] = []

  // 1. media rows (key is unique, so NOT EXISTS on it is the natural-key guard) + their upload audit entry
  for (const a of seedAssets) {
    const k = sqlText(a.key)
    statements.push(
      `INSERT INTO media (key, mime, size, width, height, created_at) SELECT ${k}, ${sqlText(a.mime)}, ${sqlInt(a.size)}, ${sqlInt(a.width)}, ${sqlInt(a.height)}, ${NOW} WHERE NOT EXISTS (SELECT 1 FROM media WHERE key = ${k});`,
      `INSERT INTO audit_log (actor_email, action, entity, entity_id, at) SELECT ${sqlText(SEED_ACTOR)}, 'upload', 'media', CAST(id AS TEXT), ${NOW} FROM media WHERE key = ${k} AND NOT EXISTS (SELECT 1 FROM audit_log WHERE action = 'upload' AND entity = 'media' AND entity_id = CAST(media.id AS TEXT));`,
    )
  }

  // 2. links on rows that already exist, only where nothing is set yet
  const links: Link[] = []
  for (const spec of linkSpecs(content)) {
    const key = spec.asset ? keyOf.get(spec.asset) : undefined
    if (!spec.asset) continue
    if (!key) {
      skipped.push(`${spec.target} (${spec.asset})`)
      continue
    }
    const guard = `${spec.where} AND ${spec.column} IS NULL AND ${mediaExists(key)}`
    statements.push(
      `INSERT INTO audit_log (actor_email, action, entity, entity_id, at) SELECT ${sqlText(SEED_ACTOR)}, 'update', ${sqlText(spec.entity)}, CAST(id AS TEXT), ${NOW} FROM ${spec.table} WHERE ${guard};`,
      `UPDATE ${spec.table} SET ${spec.column} = ${mediaId(key)}, updated_at = ${NOW} WHERE ${guard};`,
    )
    links.push({ target: spec.target, asset: spec.asset, key })
  }

  // 3. gallery: whole kind only while it is empty, as applyContentSeed does
  const gallery: GalleryEntry[] = []
  for (const g of content.gallery) {
    const key = keyOf.get(g.photo)
    if (!key) {
      skipped.push(`gallery ${g.photo} (${g.photo})`)
      continue
    }
    gallery.push({ asset: g.photo, key, category: g.category })
  }
  if (gallery.length > 0) {
    const rows = gallery
      .map((g, i) => `SELECT ${i} AS sort_order, ${sqlText(g.category)} AS category, ${sqlText(g.key)} AS key`)
      .join(' UNION ALL ')
    statements.push(
      `INSERT INTO gallery_item (status, sort_order, created_at, updated_at, media_id, category) SELECT 'draft', v.sort_order, ${NOW}, ${NOW}, m.id, v.category FROM (${rows}) AS v JOIN media m ON m.key = v.key WHERE NOT EXISTS (SELECT 1 FROM gallery_item);`,
    )
    for (const g of content.gallery) {
      const key = keyOf.get(g.photo)
      if (!key) continue
      statements.push(
        `INSERT INTO audit_log (actor_email, action, entity, entity_id, at) SELECT ${sqlText(SEED_ACTOR)}, 'create', 'gallery_item', CAST(g.id AS TEXT), ${NOW} FROM gallery_item g WHERE g.media_id = ${mediaId(key)} AND NOT EXISTS (SELECT 1 FROM audit_log WHERE action = 'create' AND entity = 'gallery_item' AND entity_id = CAST(g.id AS TEXT));`,
      )
      // Both languages in one statement, and only for an item with no translation yet: an item
      // the owner has edited (even one whose English text was emptied, which deletes that row) is not refilled.
      const locales = (['id', 'en'] as const)
        .map((locale) => `SELECT ${sqlText(locale)} AS locale, ${sqlText(g.translations[locale].caption)} AS caption, ${sqlText(g.translations[locale].alt)} AS alt`)
        .join(' UNION ALL ')
      statements.push(
        `INSERT INTO gallery_item_translation (entity_id, locale, caption, alt) SELECT g.id, v.locale, v.caption, v.alt FROM gallery_item g JOIN (${locales}) AS v WHERE g.media_id = ${mediaId(key)} AND NOT EXISTS (SELECT 1 FROM gallery_item_translation x WHERE x.entity_id = g.id);`,
      )
    }
  }

  return {
    uploads: seedAssets.map((a) => ({ name: a.name, key: a.key, mime: a.mime, size: a.size })),
    links,
    gallery,
    skipped,
    ignored,
    statements,
  }
}

export const renderSql = (plan: RemotePlan): string => plan.statements.join('\n') + '\n'

// -------------------------------------------------------------------- output

export type Target = { bucket: string | undefined; database: string | undefined; config: string | undefined }

export function renderDryRun(plan: RemotePlan, target: Target): string {
  const lines: string[] = ['DRY RUN: nothing is uploaded or written.', '']
  lines.push(`R2 objects (${plan.uploads.length}), bucket ${target.bucket ?? '<not given>'}:`)
  for (const u of plan.uploads) lines.push(`  ${u.key}  ${u.size} bytes  ${u.mime}  (${u.name})`)
  lines.push('', `D1 database ${target.database ?? '<not given>'}:`)
  lines.push(`  ${plan.uploads.length} media rows, each INSERT ... WHERE NOT EXISTS on the key (an existing row is left as it is)`)
  lines.push('  Links, set only where the column is still NULL (a photo the owner picked is never replaced):')
  for (const l of plan.links) lines.push(`    ${l.target}  <-  ${l.asset}`)
  lines.push(`  gallery_item: ${plan.gallery.length} draft items with captions, created only while the gallery is empty:`)
  for (const g of plan.gallery) lines.push(`    ${g.asset}  (${g.category})`)
  lines.push('  audit_log: one entry per created row or link, same as the admin writes')
  for (const s of plan.skipped) lines.push(`  SKIPPED, file not staged: ${s}`)
  for (const i of plan.ignored) lines.push(`  ignored, not a seed asset: ${i}`)
  lines.push('', 'Nothing was uploaded or changed. Nothing is ever deleted.')
  lines.push('To apply: --apply --bucket <name> --database <name> --config <path>')
  return lines.join('\n')
}

// ------------------------------------------------------------ wrangler calls

export function r2PutArgs(o: { bucket: string; key: string; file: string; mime: string; config: string }): string[] {
  return [
    'r2', 'object', 'put', `${o.bucket}/${o.key}`,
    '--file', o.file,
    '--content-type', o.mime,
    '--content-disposition', 'inline',
    '--cache-control', MEDIA_CACHE_CONTROL,
    '--remote', '--config', o.config,
  ]
}

export function d1FileArgs(o: { database: string; file: string; config: string }): string[] {
  return ['d1', 'execute', o.database, '--remote', '--yes', '--file', o.file, '--config', o.config]
}

export function d1QueryArgs(o: { database: string; command: string; config: string }): string[] {
  return ['d1', 'execute', o.database, '--remote', '--json', '--command', o.command, '--config', o.config]
}

/** Read-only: which of these keys already have a `media` row. */
export function presenceQuery(keys: readonly string[]): string {
  return `SELECT key FROM media WHERE key IN (${keys.map(sqlText).join(', ')})`
}

/** The rows of the first result set in `wrangler d1 execute --json` output. */
export function parseD1Rows<T = Record<string, unknown>>(stdout: string): T[] {
  const start = stdout.indexOf('[')
  if (start < 0) throw new Error('no JSON in wrangler d1 output')
  const parsed = JSON.parse(stdout.slice(start)) as { results?: T[] }[]
  return parsed[0]?.results ?? []
}

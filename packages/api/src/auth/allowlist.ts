/**
 * Server-side admin check (spec section 9): the email must be verified by Google
 * and listed in ADMIN_EMAILS (comma-separated, trimmed, case-insensitive).
 * An empty or missing allowlist rejects everyone; there is no wildcard.
 */
export function isAllowedAdmin(email: string, emailVerified: boolean, allowlist: string): boolean {
  if (emailVerified !== true) return false
  const wanted = normalizeEmail(email)
  if (!wanted) return false
  return (allowlist ?? '')
    .split(',')
    .map(normalizeEmail)
    .some((entry) => entry !== '' && entry === wanted)
}

export function normalizeEmail(email: string): string {
  return (email ?? '').trim().toLowerCase()
}

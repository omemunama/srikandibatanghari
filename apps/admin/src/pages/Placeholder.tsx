/** Stand-in until Tasks 13-15 provide the real page for a menu. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">Segera hadir</p>
    </section>
  )
}

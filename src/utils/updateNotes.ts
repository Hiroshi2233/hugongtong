export function splitUpdateNotes(notes: string | undefined | null): string[] {
  if (!notes?.trim()) return ['优化使用体验，修复已知问题']

  const items = notes
    .replace(/\r/g, '')
    .split(/\n+|[；;。：:]+/)
    .map((item) =>
      item
        .replace(/^[\s•·\-*]+/, '')
        .replace(/^\d+[.、)]\s*/, '')
        .trim(),
    )
    .filter(Boolean)

  return items.length ? items.slice(0, 8) : ['优化使用体验，修复已知问题']
}

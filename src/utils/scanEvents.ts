let handler: ((text: string) => void) | null = null

export function setScanHandler(listener: ((text: string) => void) | null): void {
  handler = listener
}

export function publishScan(text: string): void {
  const current = handler
  handler = null
  current?.(text)
}

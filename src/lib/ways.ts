export const WAY_LABELS: Record<string, string> = {
  donate: 'Donate',
  provide: 'Provide',
  shoppingList: 'Shopping list',
}

export function wayLabel(kind: string): string {
  return WAY_LABELS[kind] ?? kind
}

export function safeLink(link: string): string | undefined {
  return /^https?:\/\//i.test(link) ? link : undefined
}

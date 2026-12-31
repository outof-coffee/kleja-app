export const LIMITS = {
  profileName: 64,
  profileDescription: 1000,
  wayNote: 140,
  requestTitle: 120,
  requestText: 1500,
} as const

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const encoder = new TextEncoder()

export function countGraphemes(text: string): number {
  let count = 0
  for (const _ of segmenter.segment(text)) count++
  return count
}

export function validateLength(label: string, text: string, maxGraphemes: number): string | null {
  const graphemes = countGraphemes(text)
  if (graphemes > maxGraphemes) {
    return `${label} must be ${maxGraphemes} characters or fewer (currently ${graphemes}).`
  }
  const maxBytes = maxGraphemes * 10
  if (encoder.encode(text).length > maxBytes) {
    return `${label} exceeds the maximum byte length.`
  }
  return null
}

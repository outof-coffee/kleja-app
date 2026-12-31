import { l } from '@atproto/lex'

const ALPHABET = '234567abcdefghijklmnopqrstuvwxyz'
let lastTimestamp = 0n
const clockId = BigInt(Math.floor(Math.random() * 1024))

function encodeBase32(value: bigint): string {
  let n = value
  let out = ''
  for (let i = 0; i < 13; i++) {
    out = ALPHABET[Number(n & 31n)]! + out
    n >>= 5n
  }
  return out
}

export function nextTid(): l.TidString {
  let nowUs = BigInt(Date.now()) * 1000n
  if (nowUs <= lastTimestamp) nowUs = lastTimestamp + 1n
  lastTimestamp = nowUs
  const packed = ((nowUs & ((1n << 53n) - 1n)) << 10n) | (clockId & 1023n)
  const tid = encodeBase32(packed)
  if (!l.isTidString(tid)) throw new Error(`Generated invalid TID: ${tid}`)
  return tid
}

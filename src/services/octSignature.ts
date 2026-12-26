const KEY_PREFIX = 'Ys3yx=j7'
const IV = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
].map((value) => value | 0)
const PERMUTATION = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8]
const CHUNK_START = 1
const CHUNK_END = 2
const PARENT = 4
const ROOT = 8
const KEYED_HASH = 16

function rotr(value: number, bits: number): number {
  return ((value >>> bits) | (value << (32 - bits))) | 0
}

function words(bytes: number[], offset: number, length: number): number[] {
  const result = new Array<number>(16).fill(0)
  for (let index = 0; index < length; index += 1) {
    const word = index >> 2
    result[word] = (result[word] | ((bytes[offset + index] & 255) << (8 * (index & 3)))) | 0
  }
  return result
}

function compress(
  cv: number[],
  block: number[],
  counter: number,
  length: number,
  flags: number,
): number[] {
  const state = [
    cv[0], cv[1], cv[2], cv[3], cv[4], cv[5], cv[6], cv[7],
    IV[0], IV[1], IV[2], IV[3],
    counter | 0,
    Math.floor(counter / 0x100000000) | 0,
    length | 0,
    flags | 0,
  ]
  let message = block.slice()
  const g = (a: number, b: number, c: number, d: number, x: number, y: number) => {
    state[a] = (state[a] + state[b] + x) | 0
    state[d] = rotr(state[d] ^ state[a], 16)
    state[c] = (state[c] + state[d]) | 0
    state[b] = rotr(state[b] ^ state[c], 12)
    state[a] = (state[a] + state[b] + y) | 0
    state[d] = rotr(state[d] ^ state[a], 8)
    state[c] = (state[c] + state[d]) | 0
    state[b] = rotr(state[b] ^ state[c], 7)
  }
  for (let round = 0; round < 7; round += 1) {
    g(0, 4, 8, 12, message[0], message[1])
    g(1, 5, 9, 13, message[2], message[3])
    g(2, 6, 10, 14, message[4], message[5])
    g(3, 7, 11, 15, message[6], message[7])
    g(0, 5, 10, 15, message[8], message[9])
    g(1, 6, 11, 12, message[10], message[11])
    g(2, 7, 8, 13, message[12], message[13])
    g(3, 4, 9, 14, message[14], message[15])
    message = PERMUTATION.map((index) => message[index])
  }
  return Array.from({ length: 16 }, (_, index) =>
    index < 8 ? (state[index] ^ state[index + 8]) | 0 : (state[index] ^ cv[index - 8]) | 0,
  )
}

interface BlakeOutput {
  cv: number[]
  block: number[]
  counter: number
  blockLength: number
  flags: number
}

function chaining(output: BlakeOutput): number[] {
  return compress(
    output.cv,
    output.block,
    output.counter,
    output.blockLength,
    output.flags,
  ).slice(0, 8)
}

function root(output: BlakeOutput): number[] {
  const result = compress(output.cv, output.block, 0, output.blockLength, output.flags | ROOT)
  const bytes = new Array<number>(32)
  for (let index = 0; index < 32; index += 1) {
    bytes[index] = (result[index >> 2] >>> (8 * (index & 3))) & 0xff
  }
  return bytes
}

function highestOneBit(value: number): number {
  if (value <= 0) return 0
  return 1 << (31 - Math.clz32(value))
}

function utf8Bytes(text: string): number[] {
  const out: number[] = []
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00)
        i += 1
      }
    }
    if (code <= 0x7f) {
      out.push(code)
    } else if (code <= 0x7ff) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code <= 0xffff) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    }
  }
  return out
}

function keyedBlake3(key: number[], input: number[]): number[] {
  const keyWords = words(key, 0, key.length).slice(0, 8)
  const chunks = Math.max(1, Math.floor((input.length + 1023) / 1024))

  const subtree = (first: number, count: number): BlakeOutput => {
    if (count === 1) {
      const offset = first * 1024
      const length = Math.min(1024, input.length - offset)
      const blocks = Math.max(1, Math.floor((length + 63) / 64))
      let cv = keyWords
      for (let index = 0; index < blocks; index += 1) {
        const blockLength = Math.min(64, length - index * 64)
        const flags =
          KEYED_HASH |
          (index === 0 ? CHUNK_START : 0) |
          (index === blocks - 1 ? CHUNK_END : 0)
        const output: BlakeOutput = {
          cv,
          block: words(input, offset + index * 64, blockLength),
          counter: first,
          blockLength,
          flags,
        }
        if (index === blocks - 1) return output
        cv = chaining(output)
      }
      throw new Error('Missing BLAKE3 chunk')
    }
    const leftCount = highestOneBit(count - 1)
    const left = chaining(subtree(first, leftCount))
    const right = chaining(subtree(first + leftCount, count - leftCount))
    return {
      cv: keyWords,
      block: left.concat(right),
      counter: 0,
      blockLength: 64,
      flags: KEYED_HASH | PARENT,
    }
  }
  return root(subtree(0, chunks))
}

function toHex(bytes: number[]): string {
  return bytes.map((value) => (value & 0xff).toString(16).padStart(2, '0')).join('')
}

export function octSign(
  payload: string,
  keySource: string,
  endpoint: string,
  bucketSeconds: number,
): string {
  const middleStart = Math.trunc((keySource.length - 8) / 2)
  const middle = keySource.substring(middleStart, middleStart + 8)
  const path = endpoint
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .padStart(8, '0')
    .slice(-8)
  const bucket = String(bucketSeconds).padStart(8, '0').slice(-8)
  const key = KEY_PREFIX + bucket + middle + path
  const digest = keyedBlake3(utf8Bytes(key), utf8Bytes(payload))
  return toHex(digest.slice(0, 16))
}

function formUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, '+')
    .replace(/~/g, '%7E')
}

export const LIFE798_APP_VERSION = '3.1.10'
export const LIFE798_APP_UA = 'Android_ilife798_3.1.10'
export const LIFE798_LOGIN_PATH = '/api/v1/acc/login'
export const LIFE798_DEV_START_PATH = '/api/v1/dev/start'
export const LIFE798_DEV_END_PATH = '/api/v1/dev/end'

export function life798LoginSign(phone: string, smsCode: string, timeMs: number): string {
  const bucketSeconds = Math.floor(timeMs / 30000) * 30
  return octSign(`authCode=${smsCode}&un=${phone}`, phone, LIFE798_LOGIN_PATH, bucketSeconds)
}

export function life798DeviceSign(
  query: Record<string, string>,
  token: string,
  uid: string,
  endpoint: string,
  serverTimeMs: number,
): string | null {
  if (serverTimeMs <= 0) return null
  if (token.length < 8 || /[^\x21-\x7e]/.test(token)) return null
  if (uid.length < 8 || !uid.trim()) return null
  const bucketSeconds = Math.floor(serverTimeMs / 30000) * 30
  const normalized = Object.keys(query)
    .sort()
    .flatMap((key) => {
      const value = query[key]
      if (key === 'args') {
        return value && value.trim() ? [`args=${formUrlEncode(value)}`] : []
      }
      return [`${key}=${value}`]
    })
    .join('&')
  const payload = normalized + bucketSeconds + token.slice(-8) + uid.slice(-8)
  return octSign(payload, token, endpoint, bucketSeconds)
}

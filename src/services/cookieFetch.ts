import { fetch as expoFetch } from 'expo/fetch'

export type CookieJar = Record<string, string>

export interface CookieFetchInit {
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
  signal?: AbortSignal
}

export function cookieHeader(jar?: CookieJar | null): string {
  if (!jar) return ''
  return Object.entries(jar)
    .filter(([name, value]) => Boolean(name) && Boolean(value))
    .map(([name, value]) => `${name}=${value}`)
    .join('; ')
}

export function parseCookieString(raw?: string | null): CookieJar {
  const jar: CookieJar = {}
  if (!raw) return jar
  for (const part of raw.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    const name = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (name) jar[name] = value
  }
  return jar
}

function splitCombinedSetCookie(value: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] !== ',') continue
    if (value[i + 1] !== ' ') continue
    const rest = value.slice(i + 2)
    if (/^[!#$%&'*+.^_`|~0-9A-Za-z-]+=/.test(rest)) {
      out.push(value.slice(start, i).trim())
      start = i + 2
    }
  }
  const tail = value.slice(start).trim()
  if (tail) out.push(tail)
  return out
}

export function extractSetCookies(res: unknown): string[] {
  const out: string[] = []
  try {
    const raw = (res as { _rawHeaders?: unknown })._rawHeaders
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (!Array.isArray(entry) || entry.length < 2) continue
        if (String(entry[0]).toLowerCase() === 'set-cookie') out.push(String(entry[1]))
      }
    }
  } catch {
    /* 忽略内部头访问失败 */
  }
  if (out.length) return out
  try {
    const headers = (res as { headers?: unknown }).headers as
      | { getSetCookie?: () => string[]; get?: (name: string) => string | null }
      | undefined
    if (headers && typeof headers.getSetCookie === 'function') {
      const list = headers.getSetCookie()
      if (Array.isArray(list) && list.length) return list
    }
    const single = headers && typeof headers.get === 'function' ? headers.get('set-cookie') : null
    if (single) return splitCombinedSetCookie(single)
  } catch {
    /* 忽略 */
  }
  return out
}

export function mergeSetCookies(jar: CookieJar | undefined, setCookies: string[]): CookieJar {
  const next: CookieJar = { ...(jar ?? {}) }
  for (const raw of setCookies) {
    const first = raw.split(';')[0]?.trim() ?? ''
    const index = first.indexOf('=')
    if (index <= 0) continue
    const name = first.slice(0, index).trim()
    const value = first.slice(index + 1).trim()
    if (!name) continue
    if (!value || value.toLowerCase() === 'deleted') delete next[name]
    else next[name] = value
  }
  return next
}

export async function cookieFetch(
  url: string,
  init: CookieFetchInit,
  jar?: CookieJar,
  onJar?: (next: CookieJar) => void,
): Promise<{ res: Awaited<ReturnType<typeof expoFetch>>; jar: CookieJar }> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) }
  const cookie = cookieHeader(jar)
  if (cookie && !Object.keys(headers).some((key) => key.toLowerCase() === 'cookie')) {
    headers['Cookie'] = cookie
  }
  const res = await expoFetch(url, {
    method: init.method ?? 'GET',
    headers,
    body: init.body,
    signal: init.signal,
    // 关闭原生 CookieManager 的隐式 Cookie，避免旧会话覆盖这里显式维护的 CookieJar。
    credentials: 'omit',
  })
  const next = mergeSetCookies(jar, extractSetCookies(res))
  onJar?.(next)
  return { res, jar: next }
}

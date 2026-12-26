import AsyncStorage from '@react-native-async-storage/async-storage'
import { fromByteArray, toByteArray } from 'base64-js'
import { ANNOUNCEMENT_BRANCH, ANNOUNCEMENT_REPO } from './announcement'
import { GITHUB_MIRROR_PREFIXES, PROJECT_URL } from '../config'

const GITHUB_API = 'https://api.github.com'
export const DONATION_PATH = 'announcements/donation.json'
const REMOTE_CACHE_KEY = 'hgt.donation.remote.v1'
const DRAFT_KEY = 'hgt.donation.draft.v1'

export interface DonationConfig {
  schema: 1
  text: string
  url: string
  hidden: boolean
  updatedAt: number
}

export function defaultDonationConfig(): DonationConfig {
  return {
    schema: 1,
    text: '捐助开发者',
    url: PROJECT_URL,
    hidden: false,
    updatedAt: 0,
  }
}

export function normalizeDonationConfig(raw: unknown): DonationConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const text = typeof data.text === 'string' ? data.text.trim().slice(0, 40) : ''
  const url = typeof data.url === 'string' ? data.url.trim().slice(0, 500) : ''
  if (!text) return null
  return {
    schema: 1,
    text,
    url,
    hidden: data.hidden === true,
    updatedAt: typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt) ? data.updatedAt : 0,
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function publicHeaders(): Record<string, string> {
  return {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'hugongtong-app',
    'Cache-Control': 'no-cache',
  }
}

export async function fetchDonationConfig(): Promise<DonationConfig> {
  const stamp = String(Date.now())
  const rawUrl = `https://raw.githubusercontent.com/${ANNOUNCEMENT_REPO}/${ANNOUNCEMENT_BRANCH}/${DONATION_PATH}?t=${stamp}`
  const sources = [
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${DONATION_PATH}?ref=${ANNOUNCEMENT_BRANCH}&t=${stamp}`,
    `https://gcore.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${DONATION_PATH}?t=${stamp}`,
    ...GITHUB_MIRROR_PREFIXES.map((prefix) => `${prefix}${rawUrl}`),
    rawUrl,
  ]
  let cached: DonationConfig | null = null
  try {
    const raw = await AsyncStorage.getItem(REMOTE_CACHE_KEY)
    if (raw) cached = normalizeDonationConfig(JSON.parse(raw))
  } catch {
    cached = null
  }
  for (const url of sources) {
    try {
      const res = await fetchWithTimeout(url, { headers: publicHeaders() }, 6000)
      if (!res.ok) continue
      const parsed = normalizeDonationConfig(JSON.parse(await res.text()))
      if (!parsed) continue
      if (cached && parsed.updatedAt < cached.updatedAt) continue
      await AsyncStorage.setItem(REMOTE_CACHE_KEY, JSON.stringify(parsed)).catch(() => undefined)
      return parsed
    } catch {
      /* 尝试下一个来源 */
    }
  }
  return cached ?? defaultDonationConfig()
}

export async function loadDonationDraft(): Promise<DonationConfig> {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY)
    if (raw) {
      const parsed = normalizeDonationConfig(JSON.parse(raw))
      if (parsed) return parsed
    }
  } catch {
    /* 忽略损坏草稿 */
  }
  return defaultDonationConfig()
}

export async function saveDonationDraft(draft: DonationConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* 忽略写入失败 */
  }
}

function utf8Encode(input: string): Uint8Array {
  const encoded = encodeURIComponent(input)
  const bytes: number[] = []
  for (let i = 0; i < encoded.length; i += 1) {
    const ch = encoded[i]
    if (ch === '%') {
      bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16))
      i += 2
    } else {
      bytes.push(ch.charCodeAt(0))
    }
  }
  return new Uint8Array(bytes)
}

function utf8Decode(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 1) {
    out += `%${bytes[i].toString(16).padStart(2, '0')}`
  }
  try {
    return decodeURIComponent(out)
  } catch {
    return ''
  }
}

async function fetchRemoteFile(
  token: string,
  raw: boolean,
): Promise<{ kind: 'missing' } | { kind: 'ok'; text: string; sha: string }> {
  const res = await fetchWithTimeout(
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${DONATION_PATH}?ref=${ANNOUNCEMENT_BRANCH}&t=${Date.now()}`,
    {
      headers: {
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'hugongtong-app',
        'Cache-Control': 'no-cache',
      },
    },
    12000,
  )
  if (res.status === 404) return { kind: 'missing' }
  if (!res.ok) throw new Error(`GitHub 请求失败（${res.status}）`)
  if (raw) return { kind: 'ok', text: await res.text(), sha: '' }
  const data = (await res.json()) as { content?: string; sha?: string }
  const base64 = String(data.content ?? '').replace(/\s+/g, '')
  let text = ''
  if (base64) {
    try {
      text = utf8Decode(toByteArray(base64))
    } catch {
      text = ''
    }
  }
  return { kind: 'ok', text, sha: String(data.sha ?? '') }
}

export async function fetchRemoteDonationForAdmin(
  token: string,
): Promise<DonationConfig | null> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先配置 GitHub 令牌')
  const file = await fetchRemoteFile(trimmed, true)
  if (file.kind === 'missing') return null
  return normalizeDonationConfig(JSON.parse(file.text))
}

export function validateDonationConfig(config: DonationConfig): string | null {
  if (!config.text.trim()) return '请填写按钮显示文字'
  const url = config.url.trim()
  if (!url) return '请填写点击跳转链接'
  if (!/^https?:\/\//i.test(url)) return '跳转链接需以 http:// 或 https:// 开头'
  return null
}

export async function publishDonationConfig(
  draft: DonationConfig,
  token: string,
): Promise<DonationConfig> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先配置 GitHub 令牌')
  const problem = validateDonationConfig(draft)
  if (problem) throw new Error(problem)
  const published: DonationConfig = {
    schema: 1,
    text: draft.text.trim().slice(0, 40),
    url: draft.url.trim().slice(0, 500),
    hidden: draft.hidden === true,
    updatedAt: Date.now(),
  }
  const base64 = fromByteArray(utf8Encode(`${JSON.stringify(published, null, 2)}\n`))
  const put = async (sha: string): Promise<Response> => {
    const payload: Record<string, unknown> = {
      message: `捐助按钮: ${published.hidden ? '隐藏' : published.text}`,
      content: base64,
      branch: ANNOUNCEMENT_BRANCH,
    }
    if (sha) payload.sha = sha
    return fetchWithTimeout(
      `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${DONATION_PATH}`,
      {
        method: 'PUT',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${trimmed}`,
          'User-Agent': 'hugongtong-app',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
      20000,
    )
  }
  const existing = await fetchRemoteFile(trimmed, false)
  let res = await put(existing.kind === 'ok' ? existing.sha : '')
  if (res.status === 409 && existing.kind === 'ok') {
    const latest = await fetchRemoteFile(trimmed, false)
    if (latest.kind === 'ok') res = await put(latest.sha)
  }
  if (!res.ok) throw new Error(`GitHub 请求失败（${res.status}）`)
  await AsyncStorage.setItem(REMOTE_CACHE_KEY, JSON.stringify(published)).catch(() => undefined)
  await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(published)).catch(() => undefined)
  return published
}

import AsyncStorage from '@react-native-async-storage/async-storage'
import { fromByteArray, toByteArray } from 'base64-js'
import { ANNOUNCEMENT_BRANCH, ANNOUNCEMENT_REPO } from './announcement'
import { normalizeHexColor } from '../utils/richText'
import { GITHUB_MIRROR_PREFIXES } from '../config'

const GITHUB_API = 'https://api.github.com'
export const BANNER_PATH = 'announcements/banner.json'
const JSDELIVR_PURGE = `https://purge.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${BANNER_PATH}`
const DEV_URL = (process.env.EXPO_PUBLIC_BANNER_URL ?? '').trim()

const REMOTE_CACHE_KEY = 'hgt.banner.remote.v1'
const DISMISSED_KEY = 'hgt.banner.dismissed.v1'
const DRAFT_KEY = 'hgt.banner.draft.v1'

export const DEFAULT_BANNER_BG = '#0d9488'
export const DEFAULT_BANNER_TEXT = '#ffffff'

export const BANNER_BG_PRESETS = [
  '#0d9488',
  '#2563eb',
  '#7c3aed',
  '#d97706',
  '#dc2626',
  '#0f172a',
  '#f1f5f9',
]
export const BANNER_TEXT_PRESETS = ['#ffffff', '#0f172a', '#fef08a', '#fde68a', '#fecaca', '#bbf7d0']

export interface TimetableBanner {
  schema: 1
  id: string
  enabled: boolean
  text: string
  bgColor: string
  textColor: string
  dismissible: boolean
  publishedAt: number
}

export function emptyBanner(): TimetableBanner {
  return {
    schema: 1,
    id: '',
    enabled: true,
    text: '',
    bgColor: DEFAULT_BANNER_BG,
    textColor: DEFAULT_BANNER_TEXT,
    dismissible: true,
    publishedAt: 0,
  }
}

export function normalizeBanner(raw: unknown): TimetableBanner | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const id = typeof data.id === 'string' ? data.id.trim() : ''
  const text = typeof data.text === 'string' ? data.text.trim() : ''
  if (!id || !text) return null
  const publishedAt = Number(data.publishedAt)
  return {
    schema: 1,
    id,
    enabled: data.enabled !== false,
    text: text.slice(0, 300),
    bgColor:
      normalizeHexColor(typeof data.bgColor === 'string' ? data.bgColor : '') ??
      DEFAULT_BANNER_BG,
    textColor:
      normalizeHexColor(typeof data.textColor === 'string' ? data.textColor : '') ??
      DEFAULT_BANNER_TEXT,
    dismissible: data.dismissible !== false,
    publishedAt: Number.isFinite(publishedAt) ? publishedAt : Date.now(),
  }
}

function normalizeBannerDraft(raw: unknown): TimetableBanner {
  if (!raw || typeof raw !== 'object') return emptyBanner()
  const data = raw as Record<string, unknown>
  const asString = (value: unknown, max: number) =>
    typeof value === 'string' ? value.slice(0, max) : ''
  return {
    schema: 1,
    id: asString(data.id, 80),
    enabled: data.enabled !== false,
    text: asString(data.text, 300),
    bgColor: asString(data.bgColor, 16) || DEFAULT_BANNER_BG,
    textColor: asString(data.textColor, 16) || DEFAULT_BANNER_TEXT,
    dismissible: data.dismissible !== false,
    publishedAt: Number(data.publishedAt) || 0,
  }
}

function utf8Encode(input: string): Uint8Array {
  const bytes: number[] = []
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00)
        i += 1
      }
    }
    if (code < 0x80) bytes.push(code)
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    }
  }
  return new Uint8Array(bytes)
}

function utf8Decode(bytes: Uint8Array): string {
  let out = ''
  let i = 0
  while (i < bytes.length) {
    const first = bytes[i++]
    let code = first
    if (first >= 0xf0 && i + 2 < bytes.length) {
      code =
        ((first & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f)
    } else if (first >= 0xe0 && i + 1 < bytes.length) {
      code = ((first & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f)
    } else if (first >= 0xc0 && i < bytes.length) {
      code = ((first & 0x1f) << 6) | (bytes[i++] & 0x3f)
    }
    out += String.fromCodePoint(code)
  }
  return out
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function publicHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'hugongtong-app',
    'Cache-Control': 'no-cache',
  }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

/** 按优先级请求课表横幅：GitHub API（最新）→ jsDelivr → 加速镜像 → raw，避免旧横幅回跳。 */
export async function fetchTimetableBanner(): Promise<TimetableBanner | null> {
  const stamp = String(Date.now())
  const rawUrl = `https://raw.githubusercontent.com/${ANNOUNCEMENT_REPO}/${ANNOUNCEMENT_BRANCH}/${BANNER_PATH}?t=${stamp}`
  const sources: string[] = []
  if (DEV_URL) sources.push(DEV_URL)
  sources.push(
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${BANNER_PATH}?ref=${ANNOUNCEMENT_BRANCH}&t=${stamp}`,
    `https://gcore.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${BANNER_PATH}?t=${stamp}`,
    `https://fastly.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${BANNER_PATH}?t=${stamp}`,
    ...GITHUB_MIRROR_PREFIXES.map((prefix) => `${prefix}${rawUrl}`),
    rawUrl,
  )

  let cached: TimetableBanner | null = null
  try {
    const raw = await AsyncStorage.getItem(REMOTE_CACHE_KEY)
    if (raw) cached = normalizeBanner(JSON.parse(raw))
  } catch {
    cached = null
  }

  for (const url of sources) {
    try {
      const res = await fetchWithTimeout(url, { headers: publicHeaders() }, 6000)
      if (!res.ok) continue
      const result = normalizeBanner(JSON.parse(await res.text()))
      if (!result) continue
      // 忽略旧缓存响应，避免“新横幅显示后又跳回旧横幅”。
      if (cached && result.id !== cached.id && result.publishedAt < cached.publishedAt) continue
      await AsyncStorage.setItem(REMOTE_CACHE_KEY, JSON.stringify(result)).catch(() => undefined)
      return result
    } catch {
      /* 尝试下一个来源 */
    }
  }
  return cached
}

export async function getDismissedBannerId(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(DISMISSED_KEY)) ?? ''
  } catch {
    return ''
  }
}

export async function dismissBanner(id: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_KEY, id)
  } catch {
    /* 忽略写入失败 */
  }
}

export async function loadBannerDraft(): Promise<TimetableBanner> {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY)
    if (raw) return normalizeBannerDraft(JSON.parse(raw))
  } catch {
    /* 忽略损坏草稿 */
  }
  return emptyBanner()
}

export async function saveBannerDraft(draft: TimetableBanner): Promise<void> {
  try {
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* 忽略写入失败 */
  }
}

export function validateBannerForPublish(draft: TimetableBanner): string | null {
  if (!draft.text.trim()) return '请填写横幅内容'
  if (!normalizeHexColor(draft.bgColor)) return '竖线颜色需要是 #RGB 或 #RRGGBB 格式'
  if (!normalizeHexColor(draft.textColor)) return '字体颜色需要是 #RGB 或 #RRGGBB 格式'
  return null
}

async function describeGithubError(res: Response): Promise<string> {
  let detail = ''
  try {
    const data = (await res.json()) as { message?: string }
    if (data?.message) detail = `：${data.message}`
  } catch {
    /* 忽略解析失败 */
  }
  if (res.status === 401) return `GitHub 令牌无效或已过期（401${detail}）`
  if (res.status === 403) return `GitHub 拒绝访问，请确认令牌有仓库 Contents 读写权限（403${detail}）`
  if (res.status === 404) return `找不到仓库或路径（404${detail}）`
  if (res.status === 409) return `线上横幅刚被其他操作修改，请重试发布（409）`
  return `GitHub 请求失败（${res.status}${detail}）`
}

async function fetchRemoteBannerFile(
  token: string,
  raw: boolean,
): Promise<{ kind: 'missing' } | { kind: 'ok'; text: string; sha: string }> {
  const res = await fetchWithTimeout(
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${BANNER_PATH}?ref=${ANNOUNCEMENT_BRANCH}&t=${Date.now()}`,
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
  if (!res.ok) throw new Error(await describeGithubError(res))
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

export async function fetchRemoteBannerForAdmin(
  token: string,
): Promise<{ banner: TimetableBanner | null }> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先配置 GitHub 令牌')
  const file = await fetchRemoteBannerFile(trimmed, true)
  if (file.kind === 'missing') return { banner: null }
  try {
    return { banner: normalizeBanner(JSON.parse(file.text)) }
  } catch {
    throw new Error('线上横幅不是有效的 JSON')
  }
}

function utf8ToBase64(text: string): string {
  return fromByteArray(utf8Encode(text))
}

/** 发布课表横幅：写入 GitHub 仓库的 announcements/banner.json，每次生成新 ID。 */
export async function publishBanner(
  draft: TimetableBanner,
  token: string,
): Promise<TimetableBanner> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先配置 GitHub 令牌')
  const problem = validateBannerForPublish(draft)
  if (problem) throw new Error(problem)

  const published = normalizeBanner({
    ...draft,
    id: `bnr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    publishedAt: Date.now(),
    text: draft.text.trim(),
    bgColor: normalizeHexColor(draft.bgColor) ?? DEFAULT_BANNER_BG,
    textColor: normalizeHexColor(draft.textColor) ?? DEFAULT_BANNER_TEXT,
  })
  if (!published) throw new Error('横幅内容不完整，无法发布')

  const base64 = utf8ToBase64(`${JSON.stringify(published, null, 2)}\n`)

  const put = async (sha: string): Promise<Response> => {
    const payload: Record<string, unknown> = {
      message: `课表横幅: ${published.text.slice(0, 30)}`,
      content: base64,
      branch: ANNOUNCEMENT_BRANCH,
    }
    if (sha) payload.sha = sha
    return fetchWithTimeout(
      `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${BANNER_PATH}`,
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

  let sha = ''
  const existing = await fetchRemoteBannerFile(trimmed, false)
  if (existing.kind === 'ok') sha = existing.sha

  let res = await put(sha)
  if (res.status === 409 && existing.kind === 'ok') {
    const latest = await fetchRemoteBannerFile(trimmed, false)
    if (latest.kind === 'ok') res = await put(latest.sha)
  }
  if (!res.ok) throw new Error(await describeGithubError(res))

  await AsyncStorage.setItem(REMOTE_CACHE_KEY, JSON.stringify(published)).catch(
    () => undefined,
  )
  await fetchWithTimeout(
    `${JSDELIVR_PURGE}?t=${Date.now()}`,
    { headers: { 'User-Agent': 'hugongtong-app' } },
    6000,
  ).catch(() => undefined)

  return published
}

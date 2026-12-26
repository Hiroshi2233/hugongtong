import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { fromByteArray, toByteArray } from 'base64-js'
import { sha256 } from 'js-sha256'
import { GITHUB_MIRROR_PREFIXES } from '../config'
import { normalizeHexColor } from '../utils/richText'

export const ANNOUNCEMENT_REPO = 'Hiroshi2233/hugongtong'
export const ANNOUNCEMENT_BRANCH = 'main'
export const ANNOUNCEMENT_PATH = 'announcements/current.json'

const GITHUB_API = 'https://api.github.com'
const JSDELIVR_PURGE = `https://purge.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${ANNOUNCEMENT_PATH}`
const DEV_URL = (process.env.EXPO_PUBLIC_ANNOUNCEMENT_URL ?? '').trim()

const REMOTE_CACHE_KEY = 'hgt.announcement.remote.v1'
const MUTED_KEY = 'hgt.announcement.muted.v1'
const DRAFT_KEY = 'hgt.announcement.draft.v1'
const ADMIN_UNLOCK_KEY = 'hgt.announcement.admin.unlocked.v1'
const GITHUB_TOKEN_KEY = 'hgt.announcement.github.token.v1'

export const ADMIN_PASSCODE_HASH =
  '93b952aeb9f7a04b6c12a0994c125077a598457334fd0a8e10f37be7377d1d9d'

export type AnnouncementActionType = 'webview' | 'external' | 'route' | 'copy' | 'toast'

export interface AnnouncementAction {
  id: string
  enabled: boolean
  label: string
  type: AnnouncementActionType
  value: string
}

export interface Announcement {
  schema: 1
  id: string
  enabled: boolean
  title: string
  titleSize: number
  titleBold: boolean
  titleItalic: boolean
  titleColor: string
  content: string
  publishedAt: number
  allowNever: boolean
  neverLabel: string
  closeLabel: string
  showCloseIcon: boolean
  showConfirmButton: boolean
  actions: AnnouncementAction[]
}

export interface AnnouncementRouteOption {
  key: string
  label: string
  route: string
}

export const ANNOUNCEMENT_ROUTE_OPTIONS: AnnouncementRouteOption[] = [
  { key: 'timetable', label: '课表', route: '/timetable' },
  { key: 'utility', label: '水电中心', route: '/(tabs)/utility' },
  { key: 'charge', label: '生活中心', route: '/(tabs)/charge' },
  { key: 'services', label: '服务大厅', route: '/(tabs)/services' },
  { key: 'profile', label: '我的', route: '/(tabs)/profile' },
  { key: 'appearance', label: '外观与主题', route: '/appearance' },
  { key: 'import', label: '课表导入', route: '/import' },
  { key: 'scan', label: '扫一扫', route: '/scan' },
  { key: 'deepseek', label: 'DeepSeek', route: '/deepseek' },
  { key: 'legal', label: '协议与隐私', route: '/legal' },
]

export const ANNOUNCEMENT_ACTION_TYPES: {
  type: AnnouncementActionType
  label: string
}[] = [
  { type: 'webview', label: '应用内网页' },
  { type: 'external', label: '外部浏览器' },
  { type: 'route', label: '跳转页面' },
  { type: 'copy', label: '复制文本' },
  { type: 'toast', label: '吐司提示' },
]

const ACTION_TYPES = new Set<string>(ANNOUNCEMENT_ACTION_TYPES.map((item) => item.type))

export function emptyAnnouncement(): Announcement {
  return {
    schema: 1,
    id: '',
    enabled: true,
    title: '',
    titleSize: 17,
    titleBold: true,
    titleItalic: false,
    titleColor: '',
    content: '',
    publishedAt: 0,
    allowNever: true,
    neverLabel: '不再提醒',
    closeLabel: '我知道了',
    showCloseIcon: true,
    showConfirmButton: true,
    actions: [],
  }
}

export function newAction(): AnnouncementAction {
  return {
    id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    enabled: true,
    label: '',
    type: 'webview',
    value: '',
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
    if (code < 0x80) {
      bytes.push(code)
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code < 0x10000) {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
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
      code =
        ((first & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f)
    } else if (first >= 0xc0 && i < bytes.length) {
      code = ((first & 0x1f) << 6) | (bytes[i++] & 0x3f)
    }
    out += String.fromCodePoint(code)
  }
  return out
}

function encodeBase64Utf8(text: string): string {
  return fromByteArray(utf8Encode(text))
}

function decodeBase64Utf8(base64: string): string {
  const clean = base64.replace(/\s+/g, '')
  if (!clean) return ''
  return utf8Decode(toByteArray(clean))
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export function normalizeAnnouncement(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const id = asString(data.id).trim()
  const title = asString(data.title).trim()
  const content = asString(data.content).trim()
  if (!id || !title || !content) return null
  const actionsRaw = Array.isArray(data.actions) ? data.actions : []
  const actions: AnnouncementAction[] = []
  actionsRaw.slice(0, 12).forEach((item, index) => {
    if (!item || typeof item !== 'object') return
    const action = item as Record<string, unknown>
    const type = asString(action.type)
    const label = asString(action.label).trim().slice(0, 40)
    const value = asString(action.value).trim().slice(0, 2000)
    if (!ACTION_TYPES.has(type) || !label || !value) return
    actions.push({
      id: asString(action.id).trim() || `act-${index}`,
      enabled: action.enabled !== false,
      label,
      type: type as AnnouncementActionType,
      value,
    })
  })
  const publishedAt = Number(data.publishedAt)
  return {
    schema: 1,
    id,
    enabled: data.enabled !== false,
    title: title.slice(0, 80),
    titleSize: Math.max(14, Math.min(26, Number(data.titleSize) || 17)),
    titleBold: data.titleBold !== false,
    titleItalic: data.titleItalic === true,
    titleColor: normalizeHexColor(asString(data.titleColor)) ?? '',
    content: content.slice(0, 4000),
    publishedAt: Number.isFinite(publishedAt) ? publishedAt : Date.now(),
    allowNever: data.allowNever !== false,
    neverLabel: asString(data.neverLabel).trim().slice(0, 20) || '不再提醒',
    closeLabel: asString(data.closeLabel).trim().slice(0, 20) || '我知道了',
    showCloseIcon: data.showCloseIcon !== false,
    showConfirmButton: data.showConfirmButton !== false,
    actions,
  }
}

function requestHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'hugongtong-app',
    'Cache-Control': 'no-cache',
  }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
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

/** 按优先级请求线上公告：GitHub API（最新）→ jsDelivr → 加速镜像 → raw，避免旧缓存抢先。 */
export async function fetchAnnouncement(): Promise<Announcement | null> {
  const stamp = String(Date.now())
  const rawUrl = `https://raw.githubusercontent.com/${ANNOUNCEMENT_REPO}/${ANNOUNCEMENT_BRANCH}/${ANNOUNCEMENT_PATH}?t=${stamp}`
  const sources: string[] = []
  if (DEV_URL) sources.push(DEV_URL)
  sources.push(
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${ANNOUNCEMENT_PATH}?ref=${ANNOUNCEMENT_BRANCH}&t=${stamp}`,
    `https://gcore.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${ANNOUNCEMENT_PATH}?t=${stamp}`,
    `https://fastly.jsdelivr.net/gh/${ANNOUNCEMENT_REPO}@${ANNOUNCEMENT_BRANCH}/${ANNOUNCEMENT_PATH}?t=${stamp}`,
    ...GITHUB_MIRROR_PREFIXES.map((prefix) => `${prefix}${rawUrl}`),
    rawUrl,
  )

  let cached: Announcement | null = null
  try {
    const raw = await AsyncStorage.getItem(REMOTE_CACHE_KEY)
    if (raw) cached = normalizeAnnouncement(JSON.parse(raw))
  } catch {
    cached = null
  }

  for (const url of sources) {
    try {
      const res = await fetchWithTimeout(url, { headers: requestHeaders() }, 6000)
      if (!res.ok) continue
      const result = normalizeAnnouncement(JSON.parse(await res.text()))
      if (!result) continue
      // 忽略比本机已见过的版本更旧的响应（CDN 缓存未刷新时会返回旧公告）。
      if (cached && result.id !== cached.id && result.publishedAt < cached.publishedAt) continue
      await AsyncStorage.setItem(REMOTE_CACHE_KEY, JSON.stringify(result)).catch(() => undefined)
      return result
    } catch {
      /* 尝试下一个来源 */
    }
  }
  return cached
}

export async function getMutedAnnouncementId(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(MUTED_KEY)) ?? ''
  } catch {
    return ''
  }
}

export async function muteAnnouncement(id: string): Promise<void> {
  try {
    await AsyncStorage.setItem(MUTED_KEY, id)
  } catch {
    /* 忽略写入失败 */
  }
}

export function verifyAdminPasscode(input: string): boolean {
  return sha256(input.trim()) === ADMIN_PASSCODE_HASH
}

export async function isAdminUnlocked(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ADMIN_UNLOCK_KEY)) === '1'
  } catch {
    return false
  }
}

export async function setAdminUnlocked(unlocked: boolean): Promise<void> {
  try {
    if (unlocked) await SecureStore.setItemAsync(ADMIN_UNLOCK_KEY, '1')
    else await SecureStore.deleteItemAsync(ADMIN_UNLOCK_KEY)
  } catch {
    /* 忽略存储失败 */
  }
}

export async function readGithubToken(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(GITHUB_TOKEN_KEY)) ?? ''
  } catch {
    return ''
  }
}

export async function saveGithubToken(token: string): Promise<void> {
  try {
    const trimmed = token.trim()
    if (trimmed) await SecureStore.setItemAsync(GITHUB_TOKEN_KEY, trimmed)
    else await SecureStore.deleteItemAsync(GITHUB_TOKEN_KEY)
  } catch {
    /* 忽略存储失败 */
  }
}

function normalizeDraft(raw: unknown): Announcement {
  if (!raw || typeof raw !== 'object') return emptyAnnouncement()
  const data = raw as Record<string, unknown>
  const actionsRaw = Array.isArray(data.actions) ? data.actions : []
  const actions: AnnouncementAction[] = []
  actionsRaw.slice(0, 12).forEach((item, index) => {
    if (!item || typeof item !== 'object') return
    const action = item as Record<string, unknown>
    const type = asString(action.type)
    actions.push({
      id: asString(action.id).trim() || `act-${index}`,
      enabled: action.enabled !== false,
      label: asString(action.label).slice(0, 40),
      type: ACTION_TYPES.has(type) ? (type as AnnouncementActionType) : 'webview',
      value: asString(action.value).slice(0, 2000),
    })
  })
  return {
    schema: 1,
    id: asString(data.id),
    enabled: data.enabled !== false,
    title: asString(data.title).slice(0, 80),
    titleSize: Math.max(14, Math.min(26, Number(data.titleSize) || 17)),
    titleBold: data.titleBold !== false,
    titleItalic: data.titleItalic === true,
    titleColor: normalizeHexColor(asString(data.titleColor)) ?? '',
    content: asString(data.content).slice(0, 4000),
    publishedAt: Number(data.publishedAt) || 0,
    allowNever: data.allowNever !== false,
    neverLabel: asString(data.neverLabel).slice(0, 20) || '不再提醒',
    closeLabel: asString(data.closeLabel).slice(0, 20) || '我知道了',
    showCloseIcon: data.showCloseIcon !== false,
    showConfirmButton: data.showConfirmButton !== false,
    actions,
  }
}

export async function loadAnnouncementDraft(): Promise<Announcement> {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY)
    if (raw) return normalizeDraft(JSON.parse(raw))
  } catch {
    /* 忽略损坏草稿 */
  }
  return emptyAnnouncement()
}

export async function saveAnnouncementDraft(draft: Announcement): Promise<void> {
  try {
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* 忽略写入失败 */
  }
}

export async function verifyGithubToken(token: string): Promise<string> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先填写 GitHub 令牌')
  const res = await fetchWithTimeout(
    `${GITHUB_API}/user`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${trimmed}`,
        'User-Agent': 'hugongtong-app',
      },
    },
    12000,
  )
  if (!res.ok) {
    const message = await describeGithubError(res)
    throw new Error(message)
  }
  const data = (await res.json()) as { login?: string }
  return data.login || 'GitHub 用户'
}

export interface GithubAdminAccess {
  login: string
  canWrite: boolean
}

/**
 * 管理员入口校验：令牌必须属于能读写公告仓库的账号。
 * 先查 /user 确认令牌有效，再查仓库信息确认 push 权限（fine-grained / classic 都覆盖）。
 */
export async function verifyGithubAdminAccess(token: string): Promise<GithubAdminAccess> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先填写 GitHub 令牌')
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${trimmed}`,
    'User-Agent': 'hugongtong-app',
  }
  const userRes = await fetchWithTimeout(`${GITHUB_API}/user`, { headers }, 12000)
  if (!userRes.ok) throw new Error(await describeGithubError(userRes))
  const user = (await userRes.json()) as { login?: string }
  const login = user.login || 'GitHub 用户'

  const repoRes = await fetchWithTimeout(
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}`,
    { headers },
    12000,
  )
  if (!repoRes.ok) throw new Error(await describeGithubError(repoRes))
  const repo = (await repoRes.json()) as {
    permissions?: { admin?: boolean; maintain?: boolean; push?: boolean }
  }
  const canWrite = Boolean(
    repo.permissions?.push || repo.permissions?.admin || repo.permissions?.maintain,
  )
  if (!canWrite) throw new Error('该令牌没有公告仓库的写入权限')
  return { login, canWrite }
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
  if (res.status === 404) return `找不到仓库或路径，请确认令牌有 ${ANNOUNCEMENT_REPO} 的 Contents 读写权限（404${detail}）`
  if (res.status === 409) return `线上公告刚被其他操作修改，请重试发布（409）`
  return `GitHub 请求失败（${res.status}${detail}）`
}

async function fetchRemoteFile(token: string, useRaw: boolean): Promise<
  | { kind: 'missing' }
  | { kind: 'ok'; text: string; sha: string }
> {
  const res = await fetchWithTimeout(
    `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${ANNOUNCEMENT_PATH}?ref=${ANNOUNCEMENT_BRANCH}&t=${Date.now()}`,
    {
      headers: {
        Accept: useRaw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'hugongtong-app',
        'Cache-Control': 'no-cache',
      },
    },
    12000,
  )
  if (res.status === 404) return { kind: 'missing' }
  if (!res.ok) throw new Error(await describeGithubError(res))
  if (useRaw) {
    return { kind: 'ok', text: await res.text(), sha: res.headers.get('etag') ?? '' }
  }
  const data = (await res.json()) as { content?: string; sha?: string }
  return {
    kind: 'ok',
    text: decodeBase64Utf8(String(data.content ?? '')),
    sha: String(data.sha ?? ''),
  }
}

/** 管理员读取线上当前公告（含未启用状态），用于继续编辑。 */
export async function fetchRemoteAnnouncementForAdmin(
  token: string,
): Promise<{ announcement: Announcement | null; sha: string }> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先配置 GitHub 令牌')
  const file = await fetchRemoteFile(trimmed, true)
  if (file.kind === 'missing') return { announcement: null, sha: '' }
  try {
    return {
      announcement: normalizeAnnouncement(JSON.parse(file.text)),
      sha: file.sha,
    }
  } catch {
    throw new Error('线上公告不是有效的 JSON')
  }
}

export function validateAnnouncementForPublish(draft: Announcement): string | null {
  if (!draft.title.trim()) return '请填写公告标题'
  if (!draft.content.trim()) return '请填写公告正文'
  const hasEnabledAction = draft.actions.some((action) => action.enabled)
  if (
    draft.enabled &&
    !draft.showCloseIcon &&
    !draft.showConfirmButton &&
    !draft.allowNever &&
    !hasEnabledAction
  ) {
    return '请至少保留一种关闭方式：右上角叉号、确认按钮、“不再提醒”或一个弹窗开关'
  }
  for (let i = 0; i < draft.actions.length; i += 1) {
    const action = draft.actions[i]
    if (!action.enabled) continue
    const no = i + 1
    if (!action.label.trim()) return `第 ${no} 个开关还没有填写显示文字`
    if (!action.value.trim()) {
      if (action.type === 'route') return `第 ${no} 个开关请选择要跳转的页面`
      return `第 ${no} 个开关还没有填写目标内容`
    }
    if (action.type === 'webview' || action.type === 'external') {
      if (!/^https?:\/\//i.test(action.value.trim())) {
        return `第 ${no} 个开关的链接需要以 http:// 或 https:// 开头`
      }
    }
    if (action.type === 'route') {
      const target = draft.actions[i].value.trim()
      if (!ANNOUNCEMENT_ROUTE_OPTIONS.some((option) => option.route === target)) {
        return `第 ${no} 个开关选择了不支持的页面`
      }
    }
  }
  return null
}

/** 发布公告：写入 GitHub 仓库的 announcements/current.json，每次都生成新公告 ID。 */
export async function publishAnnouncement(
  draft: Announcement,
  token: string,
): Promise<Announcement> {
  const trimmed = token.trim()
  if (!trimmed) throw new Error('请先配置 GitHub 令牌')
  const problem = validateAnnouncementForPublish(draft)
  if (problem) throw new Error(problem)

  const published = normalizeAnnouncement({
    ...draft,
    id: `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    publishedAt: Date.now(),
    neverLabel: draft.neverLabel.trim() || '不再提醒',
    closeLabel: draft.closeLabel.trim() || '我知道了',
    actions: draft.actions.map((action) => ({
      ...action,
      label: action.label.trim(),
      value: action.value.trim(),
    })),
  })
  if (!published) throw new Error('公告内容不完整，无法发布')

  const bodyText = `${JSON.stringify(published, null, 2)}\n`
  const base64 = encodeBase64Utf8(bodyText)

  const put = async (sha: string): Promise<Response> => {
    const payload: Record<string, unknown> = {
      message: `公告: ${published.title}`,
      content: base64,
      branch: ANNOUNCEMENT_BRANCH,
    }
    if (sha) payload.sha = sha
    return fetchWithTimeout(
      `${GITHUB_API}/repos/${ANNOUNCEMENT_REPO}/contents/${ANNOUNCEMENT_PATH}`,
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
  const existing = await fetchRemoteFile(trimmed, false)
  if (existing.kind === 'ok') sha = existing.sha

  let res = await put(sha)
  if (res.status === 409 && existing.kind === 'ok') {
    const latest = await fetchRemoteFile(trimmed, false)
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

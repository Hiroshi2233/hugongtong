import AsyncStorage from '@react-native-async-storage/async-storage'
import { fromByteArray, toByteArray } from 'base64-js'
import { File, Paths, UploadType } from 'expo-file-system'
import { fetch as expoFetch } from 'expo/fetch'

export const AI_ORIGIN = 'http://172.28.23.1'
export const AI_AUTH_URL = 'http://172.28.23.1:8080/casclient/caslogin.jsp'
export const AI_API_BASE = `${AI_ORIGIN}/console/api`
export const DEEPSEEK_SESSION_KEY = 'hgt.deepseek.v1'
export const DEEPSEEK_CONSOLE_URL = 'http://172.28.23.1:8080/casclient/caslogin.jsp'

export class DeepSeekApiError extends Error {
  status: number
  code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.name = 'DeepSeekApiError'
    this.status = status
    this.code = code
  }
}

export interface DeepSeekSession {
  accessToken: string
  refreshToken: string
  updatedAt: number
}

export interface DeepSeekProfile {
  id: string
  name: string
  email: string
}

export interface DeepSeekApp {
  id: string
  appId: string
  name: string
  mode: string
  iconUrl: string
}

export interface DeepSeekInputField {
  variable: string
  label: string
  type: 'text-input' | 'paragraph' | 'select' | 'number' | 'file' | 'file-list'
  required: boolean
  maxLength?: number
  options: string[]
  allowedFileTypes: string[]
  allowedFileExtensions: string[]
  maxFiles: number
}

export interface DeepSeekFileConfig {
  enabled: boolean
  allowedTypes: string[]
  allowedExtensions: string[]
  maxFiles: number
  fileSizeLimitMB: number
  imageSizeLimitMB: number
}

export interface DeepSeekAppParams {
  openingStatement: string
  suggestedQuestions: string[]
  fileUpload: DeepSeekFileConfig | null
  fields: DeepSeekInputField[]
  retrieverEnabled: boolean
}

export interface DeepSeekConversation {
  id: string
  name: string
  introduction: string
  createdAt: number
  updatedAt: number
}

export interface DeepSeekResource {
  title: string
  content: string
  url?: string
  datasetName?: string
  documentName?: string
  score?: number
}

export interface DeepSeekMessage {
  id: string
  conversationId: string
  query: string
  answer: string
  createdAt: number
  resources: DeepSeekResource[]
  files: { id?: string; name?: string; type?: string; url?: string; mimeType?: string }[]
}

export interface DeepSeekUploadedFile {
  id: string
  name: string
  size: number
  extension: string
  mimeType: string
  fileUrl: string
  type: 'image' | 'document'
}

export interface DeepSeekPendingFile extends DeepSeekUploadedFile {
  localUri?: string
}

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : {}
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) ? num : fallback
}

export function absoluteAiUrl(path?: string | null): string {
  const raw = (path || '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  return `${AI_ORIGIN}${raw.startsWith('/') ? '' : '/'}${raw}`
}

export function decodeJwtExpiry(token: string): number {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return 0
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const bytes = toByteArray(padded)
    let text = ''
    for (let i = 0; i < bytes.length; i += 1) text += String.fromCharCode(bytes[i])
    const parsed = JSON.parse(text) as { exp?: number }
    return typeof parsed.exp === 'number' ? parsed.exp * 1000 : 0
  } catch {
    return 0
  }
}

export function tokenNeedsRefresh(token: string, marginMs = 60000): boolean {
  const expiry = decodeJwtExpiry(token)
  if (!expiry) return false
  return expiry - Date.now() <= marginMs
}

export async function loadDeepSeekSession(): Promise<DeepSeekSession | null> {
  try {
    const raw = await AsyncStorage.getItem(DEEPSEEK_SESSION_KEY)
    if (!raw) return null
    const parsed = asRecord(JSON.parse(raw))
    const accessToken = asString(parsed.accessToken)
    const refreshToken = asString(parsed.refreshToken)
    if (!accessToken || !refreshToken) return null
    return {
      accessToken,
      refreshToken,
      updatedAt: asNumber(parsed.updatedAt, Date.now()),
    }
  } catch {
    return null
  }
}

export async function saveDeepSeekSession(session: DeepSeekSession): Promise<void> {
  await AsyncStorage.setItem(DEEPSEEK_SESSION_KEY, JSON.stringify(session)).catch(
    () => undefined,
  )
}

export async function clearDeepSeekSession(): Promise<void> {
  await AsyncStorage.removeItem(DEEPSEEK_SESSION_KEY).catch(() => undefined)
}

export async function refreshDeepSeekSession(
  session: DeepSeekSession,
): Promise<DeepSeekSession | null> {
  if (!session.refreshToken) return null
  try {
    const res = await fetch(`${AI_API_BASE}/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    })
    if (!res.ok) return null
    const json = asRecord(await res.json())
    const data = asRecord(json.data)
    const accessToken = asString(data.access_token)
    if (!accessToken) return null
    const next: DeepSeekSession = {
      accessToken,
      refreshToken: asString(data.refresh_token, session.refreshToken),
      updatedAt: Date.now(),
    }
    await saveDeepSeekSession(next)
    return next
  } catch {
    return null
  }
}

async function apiRequest<T>(
  path: string,
  token: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method || 'GET'
  const hasBody = options.body !== undefined
  let res: Response
  try {
    res = await fetch(`${AI_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      },
      body: hasBody ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new DeepSeekApiError(0, '无法连接 AI 平台，请确认已连接校园网后重试。', 'network_error')
  }
  const text = await res.text()
  let json: JsonRecord | null = null
  if (text) {
    try {
      const parsed = JSON.parse(text) as unknown
      if (parsed && typeof parsed === 'object') json = parsed as JsonRecord
    } catch {
      /* non-json error body */
    }
  }
  if (!res.ok) {
    const message =
      asString(json?.message) ||
      asString(json?.msg) ||
      (res.status === 401
        ? '登录状态已过期，请重新登录。'
        : res.status === 404
          ? 'AI 服务接口不存在，请稍后重试。'
          : `AI 服务请求失败（${res.status}）。`)
    throw new DeepSeekApiError(res.status, message, asString(json?.code))
  }
  if (res.status === 204 || !text) return undefined as T
  return (json ?? ({} as JsonRecord)) as T
}

export async function fetchDeepSeekProfile(token: string): Promise<DeepSeekProfile> {
  const json = await apiRequest<JsonRecord>('/account/profile', token)
  return {
    id: asString(json.id),
    name: asString(json.name),
    email: asString(json.email),
  }
}

export async function fetchDeepSeekApps(token: string): Promise<DeepSeekApp[]> {
  const json = await apiRequest<JsonRecord>('/installed-apps', token)
  const rows = asArray(json.installed_apps)
  const apps: DeepSeekApp[] = []
  for (const row of rows) {
    const item = asRecord(row)
    const app = asRecord(item.app)
    const id = asString(item.id)
    const appId = asString(app.id)
    const name = asString(app.name)
    if (!id || !name) continue
    apps.push({
      id,
      appId,
      name,
      mode: asString(app.mode),
      iconUrl: absoluteAiUrl(asString(app.icon_url)),
    })
  }
  const deepseekIndex = apps.findIndex((app) => /DeepSeek/i.test(app.name))
  if (deepseekIndex > 0) {
    const [deepseek] = apps.splice(deepseekIndex, 1)
    apps.unshift(deepseek)
  }
  return apps
}

function parseFileConfig(
  raw: JsonRecord,
  systemParams: JsonRecord,
  fileUpload: JsonRecord,
): DeepSeekFileConfig | null {
  if (!fileUpload.enabled) return null
  const limits = asRecord(fileUpload.fileUploadConfig)
  const fileLimit = asNumber(
    limits.file_size_limit,
    asNumber(systemParams.file_size_limit, 30),
  )
  const imageLimit = asNumber(
    limits.image_file_size_limit,
    asNumber(systemParams.image_file_size_limit, 10),
  )
  return {
    enabled: true,
    allowedTypes: asArray(fileUpload.allowed_file_types)
      .map((item) => asString(item))
      .filter(Boolean),
    allowedExtensions: asArray(fileUpload.allowed_file_extensions)
      .map((item) => asString(item).toUpperCase())
      .filter(Boolean),
    maxFiles: Math.max(
      1,
      asNumber(fileUpload.number_limits, asNumber(limits.batch_count_limit, asNumber(raw.number_limits, 3))),
    ),
    fileSizeLimitMB: fileLimit,
    imageSizeLimitMB: imageLimit,
  }
}

function parseInputField(rawField: unknown): DeepSeekInputField | null {
  const wrapper = asRecord(rawField)
  const typeKey = Object.keys(wrapper)[0]
  if (!typeKey) return null
  const cfg = asRecord(wrapper[typeKey])
  const rawType = asString(cfg.type, typeKey)
  const type: DeepSeekInputField['type'] =
    rawType === 'paragraph' ||
    rawType === 'select' ||
    rawType === 'number' ||
    rawType === 'file' ||
    rawType === 'file-list'
      ? rawType
      : 'text-input'
  const variable = asString(cfg.variable)
  if (!variable) return null
  return {
    variable,
    label: asString(cfg.label, variable),
    type,
    required: Boolean(cfg.required),
    maxLength: cfg.max_length ? asNumber(cfg.max_length) : undefined,
    options: asArray(cfg.options).map((item) => asString(item)).filter(Boolean),
    allowedFileTypes: asArray(cfg.allowed_file_types)
      .map((item) => asString(item))
      .filter(Boolean),
    allowedFileExtensions: asArray(cfg.allowed_file_extensions)
      .map((item) => asString(item).toUpperCase())
      .filter(Boolean),
    maxFiles: type === 'file' ? 1 : Math.max(1, asNumber(cfg.max_length, 1)),
  }
}

export async function fetchDeepSeekAppParams(
  token: string,
  appId: string,
): Promise<DeepSeekAppParams> {
  const json = await apiRequest<JsonRecord>(`/installed-apps/${appId}/parameters`, token)
  const fileUpload = asRecord(json.file_upload)
  const systemParams = asRecord(json.system_parameters)
  const fields = asArray(json.user_input_form)
    .map(parseInputField)
    .filter((field): field is DeepSeekInputField => Boolean(field))
  const retriever = asRecord(json.retriever_resource)
  return {
    openingStatement: asString(json.opening_statement),
    suggestedQuestions: asArray(json.suggested_questions)
      .map((item) => asString(item))
      .filter(Boolean),
    fileUpload: parseFileConfig(json, systemParams, fileUpload),
    fields,
    retrieverEnabled: Boolean(retriever.enabled),
  }
}

export async function fetchDeepSeekConversations(
  token: string,
  appId: string,
): Promise<DeepSeekConversation[]> {
  const json = await apiRequest<JsonRecord>(
    `/installed-apps/${appId}/conversations?limit=50`,
    token,
  )
  return asArray(json.data)
    .map((row) => {
      const item = asRecord(row)
      const createdAt = asNumber(item.created_at)
      return {
        id: asString(item.id),
        name: asString(item.name, '新对话'),
        introduction: asString(item.introduction),
        createdAt,
        updatedAt: asNumber(item.updated_at, createdAt),
      }
    })
    .filter((item) => Boolean(item.id))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function deleteDeepSeekConversation(
  token: string,
  appId: string,
  conversationId: string,
): Promise<void> {
  await apiRequest<void>(
    `/installed-apps/${appId}/conversations/${conversationId}`,
    token,
    { method: 'DELETE' },
  )
}

function parseResources(raw: unknown): DeepSeekResource[] {
  return asArray(raw)
    .map((row) => {
      const item = asRecord(row)
      const title =
        asString(item.title) ||
        asString(item.document_name) ||
        asString(item.dataset_name) ||
        '参考资料'
      const content = asString(item.content)
      const url = asString(item.url)
      if (!title && !content && !url) return null
      return {
        title,
        content,
        ...(url ? { url } : {}),
        ...(asString(item.dataset_name) ? { datasetName: asString(item.dataset_name) } : {}),
        ...(asString(item.document_name) ? { documentName: asString(item.document_name) } : {}),
        ...(typeof item.score === 'number' ? { score: item.score } : {}),
      }
    })
    .filter((item): item is DeepSeekResource => Boolean(item))
}

function parseMessageFiles(raw: unknown): DeepSeekMessage['files'] {
  return asArray(raw)
    .map((row) => {
      const item = asRecord(row)
      const id = asString(item.id) || asString(item.upload_file_id)
      const name = asString(item.name) || asString(item.filename)
      const url = asString(item.url)
      const type = asString(item.type)
      const mimeType = asString(item.mime_type)
      if (!id && !name && !url) return null
      return {
        ...(id ? { id } : {}),
        ...(name ? { name } : {}),
        ...(type ? { type } : {}),
        ...(url ? { url } : {}),
        ...(mimeType ? { mimeType } : {}),
      }
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
}

export async function fetchDeepSeekMessages(
  token: string,
  appId: string,
  conversationId: string,
): Promise<DeepSeekMessage[]> {
  const json = await apiRequest<JsonRecord>(
    `/installed-apps/${appId}/messages?conversation_id=${encodeURIComponent(conversationId)}&limit=100`,
    token,
  )
  return asArray(json.data)
    .map((row) => {
      const item = asRecord(row)
      return {
        id: asString(item.id),
        conversationId: asString(item.conversation_id, conversationId),
        query: asString(item.query),
        answer: asString(item.answer),
        createdAt: asNumber(item.created_at),
        resources: parseResources(item.retriever_resources),
        files: parseMessageFiles(item.message_files),
      }
    })
    .filter((item) => Boolean(item.id) || item.query || item.answer)
    .sort((a, b) => a.createdAt - b.createdAt)
}

export async function fetchDeepSeekIconData(iconUrl: string): Promise<string> {
  if (!iconUrl) return ''
  try {
    const res = await expoFetch(iconUrl, { headers: { Accept: 'image/*,*/*' } })
    if (!res.ok) return ''
    const contentType =
      (res.headers.get('content-type') || 'image/png').split(';')[0].trim() || 'image/png'
    if (!/^image\//i.test(contentType)) return ''
    const buffer = await res.arrayBuffer()
    if (!buffer.byteLength || buffer.byteLength > 2 * 1024 * 1024) return ''
    return `data:${contentType};base64,${fromByteArray(new Uint8Array(buffer))}`
  } catch {
    return ''
  }
}

function sanitizeFileName(name: string): string {
  const cleaned = String(name || 'file')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .trim()
  const safe = cleaned || 'file'
  if (safe.length <= 120) return safe
  const dot = safe.lastIndexOf('.')
  const ext = dot > 0 ? safe.slice(dot).slice(0, 20) : ''
  const base = ext ? safe.slice(0, dot) : safe
  return `${base.slice(0, Math.max(1, 120 - ext.length))}${ext}`
}

export async function uploadDeepSeekFile(
  token: string,
  file: { uri: string; name: string; mimeType?: string | null; size?: number | null },
): Promise<DeepSeekUploadedFile> {
  const mimeType = file.mimeType || 'application/octet-stream'
  const uploadFile = new File(Paths.cache, `${Date.now()}-${sanitizeFileName(file.name)}`)
  let result: Awaited<ReturnType<File['upload']>>
  try {
    const source = new File(file.uri)
    if (uploadFile.exists) uploadFile.delete()
    await source.copy(uploadFile)
  } catch {
    throw new DeepSeekApiError(0, '无法读取所选文件，请重新选择。', 'file_read_error')
  }
  try {
    result = await uploadFile.upload(`${AI_API_BASE}/files/upload`, {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    })
  } catch {
    throw new DeepSeekApiError(0, '文件上传失败，请检查网络后重试。', 'network_error')
  } finally {
    try {
      if (uploadFile.exists) uploadFile.delete()
    } catch {
      /* ignore cleanup failure */
    }
  }
  const text = result.body || ''
  let json: JsonRecord = {}
  try {
    json = asRecord(JSON.parse(text))
  } catch {
    /* ignore */
  }
  if (result.status < 200 || result.status >= 300) {
    throw new DeepSeekApiError(
      result.status,
      asString(json.message, `文件上传失败（${result.status}）。`),
    )
  }
  const extension = asString(json.extension).toLowerCase()
  const uploadedMime = asString(json.mime_type, mimeType)
  const isImage =
    uploadedMime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'heic', 'heif'].includes(extension)
  return {
    id: asString(json.id),
    name: file.name || asString(json.name, file.name),
    size: asNumber(json.size, file.size ?? 0),
    extension,
    mimeType: uploadedMime,
    fileUrl: absoluteAiUrl(asString(json.file_url)),
    type: isImage ? 'image' : 'document',
  }
}

export interface DeepSeekChatPayload {
  query: string
  conversationId?: string
  inputs?: Record<string, unknown>
  files?: {
    type: 'image' | 'document'
    transfer_method: 'local_file'
    upload_file_id: string
  }[]
}

export interface DeepSeekStreamHandlers {
  onDelta?: (delta: string) => void
  onReplace?: (text: string) => void
  onStatus?: (status: string) => void
  onConversation?: (conversationId: string, messageId?: string) => void
  onTask?: (taskId: string) => void
  onMessageEnd?: (info: {
    conversationId?: string
    messageId?: string
    resources: DeepSeekResource[]
  }) => void
}

export async function streamDeepSeekChat(
  token: string,
  appId: string,
  payload: DeepSeekChatPayload,
  handlers: DeepSeekStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const body = {
    inputs: payload.inputs ?? {},
    query: payload.query,
    conversation_id: payload.conversationId || '',
    files: payload.files ?? [],
    response_mode: 'streaming',
  }
  let res: Response
  try {
    res = await expoFetch(`${AI_API_BASE}/installed-apps/${appId}/chat-messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new DeepSeekApiError(0, '无法连接 AI 平台，请确认已连接校园网后重试。', 'network_error')
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let json: JsonRecord = {}
    try {
      json = asRecord(JSON.parse(text))
    } catch {
      /* ignore */
    }
    throw new DeepSeekApiError(
      res.status,
      asString(json.message, `发送失败（${res.status}）。`),
      asString(json.code),
    )
  }

  let streamError: Error | null = null

  const handleData = (data: string) => {
    if (!data) return
    let parsed: unknown
    try {
      parsed = JSON.parse(data)
    } catch {
      return
    }
    const evt = asRecord(parsed)
    const event = asString(evt.event)
    const conversationId = asString(evt.conversation_id)
    const messageId = asString(evt.message_id) || asString(evt.id)
    const taskId = asString(evt.task_id)
    if (conversationId) handlers.onConversation?.(conversationId, messageId || undefined)
    if (taskId) handlers.onTask?.(taskId)
    if (event === 'message' || event === 'agent_message') {
      const answer = asString(evt.answer)
      if (answer) handlers.onDelta?.(answer)
      return
    }
    if (event === 'message_replace') {
      handlers.onReplace?.(asString(evt.answer))
      return
    }
    if (event === 'workflow_started') {
      handlers.onStatus?.('正在分析问题…')
      return
    }
    if (event === 'node_started') {
      const node = asRecord(evt.data)
      const title = asString(node.title)
      if (title && title !== '开始') handlers.onStatus?.(`正在处理：${title}`)
      return
    }
    if (event === 'message_end') {
      const metadata = asRecord(evt.metadata)
      handlers.onMessageEnd?.({
        conversationId: conversationId || undefined,
        messageId: messageId || undefined,
        resources: parseResources(metadata.retriever_resources),
      })
      return
    }
    if (event === 'error') {
      const errorMessage =
        asString(evt.message) || asString(evt.code) || 'AI 服务返回错误，请稍后重试。'
      streamError = new DeepSeekApiError(500, errorMessage)
    }
  }

  const reader = res.body?.getReader()
  if (!reader) {
    const text = await res.text()
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (trimmed.startsWith('data:')) handleData(trimmed.slice(5).trim())
    }
    if (streamError) throw streamError
    return
  }

  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let dataLines: string[] = []

  const flushEvent = () => {
    if (dataLines.length) {
      handleData(dataLines.join('\n'))
      dataLines = []
    }
  }

  const processLine = (rawLine: string) => {
    const line = rawLine.replace(/\r$/, '')
    if (line === '') {
      flushEvent()
      return
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        buffer += decoder.decode(value, { stream: true })
        let newlineIndex = buffer.indexOf('\n')
        while (newlineIndex >= 0) {
          const line = buffer.slice(0, newlineIndex)
          buffer = buffer.slice(newlineIndex + 1)
          processLine(line)
          newlineIndex = buffer.indexOf('\n')
        }
      }
      if (streamError) {
        try {
          await reader.cancel()
        } catch {
          /* ignore */
        }
        break
      }
    }
    buffer += decoder.decode()
    if (buffer) processLine(buffer)
    flushEvent()
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* ignore */
    }
  }
  if (streamError) throw streamError
}

export async function stopDeepSeekChat(
  token: string,
  appId: string,
  taskId: string,
): Promise<void> {
  await apiRequest<void>(
    `/installed-apps/${appId}/chat-messages/${taskId}/stop`,
    token,
    { method: 'POST' },
  )
}

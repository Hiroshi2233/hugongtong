import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { cookieFetch, type CookieJar } from './cookieFetch'

export const SHEHUITONG_BASE = 'https://88wise.com/api/userApp'

const SESSION_KEY = 'hgt.shehuitong.session.v1'
const TIMEOUT_MS = 15000

/** 发送验证码与登录之间共享的临时 Cookie（部分 Cookie 由 smscode 响应下发）。 */
let pendingAuthCookies: CookieJar = {}

/** 登录链路的关键诊断信息（只存字段名 / 消息，不存 Cookie 值、手机号、验证码）。 */
interface ShehuitongDiagState {
  at: number
  loginCode: number | null
  loginKeys: string[]
  loginDataKeys: string[]
  cookiesAfterSms: string[]
  cookiesAfterLogin: string[]
  tokenFound: boolean
  restoredPending: boolean
  bindingRetried: boolean
  bindingError?: string
  bindingStep?: string
  failure?: { path: string; http: number; code: number | null; message: string; body: string }
}

let diagState: ShehuitongDiagState = {
  at: 0,
  loginCode: null,
  loginKeys: [],
  loginDataKeys: [],
  cookiesAfterSms: [],
  cookiesAfterLogin: [],
  tokenFound: false,
  restoredPending: false,
  bindingRetried: false,
}

/** 供「复制诊断信息」按钮使用，方便定位「未知登录」是 token / Cookie / 请求头哪一环。 */
export function getShehuitongDiagnosticsText(): string {
  const d = diagState
  if (!d.at) return ''
  const lines = [
    '[湖工通 · 社慧通诊断]',
    `时间: ${new Date(d.at).toLocaleString('zh-CN')}`,
    `useSMSCode: code=${d.loginCode ?? '-'}`,
    `响应字段: ${d.loginKeys.join(', ') || '-'}`,
    `data 字段: ${d.loginDataKeys.join(', ') || '-'}`,
    `验证码步骤后 Cookie 名: ${d.cookiesAfterSms.join(', ') || '(空)'}`,
    `登录后 Cookie 名: ${d.cookiesAfterLogin.join(', ') || '(空)'}`,
    `token 字段: ${d.tokenFound ? '有' : '未发现'}`,
    `验证码 Cookie 来自本地缓存: ${d.restoredPending ? '是' : '否'}`,
    `登录后补全请求重试过: ${d.bindingRetried ? '是' : '否'}`,
    `绑定失败步骤: ${d.bindingStep ?? '-'}`,
    `绑定失败原因: ${d.bindingError ?? '-'}`,
  ]
  if (d.failure) {
    lines.push(`首个失败请求: ${d.failure.path}`)
    lines.push(`HTTP ${d.failure.http} · code=${d.failure.code ?? '-'} · msg=${d.failure.message || '-'}`)
    lines.push(`响应: ${d.failure.body}`)
  }
  return lines.join('\n')
}

export class ShehuitongError extends Error {
  code?: string
  authInvalid: boolean
  /** 出错的接口路径，便于定位是哪一步被判成未登录 */
  step?: string
  constructor(message: string, code?: string, authInvalid = false, step?: string) {
    super(message)
    this.name = 'ShehuitongError'
    this.code = code
    this.authInvalid = authInvalid
    this.step = step
  }
}

export interface ShehuitongUser {
  id: number
  name: string
  originSiteId: number
  originPurseNum: number
}

export interface ShehuitongSite {
  id: number
  name: string
}

export interface ShehuitongPurse {
  siteId: number
  num: number
  name: string
  balance: number
  subsidy: number
}

export interface ShehuitongSession {
  phone: string
  cookies: CookieJar
  /** 登录响应里若返回了 token 类字段，随请求一起带上（服务端不认也无副作用） */
  token?: string
  /** 登录成功但补全网点/钱包失败时的原因（下次刷新可重试） */
  bindingError?: string
  bindingStep?: string
  user?: ShehuitongUser
  site?: ShehuitongSite | null
  purse?: ShehuitongPurse | null
}

export interface ShehuitongPos {
  id: number
  num: number
  name: string
  siteId: number
  modeId: number
  quoteNum: number
  active: boolean
  unactiveDesc: string
}

export interface ShehuitongQuoteOption {
  index: number
  name: string
  price: number
  qty: number
  raw: Record<string, unknown>
}

export interface ShehuitongQuote {
  sceneId: number
  sceneName: string
  active: boolean
  notice: string
  price: number
  qty: number
  options: ShehuitongQuoteOption[]
}

export interface ShehuitongWashAddon {
  index: number
  name: string
  desc: string
  price: number
  qty: number
  raw: Record<string, unknown>
}

export interface ShehuitongWashGroup {
  type: string
  name: string
  options: ShehuitongWashAddon[]
}

export interface ShehuitongWashRelation {
  modelType: number
  groups: ShehuitongWashGroup[]
}

export interface ShehuitongWashSelection {
  detergent?: { index: number; raw: Record<string, unknown> } | null
  disinfectant?: { index: number; raw: Record<string, unknown> } | null
  freeClean?: boolean
}

export interface ShehuitongOrderLineStatus {
  orderSerial: string
  posId: number
  startStatus: boolean
  stopStatus: boolean
}

export type ShehuitongOrderAct = 2 | 3 | 4

export interface ShehuitongOrder {
  serial: string
  stateId: number
  stateName: string
  tradeStatusName: string
  quote: number
  actualPay: number
  actualPayRefund: number
  posId: number
  posName: string
  sceneId: number
  sceneName: string
  createDate: string
  usedTime: number
  usedUnit: number
  fetchedAt: number
}

const ORDER_STATE_LABELS: Record<number, string> = {
  0: '已完成',
  1: '已取消',
  2: '等待启动',
  3: '使用中',
  4: '完成待支付',
  5: '等待预约',
  6: '预约停止',
  7: '预约取消',
  8: '预约使用中',
}

export function shehuitongOrderStateLabel(stateId: number): string {
  return ORDER_STATE_LABELS[stateId] ?? '未知状态'
}

export function shehuitongOrderActive(stateId: number): boolean {
  return [2, 3, 5, 6, 7, 8].includes(stateId)
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function pickString(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function pickNumber(obj: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return 0
}

function pickInt(obj: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value)
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number.parseInt(value, 10)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return 0
}

function parseUser(raw: unknown): ShehuitongUser {
  const row = asRecord(raw)
  return {
    id: pickInt(row, 'ID', 'id'),
    name: pickString(row, 'Name', 'name'),
    originSiteId: pickInt(row, 'OriginSiteID', 'OriginSiteId', 'originSiteId', 'originSiteID'),
    originPurseNum: pickInt(row, 'OriginPurseNum', 'originPurseNum', 'OriginPurseID'),
  }
}

function parseSite(raw: unknown): ShehuitongSite | null {
  const row = asRecord(raw)
  const nested = asRecord(row.Site ?? row.site)
  const id = pickInt(row, 'ID', 'id', 'SiteID', 'siteId') || pickInt(nested, 'ID', 'id', 'SiteID', 'siteId')
  if (!id) return null
  const name =
    pickString(row, 'Name', 'name') || pickString(nested, 'Name', 'name') || `网点 ${id}`
  return { id, name }
}

function parsePurse(raw: unknown, fallback?: ShehuitongPurse | null): ShehuitongPurse | null {
  const source = asRecord(raw)
  const nested = asRecord(
    source.Purse ??
      source.purse ??
      source.SitePurse ??
      source.sitePurse ??
      source.SelectedPurse ??
      source.selectedPurse,
  )
  const row = Object.keys(nested).length ? nested : source
  const num = pickInt(row, 'Num', 'num', 'PurseNum', 'purseNum', 'PurseID', 'purseId')
  const siteId = pickInt(row, 'SiteID', 'SiteId', 'siteId', 'siteID')
  const balanceRaw = row.Balance ?? row.balance
  const hasAny =
    num || siteId || pickString(row, 'Name', 'name') || balanceRaw !== undefined
  if (!hasAny) return fallback ?? null
  return {
    siteId: siteId || fallback?.siteId || 0,
    num: num || fallback?.num || 0,
    name: pickString(row, 'Name', 'name') || fallback?.name || '社慧通钱包',
    balance: pickNumber(row, 'Balance', 'balance'),
    subsidy: pickNumber(row, 'Subsidy', 'subsidy'),
  }
}

function parsePos(raw: unknown, siteId: number): ShehuitongPos | null {
  const row = asRecord(raw)
  const id = pickInt(row, 'ID', 'id')
  if (!id) return null
  const mode = asRecord(row.Mode ?? row.mode)
  const status = asRecord(row.Status ?? row.status)
  const activeRaw = row.Active ?? row.active
  return {
    id,
    num: pickInt(row, 'Num', 'num'),
    name: pickString(row, 'Name', 'name') || `设备 ${id}`,
    siteId: pickInt(row, 'SiteID', 'siteId') || siteId,
    modeId: pickInt(mode, 'ID', 'id'),
    quoteNum: pickInt(row, 'QuoteNum', 'quoteNum'),
    active: activeRaw === undefined ? true : Boolean(activeRaw),
    unactiveDesc: pickString(row, 'UnactiveDesc', 'unactiveDesc') || pickString(status, 'Name'),
  }
}

function parseWashRelation(raw: unknown): ShehuitongWashRelation {
  const data = asRecord(raw)
  const modelType = pickInt(data, 'ModelType')
  const groups: ShehuitongWashGroup[] = []
  if (Array.isArray(data.WashOptions)) {
    data.WashOptions.forEach((groupRaw) => {
      const group = asRecord(groupRaw)
      const type = pickString(group, 'Type') || 'detergent'
      const name = type === 'detergent' ? '洗衣液' : type === 'disinfectant' ? '除菌液' : type
      const options: ShehuitongWashAddon[] = []
      if (Array.isArray(group.Options)) {
        group.Options.forEach((item, arrayIndex) => {
          const row = asRecord(item)
          const price = pickNumber(row, 'Price')
          const desc = pickString(row, 'Desc', 'Name') || `${price.toFixed(2)} 元`
          const qty =
            (modelType === 1 ? pickInt(row, 'SXBQty') : pickInt(row, 'SXGQty')) ||
            pickInt(row, 'Qty')
          options.push({
            index: arrayIndex,
            name: desc,
            desc,
            price,
            qty,
            raw: { ...row },
          })
        })
      }
      groups.push({ type, name, options })
    })
  }
  return { modelType, groups }
}

function parseOrder(raw: unknown, fallbackSerial = ''): ShehuitongOrder {
  const row = asRecord(raw)
  const stateRaw = row.State ?? row.state
  const stateRow = asRecord(stateRaw)
  let stateId = -1
  if (stateRow.ID !== undefined) stateId = pickInt(stateRow, 'ID')
  else if (typeof stateRaw === 'number') stateId = Math.trunc(stateRaw)
  else if (row.StateID !== undefined) stateId = pickInt(row, 'StateID')
  const stateName = pickString(stateRow, 'Name') || shehuitongOrderStateLabel(stateId)
  const tradeStatus = asRecord(row.TradeStatus ?? row.tradeStatus)
  const used = asRecord(row.Used ?? row.used)
  const pos = asRecord(row.Pos ?? row.pos)
  const scene = asRecord(row.Scene ?? row.scene)
  return {
    serial: pickString(row, 'Serial', 'serial') || fallbackSerial,
    stateId,
    stateName,
    tradeStatusName: pickString(tradeStatus, 'Name') || pickString(row, 'TradeStatusName'),
    quote: pickNumber(row, 'Quote', 'quote'),
    actualPay: pickNumber(row, 'ActualPay', 'actualPay'),
    actualPayRefund: pickNumber(row, 'ActualPayRefund', 'actualPayRefund'),
    posId: pickInt(pos, 'ID', 'id'),
    posName: pickString(pos, 'Name', 'name') || pickString(row, 'PosName'),
    sceneId: pickInt(scene, 'ID', 'id'),
    sceneName: pickString(scene, 'Name', 'name'),
    createDate: pickString(row, 'CreateDate', 'createDate'),
    usedTime: pickInt(used, 'UsedTime', 'usedTime'),
    usedUnit: pickInt(used, 'UsedUnit', 'usedUnit'),
    fetchedAt: Date.now(),
  }
}

export async function loadShehuitongSession(): Promise<ShehuitongSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ShehuitongSession>
    if (!parsed || typeof parsed.phone !== 'string' || !parsed.phone) return null
    const cookies = parsed.cookies && typeof parsed.cookies === 'object' ? (parsed.cookies as CookieJar) : {}
    if (!Object.keys(cookies).length) return null
    return {
      phone: parsed.phone,
      cookies,
      token: typeof parsed.token === 'string' && parsed.token ? parsed.token : undefined,
      user: parsed.user,
      site: parsed.site ?? null,
      purse: parsed.purse ?? null,
    }
  } catch {
    return null
  }
}

export async function saveShehuitongSession(session: ShehuitongSession): Promise<void> {
  try {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* 忽略安全存储失败，保留内存登录态 */
  }
}

export async function clearShehuitongSession(): Promise<void> {
  pendingAuthCookies = {}
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined)
}

interface SheRequestOptions {
  query?: Record<string, string | number | undefined>
  body?: Record<string, unknown>
  allowCodes?: number[]
}

function buildQuery(query?: Record<string, string | number | undefined>): string {
  if (!query) return ''
  const parts: string[] = []
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue
    // 官方 App 的 query 序列化会丢掉空值（ea() 里过滤 0 与 ''），这里保持一致
    if (value === '' || value === 0) continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return parts.length ? `?${parts.join('&')}` : ''
}

async function sheRequest(
  session: ShehuitongSession | null,
  method: 'GET' | 'POST',
  path: string,
  options: SheRequestOptions = {},
): Promise<{ code: number; data: unknown; json: Record<string, unknown> }> {
  const url = `${SHEHUITONG_BASE}${path}${buildQuery(options.query)}`
  const headers: Record<string, string> = {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN',
    // 官方 App（uni-app）同域请求带 Origin / Referer，这里对齐，避免被风控当成来源不明
    'Origin': 'https://88wise.com',
    'Referer': 'https://88wise.com/',
    'User-Agent':
      'Mozilla/5.0 (Linux; Android 15; Phone) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36',
  }
  if (options.body) headers['Content-Type'] = 'application/json;charset=UTF-8'
  if (session?.token) {
    headers['Authorization'] = `Bearer ${session.token}`
    headers['Token'] = session.token
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let httpStatus = 0
  let rawText = ''
  try {
    const { res } = await cookieFetch(
      url,
      {
        method,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      },
      session?.cookies,
      (next) => {
        if (session) session.cookies = next
      },
    )
    const text = await res.text()
    httpStatus = res.status
    rawText = text
    if (!res.ok) {
      throw new ShehuitongError(
        `HTTP ${res.status}，请求未完成`,
        String(res.status),
        res.status === 401 || res.status === 403,
        path,
      )
    }
    if (!text) throw new ShehuitongError('服务器返回为空，结果未确认')
    const trimmed = text.trim()
    if (/^(please login|未知登录|未登录)$/i.test(trimmed)) {
      throw new ShehuitongError('社慧通登录已过期，请重新登录', '401', true, path)
    }
    let decoded: unknown
    try {
      decoded = JSON.parse(text)
    } catch {
      throw new ShehuitongError('响应不是合法 JSON，结果未确认')
    }
    const json = asRecord(decoded)
    const code = typeof json.code === 'number' ? json.code : Number.NaN
    if (!Number.isFinite(code)) throw new ShehuitongError('响应缺少有效成功码，结果未确认')
    const msg = pickString(json, 'msg', 'message')
    const allowed = options.allowCodes ?? [0]
    if (code === 401 || /(未知登录|请先登录|请重新登录|登录已过期)/.test(msg)) {
      throw new ShehuitongError(msg || '社慧通登录已过期，请重新登录', '401', true, path)
    }
    if (!allowed.includes(code)) {
      throw new ShehuitongError(msg || `请求失败（code=${code}）`, String(code), false, path)
    }
    return { code, data: json.data, json }
  } catch (err) {
    if (err instanceof ShehuitongError) {
      diagState.failure = {
        path: err.step ?? path,
        http: httpStatus,
        code: err.code ? Number(err.code) : null,
        message: err.message,
        body: rawText.slice(0, 240),
      }
      throw err
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ShehuitongError('请求超时，结果可能尚未确认，请查询订单状态后再操作')
    }
    throw new ShehuitongError('网络请求失败，请检查网络后重试')
  } finally {
    clearTimeout(timer)
  }
}

const PENDING_COOKIE_KEY = 'hgt.shehuitong.pending.v1'
const PENDING_COOKIE_TTL_MS = 10 * 60 * 1000

/** 验证码步骤下发的会话 Cookie 落盘：JS 重载 / 切后台被杀后，登录时还能把同一个会话带上 */
async function persistPendingCookies(phone: string, cookies: CookieJar): Promise<void> {
  try {
    if (Object.keys(cookies).length) {
      await AsyncStorage.setItem(
        PENDING_COOKIE_KEY,
        JSON.stringify({ phone, cookies, at: Date.now() }),
      )
    } else {
      await AsyncStorage.removeItem(PENDING_COOKIE_KEY)
    }
  } catch {
    /* 忽略本地缓存失败，内存里的 pendingAuthCookies 仍然可用 */
  }
}

async function restorePendingCookies(phone: string): Promise<CookieJar> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_COOKIE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as { phone?: string; cookies?: CookieJar; at?: number }
    if (!parsed || parsed.phone !== phone) return {}
    if (!parsed.at || Date.now() - parsed.at > PENDING_COOKIE_TTL_MS) return {}
    return parsed.cookies && typeof parsed.cookies === 'object' ? parsed.cookies : {}
  } catch {
    return {}
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function sendShehuitongSmsCode(phone: string): Promise<void> {
  pendingAuthCookies = {}
  diagState = {
    at: Date.now(),
    loginCode: null,
    loginKeys: [],
    loginDataKeys: [],
    cookiesAfterSms: [],
    cookiesAfterLogin: [],
    tokenFound: false,
    restoredPending: false,
    bindingRetried: false,
  }
  const holder: ShehuitongSession = {
    phone: phone.trim(),
    cookies: {},
  }
  await sheRequest(holder, 'GET', '/register/app/smscode', { query: { phone: phone.trim() } })
  pendingAuthCookies = holder.cookies
  diagState.cookiesAfterSms = Object.keys(holder.cookies)
  await persistPendingCookies(phone.trim(), holder.cookies)
}

export async function selectShehuitongSitePurse(
  session: ShehuitongSession,
  siteId: number,
  purseNum = 0,
): Promise<void> {
  const res = await sheRequest(
    session,
    'POST',
    `/site/${siteId}.wise/purse/${purseNum}.wise/select`,
    { body: {}, allowCodes: [0, 11] },
  )
  const data = asRecord(res.data)
  const site = parseSite(data.Site ?? data.site ?? data.Home)
  const parsedSite =
    site && site.id === siteId
      ? site
      : site
        ? site
        : session.site?.id === siteId
          ? session.site
          : { id: siteId, name: `网点 ${siteId}` }
  if (parsedSite) session.site = { id: parsedSite.id || siteId, name: parsedSite.name }
  if (res.code === 11) {
    session.purse = null
    return
  }
  const purse = parsePurse(data, session.purse)
  if (purse) {
    session.purse = purse
    if (purse.siteId && session.site && session.site.id !== purse.siteId) {
      session.site = { id: purse.siteId, name: session.site.name || `网点 ${purse.siteId}` }
    }
  }
}

export async function refreshShehuitongPurse(session: ShehuitongSession): Promise<ShehuitongPurse | null> {
  const res = await sheRequest(session, 'GET', '/purse/selected')
  const purse = parsePurse(res.data, session.purse)
  if (purse) {
    session.purse = purse
    if (purse.siteId > 0 && (!session.site || session.site.id !== purse.siteId)) {
      session.site = { id: purse.siteId, name: `网点 ${purse.siteId}` }
    }
  }
  return purse
}

function parseSiteList(data: unknown): ShehuitongSite[] {
  const sites: ShehuitongSite[] = []
  const seen = new Set<number>()
  const addSite = (raw: unknown) => {
    const row = asRecord(raw)
    const site = parseSite(row)
    if (site && !seen.has(site.id)) {
      seen.add(site.id)
      sites.push(site)
    }
  }
  const visit = (value: unknown, depth: number) => {
    if (!value || depth > 5) return
    if (Array.isArray(value)) {
      for (const item of value) {
        const row = asRecord(item)
        const nestedSite = row.Site ?? row.site
        if (nestedSite) visit(nestedSite, depth + 1)
        else addSite(row)
      }
      return
    }
    const obj = asRecord(value)
    for (const key of ['List', 'list', 'Sites', 'sites', 'Rows', 'rows', 'Items', 'items', 'Data', 'data']) {
      if (Array.isArray(obj[key])) visit(obj[key], depth + 1)
    }
    if (obj.Site || obj.site) visit(obj.Site ?? obj.site, depth + 1)
  }
  visit(data, 0)
  return sites
}

export async function searchShehuitongSites(
  session: ShehuitongSession,
  q: string,
): Promise<ShehuitongSite[]> {
  const trimmed = q.trim()
  const queries: (Record<string, string | number | undefined> | undefined)[] = trimmed
    ? [{ q: trimmed, IsExistPurse: 'true' }, { q: trimmed }]
    : [{ q: '', IsExistPurse: 'true' }, { q: '' }, { IsExistPurse: 1 }, undefined]
  let lastError: unknown = null
  for (const query of queries) {
    try {
      const res = await sheRequest(session, 'GET', '/site/list', {
        query,
        allowCodes: [0, 11],
      })
      const sites = parseSiteList(res.data)
      if (sites.length || trimmed) return sites
    } catch (err) {
      if (err instanceof ShehuitongError && err.authInvalid) throw err
      lastError = err
    }
  }
  if (lastError) throw lastError
  return []
}

export async function fetchShehuitongSites(session: ShehuitongSession): Promise<ShehuitongSite[]> {
  const queries: (Record<string, string | number | undefined> | undefined)[] = [
    { q: '', CityCode: '', IsExistPurse: 'true', UserLngLat: '' },
    { q: '', IsExistPurse: 1 },
    { q: '' },
    undefined,
  ]
  for (const query of queries) {
    try {
      const res = await sheRequest(session, 'GET', '/site/list', {
        query,
        allowCodes: [0, 11],
      })
      const sites = parseSiteList(res.data)
      if (sites.length) return sites
    } catch (err) {
      if (err instanceof ShehuitongError && err.authInvalid) throw err
    }
  }
  return []
}

export async function resolveShehuitongSitePurse(session: ShehuitongSession): Promise<void> {
  await resolveShehuitongBinding(session)
}

async function resolveShehuitongBinding(session: ShehuitongSession): Promise<void> {
  const user = session.user
  const trySelect = async (siteId: number, purseNum: number) => {
    if (!siteId || siteId < 0) return
    try {
      await selectShehuitongSitePurse(session, siteId, purseNum)
    } catch (err) {
      if (err instanceof ShehuitongError && err.authInvalid) throw err
    }
  }
  if (
    user?.originSiteId &&
    user.originSiteId > 0 &&
    (!session.site || session.site.id !== user.originSiteId || !session.purse)
  ) {
    await trySelect(user.originSiteId, user.originPurseNum || 0)
  }
  // 官方 App 的顺序是「先 select 选中钱包，才有 /purse/selected」。
  // 以前不管有没有选中钱包都直接读 /purse/selected：未绑钱包（OriginSiteID=0）或
  // 还没 select 的会话会被服务器回「未知登录 / please login」，登录后就被误判成未登录。
  if (session.purse) {
    try {
      await refreshShehuitongPurse(session)
    } catch (err) {
      if (err instanceof ShehuitongError && err.authInvalid) throw err
    }
  }
  if (session.purse?.siteId && !session.site) {
    session.site = { id: session.purse.siteId, name: `网点 ${session.purse.siteId}` }
  }
  const needsLookup =
    !session.site ||
    !session.purse ||
    session.site.name.startsWith('网点 ')
  if (needsLookup) {
    const sites = await fetchShehuitongSites(session)
    if (sites.length) {
      const chosen =
        (session.purse?.siteId
          ? sites.find((site) => site.id === session.purse?.siteId)
          : null) ??
        (user?.originSiteId
          ? sites.find((site) => site.id === user.originSiteId)
          : null) ??
        (sites.length === 1 ? sites[0] : null)
      if (chosen) {
        session.site = chosen
        if (!session.purse || session.purse.siteId !== chosen.id) {
          await trySelect(
            chosen.id,
            chosen.id === user?.originSiteId ? user?.originPurseNum ?? 0 : 0,
          )
          try {
            await refreshShehuitongPurse(session)
          } catch (err) {
            if (err instanceof ShehuitongError && err.authInvalid) throw err
          }
        }
      }
    }
  }
  if (session.site && session.site.name.startsWith('网点 ') && session.purse?.name) {
    // 保留占位网点名称，等下一次刷新继续补全
  }
  if (session.site && !session.purse) {
    session.purse = null
  }
}

export async function loginShehuitong(phone: string, code: string): Promise<ShehuitongSession> {
  let baseCookies = pendingAuthCookies
  if (!Object.keys(baseCookies).length) {
    baseCookies = await restorePendingCookies(phone.trim())
    diagState.restoredPending = Object.keys(baseCookies).length > 0
  }
  const holder: ShehuitongSession = {
    phone: phone.trim(),
    cookies: { ...baseCookies },
  }
  const res = await sheRequest(holder, 'POST', '/register/app/useSMSCode', {
    body: { Phone: phone.trim(), Code: code.trim() },
  }).catch((err: unknown) => {
    // 服务器对「验证码不对/过期」只回 { code: 1 }（没有 msg），翻译成人话
    if (
      err instanceof ShehuitongError &&
      err.code === '1' &&
      err.message.startsWith('请求失败')
    ) {
      throw new ShehuitongError('验证码错误或已过期，请重新获取后再试。', err.code, false, err.step)
    }
    throw err
  })
  pendingAuthCookies = {}
  await persistPendingCookies(phone.trim(), {})
  const data = asRecord(res.data)
  const userRow = data.User ?? data.user
  if (userRow) holder.user = parseUser(userRow)
  const token = extractShehuitongToken(res.data) || extractShehuitongToken(userRow)
  if (token) holder.token = token
  diagState.at = Date.now()
  diagState.loginCode = res.code
  diagState.loginKeys = Object.keys(res.json)
  diagState.loginDataKeys = Object.keys(data)
  diagState.tokenFound = Boolean(token)
  diagState.cookiesAfterLogin = Object.keys(holder.cookies)
  const site = parseSite(data.Site ?? data.site ?? data.Home)
  if (site) holder.site = site
  const purse = parsePurse(data, null)
  if (purse) {
    holder.purse = purse
    if (!holder.site && purse.siteId) {
      holder.site = { id: purse.siteId, name: `网点 ${purse.siteId}` }
    }
  }
  try {
    // 官方 App 在 useSMSCode 之后会先跳页面再选钱包（中间隔了几百毫秒）；
    // 我们这里是同一拍紧接着发请求，服务器会话还没落盘时会被判成「未知登录」，
    // 所以先等一小会儿，仍然判未登录就再等一次重试。
    await sleep(350)
    try {
      await resolveShehuitongBinding(holder)
    } catch (err) {
      if (!(err instanceof ShehuitongError) || !err.authInvalid) throw err
      diagState.bindingRetried = true
      await sleep(700)
      await resolveShehuitongBinding(holder)
    }
  } catch (err) {
    // 注意：走到这里说明 useSMSCode 已经登录成功（code 0）。
    // 后续补全网点/钱包的接口若报「未登录」，不能把已经成功的登录判成失败，
    // 否则用户会卡在「未知登录」重试。保留会话，让页面上的「刷新」再试即可。
    if (err instanceof ShehuitongError) {
      holder.bindingError = err.message
      holder.bindingStep = err.step
    }
  }
  return holder
}

function extractShehuitongToken(raw: unknown): string {
  const row = asRecord(raw)
  const keys = [
    'Token',
    'token',
    'TokenID',
    'TokenId',
    'tokenId',
    'AccessToken',
    'accessToken',
    'AuthToken',
    'authToken',
    'SessionId',
    'sessionId',
    'SessionKey',
    'sessionKey',
    'Key',
    'key',
    'Ticket',
    'ticket',
  ]
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

export async function scanShehuitongPos(
  session: ShehuitongSession,
  rawQr: string,
): Promise<{ site: ShehuitongSite | null; pos: ShehuitongPos }> {
  const res = await sheRequest(session, 'POST', '/portal/scanPos', {
    body: { URL: rawQr.trim() },
    allowCodes: [0, 22],
  })
  const data = asRecord(res.data)
  const site = parseSite(data.Site)
  const pos = parsePos(data.Pos, site?.id ?? session.site?.id ?? 0)
  if (!pos) throw new ShehuitongError('二维码未返回可用设备信息，请确认扫码的是社慧通设备码')
  return { site, pos }
}

export async function fetchShehuitongQuote(
  session: ShehuitongSession,
  siteId: number,
  modeId: number,
  quoteNum: number,
): Promise<ShehuitongQuote> {
  const res = await sheRequest(
    session,
    'GET',
    `/site/${siteId}.wise/config/quote/${modeId}/${quoteNum}.wise`,
  )
  const data = asRecord(res.data)
  const scene = asRecord(data.Scene)
  const options: ShehuitongQuoteOption[] = []
  if (Array.isArray(data.Options)) {
    data.Options.forEach((item, arrayIndex) => {
      const row = asRecord(item)
      const index = pickInt(row, 'Index') || arrayIndex
      const price = pickNumber(row, 'Price', 'price')
      const qty = pickInt(row, 'Qty', 'qty')
      const name = pickString(row, 'Name', 'name') || `${price.toFixed(2)} 元`
      options.push({ index, name, price, qty, raw: { ...row } })
    })
  }
  const price = pickNumber(data, 'Price')
  const qty = pickInt(data, 'Qty')
  if (!options.length && price > 0) {
    options.push({
      index: 0,
      name: qty > 0 ? `${price.toFixed(2)} 元 / ${qty} 分钟` : `${price.toFixed(2)} 元`,
      price,
      qty,
      raw: { Price: price, Qty: qty },
    })
  }
  return {
    sceneId: pickInt(scene, 'ID'),
    sceneName: pickString(scene, 'Name'),
    active: data.Active === undefined ? true : Boolean(data.Active),
    notice: pickString(data, 'Notice'),
    price,
    qty,
    options,
  }
}

export async function fetchShehuitongWashRelation(
  session: ShehuitongSession,
  siteId: number,
  posId: number,
): Promise<ShehuitongWashRelation> {
  const res = await sheRequest(session, 'GET', `/site/${siteId}.wise/config/pos/${posId}.wise/relation`)
  return parseWashRelation(res.data)
}

export function isShehuitongWasher(pos: ShehuitongPos | null | undefined): boolean {
  return pos?.modeId === 601 || pos?.modeId === 602
}

export async function startShehuitongOrder(
  session: ShehuitongSession,
  posId: number,
  option: ShehuitongQuoteOption,
  optionIndex: number,
  wash?: ShehuitongWashSelection,
): Promise<ShehuitongOrder> {
  const res = await sheRequest(session, 'POST', '/purse/selected/startOrder', {
    body: {
      Pos: { ID: posId },
      Option: option.raw ?? { Index: option.index, Name: option.name, Price: option.price, Qty: option.qty },
      OptionIndex: optionIndex,
      Type: 3,
      NToken: '',
      ConnStart: { ID: 0 },
      ReserveON: false,
      BlePosState: { BlePosON: false, OrderCount: 0 },
      UserTicketID: '',
      PYPON: false,
      WashSelect: {
        DetOptionIndex: wash?.detergent?.index ?? -1,
        DetOption: wash?.detergent?.raw ?? {},
        DisOptionIndex: wash?.disinfectant?.index ?? -1,
        DisOption: wash?.disinfectant?.raw ?? {},
      },
      FreeCleanON: Boolean(wash?.freeClean),
    },
  })
  const data = asRecord(res.data)
  const orderRaw = data.Order && typeof data.Order === 'object' ? data.Order : data
  const serial = pickString(asRecord(orderRaw), 'Serial') || pickString(data, 'Serial')
  if (!serial) throw new ShehuitongError('下单响应缺少订单号，结果未确认，请刷新订单/余额核对')
  return parseOrder(orderRaw, serial)
}

export async function fetchShehuitongOrder(
  session: ShehuitongSession,
  serial: string,
): Promise<ShehuitongOrder> {
  const res = await sheRequest(session, 'GET', `/purse/selected/order/${encodeURIComponent(serial)}.wise`)
  const data = asRecord(res.data)
  const order = parseOrder(data, serial)
  if (!order.serial) throw new ShehuitongError('订单详情缺少订单号，结果未确认')
  return order
}

export async function fetchShehuitongOrderLineStatus(
  session: ShehuitongSession,
  serial: string,
): Promise<ShehuitongOrderLineStatus> {
  const res = await sheRequest(
    session,
    'GET',
    `/purse/selected/order/${encodeURIComponent(serial)}.wise/lineStatus`,
  )
  const data = asRecord(res.data)
  return {
    orderSerial: pickString(data, 'OrderSerial', 'Serial') || serial,
    posId: pickInt(data, 'PosID', 'PosId'),
    startStatus: Boolean(data.StartStatus),
    stopStatus: Boolean(data.StopStatus),
  }
}

export async function startShehuitongWash(
  session: ShehuitongSession,
  serial: string,
  posId: number,
): Promise<void> {
  await sheRequest(session, 'POST', '/purse/selected/startWash', {
    body: { Serial: serial, PosID: posId },
  })
}

export async function stopShehuitongWash(
  session: ShehuitongSession,
  serial: string,
  posId: number,
): Promise<void> {
  await sheRequest(session, 'POST', '/purse/selected/stopWash', {
    body: { Serial: serial, PosID: posId },
  })
}

export async function controlShehuitongOrder(
  session: ShehuitongSession,
  serial: string,
  act: ShehuitongOrderAct,
): Promise<void> {
  await sheRequest(session, 'POST', '/purse/selected/order/cmdCtrlOrderPort', {
    body: { Serial: serial, PortIndex: 0, OrderAct: act },
  })
}

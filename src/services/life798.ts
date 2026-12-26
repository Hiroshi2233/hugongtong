import * as SecureStore from 'expo-secure-store'
import { fromByteArray } from 'base64-js'
import {
  LIFE798_APP_UA,
  LIFE798_APP_VERSION,
  LIFE798_DEV_END_PATH,
  LIFE798_DEV_START_PATH,
  life798DeviceSign,
  life798LoginSign,
} from './octSignature'

export const LIFE798_BASE = 'https://i.ilife798.com/api/v1'

const SESSION_KEY = 'hgt.life798.session.v1'
const REQUEST_TIMEOUT_MS = 15000

/** 服务端时间与手机本地时间的差值（毫秒），用于 798 3.1.10 签名时间桶校准。 */
let serverTimeOffsetMs = 0

export interface Life798Session {
  phone: string
  uid: string
  eid: string
  token: string
}

export interface Life798Captcha {
  imageBase64: string
  doubleRandom: string
  timestamp: string
}

export type Life798WaterKind = 'bath' | 'drink'
export type Life798DeviceKind = Life798WaterKind | 'unknown'

export interface Life798Device {
  id: string
  name: string
  kind: Life798DeviceKind
}

export interface Life798Wallet {
  endpointId: string
  name: string
  ownerId: string
  balance: number
}

export interface Life798Bill {
  id: string
  title: string
  amount: number
  kind: Life798WaterKind
  timeMs: number
}

export interface Life798Stats {
  today: number
  month: number
  year: number
}

export interface Life798BillData {
  bills: Life798Bill[]
  stats: Life798Stats
}

export class Life798Error extends Error {
  code?: string
  authInvalid: boolean

  constructor(message: string, code?: string, authInvalid = false) {
    super(message)
    this.name = 'Life798Error'
    this.code = code
    this.authInvalid = authInvalid
  }
}

type HeaderMode = 'plain' | 'app'

const APP_HEADERS: Record<string, string> = {
  'ApplicationType': '1,1',
  'VersionCode': LIFE798_APP_VERSION,
  'User-Agent': LIFE798_APP_UA,
  'Accept-Language': 'zh-Hans-CN;q=1',
}

function plausibleServerTime(ms: number): boolean {
  return Number.isFinite(ms) && ms > 1_577_836_800_000 && ms < 4_102_444_800_000
}

function calibrateServerTime(ms: number | undefined | null): void {
  if (typeof ms === 'number' && plausibleServerTime(ms)) {
    serverTimeOffsetMs = ms - Date.now()
  }
}

const CODE_MESSAGES: Record<string, string> = {
  '-99': '登录已过期，请重新登录慧生活798',
  '-21': '当前登录信息无权控制该设备，请重新登录后再试',
  '-88': '未签约代扣协议，请先在慧生活798官方客户端完成签约',
  '-87': '代扣签约已过期，请重新签约',
  '-52': '账户欠费，请充值后再使用',
  '-20': '未绑定一卡通账号，请先完成账户绑定',
  '-19': '设备准备中，请稍后重试',
  '-82': '账户需要支付，请先处理后再使用',
}

function codeMessage(code: number | string, serverMessage: string): string {
  const key = String(code)
  if (CODE_MESSAGES[key]) return CODE_MESSAGES[key]
  return serverMessage || `请求失败（code=${key}）`
}

function buildHeaders(
  token: string | null | undefined,
  mode: HeaderMode,
  hasJsonBody: boolean,
): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (hasJsonBody) headers['Content-Type'] = 'application/json'
  if (token) headers['Authorization'] = token
  if (mode === 'app') Object.assign(headers, APP_HEADERS)
  return headers
}

function buildQuery(
  query?: Record<string, string | number | boolean | null | undefined>,
): string {
  if (!query) return ''
  const parts: string[] = []
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return parts.length ? `?${parts.join('&')}` : ''
}

interface RequestOptions {
  query?: Record<string, string | number | boolean | null | undefined>
  body?: Record<string, unknown>
  token?: string
  mode?: HeaderMode
}

async function requestOnce(
  method: 'GET' | 'POST',
  path: string,
  options: RequestOptions,
): Promise<Record<string, unknown>> {
  const url = `${LIFE798_BASE}/${path}${buildQuery(options.query)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method,
      headers: buildHeaders(options.token, options.mode ?? 'plain', Boolean(options.body)),
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    })
    try {
      const dateHeader = res.headers.get('date')
      if (dateHeader) calibrateServerTime(Date.parse(dateHeader))
    } catch {
      /* 忽略时间校准失败 */
    }
    const text = await res.text()
    if (!res.ok) {
      throw new Life798Error(
        `HTTP ${res.status}，请求未完成`,
        String(res.status),
        res.status === 401 || res.status === 403,
      )
    }
    if (!text) {
      throw new Life798Error('服务器返回为空，结果未确认')
    }
    let decoded: unknown
    try {
      decoded = JSON.parse(text)
    } catch {
      throw new Life798Error('响应不是合法 JSON，结果未确认')
    }
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      throw new Life798Error('响应格式异常（顶层非对象），结果未确认')
    }
    const json = decoded as Record<string, unknown>
    if (typeof json.time === 'number') calibrateServerTime(json.time)
    const code = json.code
    if (typeof code !== 'number') {
      throw new Life798Error('响应缺少有效成功码，结果未确认')
    }
    if (code !== 0) {
      const serverMessage = String(json.msg ?? json.message ?? '').trim()
      throw new Life798Error(
        codeMessage(code, serverMessage),
        String(code),
        code === -99,
      )
    }
    return json
  } catch (err) {
    if (err instanceof Life798Error) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Life798Error('请求超时，结果可能尚未确认，请查询状态后再操作')
    }
    throw new Life798Error('网络请求失败，请检查网络后重试')
  } finally {
    clearTimeout(timer)
  }
}

function randomCaptchaKey(length = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export async function loadLife798Session(): Promise<Life798Session | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Life798Session>
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token.trim()) return null
    return {
      phone: String(parsed.phone ?? ''),
      uid: String(parsed.uid ?? ''),
      eid: String(parsed.eid ?? ''),
      token: parsed.token.trim(),
    }
  } catch {
    return null
  }
}

export async function saveLife798Session(session: Life798Session): Promise<void> {
  try {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* 安全存储不可用时保留内存登录态 */
  }
}

export async function clearLife798Session(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined)
}

export async function fetchLife798Captcha(): Promise<Life798Captcha> {
  const doubleRandom = randomCaptchaKey()
  const timestamp = String(Date.now())
  const url = `${LIFE798_BASE}/captcha/?s=${encodeURIComponent(doubleRandom)}&r=${encodeURIComponent(timestamp)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'image/*,*/*',
        'User-Agent': LIFE798_APP_UA,
        VersionCode: LIFE798_APP_VERSION,
      },
      signal: controller.signal,
    })
    try {
      const dateHeader = res.headers.get('date')
      if (dateHeader) calibrateServerTime(Date.parse(dateHeader))
    } catch {
      /* 忽略时间校准失败 */
    }
    if (!res.ok) {
      throw new Life798Error(`图形验证码请求失败（HTTP ${res.status}）`, String(res.status))
    }
    const buffer = await res.arrayBuffer()
    if (buffer.byteLength < 32) {
      throw new Life798Error('图形验证码返回异常，请重试')
    }
    return {
      imageBase64: fromByteArray(new Uint8Array(buffer)),
      doubleRandom,
      timestamp,
    }
  } catch (err) {
    if (err instanceof Life798Error) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Life798Error('图形验证码请求超时，请重试')
    }
    throw new Life798Error('图形验证码加载失败，请检查网络后重试')
  } finally {
    clearTimeout(timer)
  }
}

export function captchaDataUri(base64: string): string {
  const clean = base64.trim()
  const mime = clean.startsWith('/9j') ? 'image/jpeg' : 'image/png'
  return `data:${mime};base64,${clean}`
}

export async function sendLife798SmsCode(params: {
  doubleRandom: string
  imageCaptcha: string
  phone: string
}): Promise<void> {
  await requestOnce('POST', 'acc/login/code', {
    body: {
      s: params.doubleRandom,
      authCode: params.imageCaptcha.trim(),
      un: params.phone.trim(),
    },
    mode: 'app',
  })
}

export async function loginLife798(phone: string, smsCode: string): Promise<Life798Session> {
  const phoneTrim = phone.trim()
  const codeTrim = smsCode.trim()
  const requestLogin = async () => {
    const sign = life798LoginSign(phoneTrim, codeTrim, Date.now() + serverTimeOffsetMs)
    return requestOnce('POST', 'acc/login', {
      query: { sign },
      body: { authCode: codeTrim, un: phoneTrim },
      mode: 'app',
    })
  }
  let json: Record<string, unknown>
  try {
    json = await requestLogin()
  } catch (err) {
    // 若刚好跨过 30 秒签名时间桶，服务端可能返回版本/升级类错误，换新时间桶重试一次登录。
    if (err instanceof Life798Error && /升级|更新|版本/.test(err.message)) {
      json = await requestLogin()
    } else {
      throw err
    }
  }
  const data = json.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : {}
  const al = data.al && typeof data.al === 'object' ? (data.al as Record<string, unknown>) : {}
  const token = typeof al.token === 'string' ? al.token.trim() : ''
  if (!token) throw new Life798Error('登录返回缺少账号信息')
  return {
    phone: phone.trim(),
    uid: String(al.uid ?? ''),
    eid: String(al.eid ?? ''),
    token,
  }
}

function readNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function classifyByName(name: string): Life798DeviceKind {
  if (/饮水|直饮|开水|接水|水机|drink/i.test(name)) return 'drink'
  if (/洗浴|淋浴|浴室|热水|澡|shower|bath/i.test(name)) return 'bath'
  return 'unknown'
}

function classifyDevice(row: Record<string, unknown>, name: string): Life798DeviceKind {
  const raw = row.ptype ?? row.type ?? row.devType ?? row.dev_type ?? row.deviceType ?? row.device_type ?? row.kind ?? row.cata ?? row.category
  const numeric = readNumber(raw)
  if (numeric === 21) return 'bath'
  if (numeric === 91 || numeric === 6) return 'drink'
  if (typeof raw === 'string') {
    const byRaw = classifyByName(raw)
    if (byRaw !== 'unknown') return byRaw
  }
  return classifyByName(name)
}

export async function fetchLife798Devices(session: Life798Session): Promise<Life798Device[]> {
  const json = await requestOnce('GET', 'ui/app/master', {
    token: session.token,
    mode: 'app',
  })
  const data = json.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : {}
  const favos = Array.isArray(data.favos) ? data.favos : []
  const devices: Life798Device[] = []
  for (const item of favos) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const id = String(row.id ?? row.did ?? '').trim()
    if (!id) continue
    const name = String(row.name ?? '').trim() || `设备 ${id.slice(-6)}`
    devices.push({ id, name, kind: classifyDevice(row, name) })
  }
  return devices.reverse()
}

export async function fetchLife798DeviceStatus(
  session: Life798Session,
  deviceId: string,
): Promise<{ idle: boolean | null }> {
  const json = await requestOnce('GET', 'ui/app/dev/status', {
    token: session.token,
    query: { did: deviceId, more: false },
    mode: 'app',
  })
  const data = json.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : {}
  const device = data.device && typeof data.device === 'object' ? (data.device as Record<string, unknown>) : {}
  const gene = device.gene && typeof device.gene === 'object' ? (device.gene as Record<string, unknown>) : {}
  const geneStatus = readNumber(gene.status)
  let subStatus: number | undefined
  const subs = device.subs
  if (Array.isArray(subs) && subs.length && subs[0] && typeof subs[0] === 'object') {
    subStatus = readNumber((subs[0] as Record<string, unknown>).status)
  }
  if (geneStatus === undefined && subStatus === undefined) return { idle: null }
  return { idle: geneStatus === 99 || subStatus === 0 }
}

async function ensureLife798DeviceIdentity(session: Life798Session): Promise<string> {
  let uid = String(session.uid ?? '').trim()
  if (uid.length < 8 || serverTimeOffsetMs === 0) {
    try {
      const json = await requestOnce('GET', 'acc/view-info', {
        token: session.token,
        mode: 'app',
      })
      const data =
        json.data && typeof json.data === 'object'
          ? (json.data as Record<string, unknown>)
          : {}
      const id = String(data.id ?? data.uid ?? '').trim()
      if (id.length >= 8) {
        uid = id
        session.uid = id
      }
    } catch (err) {
      if (err instanceof Life798Error && err.authInvalid) throw err
    }
  }
  if (uid.length < 8) {
    throw new Life798Error('无法签名：缺少账号标识，请退出后重新登录慧生活798')
  }
  return uid
}

export async function startLife798Device(
  session: Life798Session,
  deviceId: string,
  kind: Life798WaterKind,
): Promise<void> {
  const uid = await ensureLife798DeviceIdentity(session)
  const params: Record<string, string> =
    kind === 'bath'
      ? { did: deviceId, upgrade: 'true', ptype: '21', args: '', rcp: 'false', cnt: '1' }
      : { did: deviceId, upgrade: 'true', ptype: '91', rcp: 'false', cnt: '1' }
  const sign = life798DeviceSign(
    params,
    session.token,
    uid,
    LIFE798_DEV_START_PATH,
    Date.now() + serverTimeOffsetMs,
  )
  if (!sign) throw new Life798Error('无法签名：缺少账号标识或服务器时间')
  await requestOnce('GET', 'dev/start', {
    token: session.token,
    query: { ...params, sign },
    mode: 'app',
  })
}

export async function stopLife798Device(
  session: Life798Session,
  deviceId: string,
  kind: Life798WaterKind,
): Promise<void> {
  void kind
  const uid = await ensureLife798DeviceIdentity(session)
  const params: Record<string, string> = { did: deviceId, rcp: 'false' }
  const sign = life798DeviceSign(
    params,
    session.token,
    uid,
    LIFE798_DEV_END_PATH,
    Date.now() + serverTimeOffsetMs,
  )
  if (!sign) throw new Life798Error('无法签名：缺少账号标识或服务器时间')
  await requestOnce('GET', 'dev/end', {
    token: session.token,
    query: { ...params, sign },
    mode: 'app',
  })
}

export async function setLife798Favorite(
  session: Life798Session,
  deviceId: string,
  remove: boolean,
): Promise<void> {
  await requestOnce('GET', 'dev/favo', {
    token: session.token,
    query: { did: deviceId.trim(), remove },
    mode: 'app',
  })
}

function parseWalletEntry(value: unknown): Life798Wallet | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const ep = raw.ep && typeof raw.ep === 'object' ? (raw.ep as Record<string, unknown>) : {}
  const owner = raw.owner && typeof raw.owner === 'object' ? (raw.owner as Record<string, unknown>) : {}
  const balance = readNumber(raw.total) ?? readNumber(raw.olCash) ?? readNumber(raw.balance) ?? 0
  return {
    endpointId: String(ep.id ?? raw.endpointId ?? raw.eid ?? ''),
    name: String(ep.name ?? raw.name ?? '慧生活798钱包'),
    ownerId: String(owner.id ?? raw.ownerId ?? ''),
    balance,
  }
}

export async function fetchLife798Wallet(session: Life798Session): Promise<Life798Wallet | null> {
  const json = await requestOnce('GET', 'acc/wallet/owner', {
    token: session.token,
    mode: 'app',
  })
  const data = json.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : {}
  const entries: unknown[] = []
  if (Array.isArray(json.data)) {
    entries.push(...json.data)
  } else {
    if (Array.isArray(data.aw)) entries.push(...data.aw)
    else if (data.aw && typeof data.aw === 'object') entries.push(data.aw)
    if (Array.isArray(data.eps)) entries.push(...data.eps)
  }
  const wallets = entries
    .map(parseWalletEntry)
    .filter((item): item is Life798Wallet => Boolean(item))
  if (!wallets.length) return null
  if (session.eid) {
    const matched = wallets.find((item) => item.endpointId === session.eid)
    if (matched) return matched
  }
  return wallets[0]
}

function normalizeEpochMs(value: number | undefined): number {
  if (!value || value <= 0) return 0
  return value < 10_000_000_000 ? value * 1000 : value
}

function parseLife798BillRows(records: unknown[]): Life798Bill[] {
  const seen = new Set<string>()
  const bills: Life798Bill[] = []
  for (const item of records) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    if (Number(row.status) !== 3) continue
    const type = readNumber(row.type)
    const cata = readNumber(row.cata)
    const dev = row.dev && typeof row.dev === 'object' ? (row.dev as Record<string, unknown>) : {}
    const devName = String(dev.name ?? '').trim()
    const isConsumption =
      type === 21 ||
      type === 91 ||
      cata === 6 ||
      Boolean(devName || dev.id)
    if (!isConsumption) continue
    if (type !== undefined && type !== 21 && type !== 91 && cata !== 6 && !devName && !dev.id) continue

    const promo = row.promo && typeof row.promo === 'object' ? (row.promo as Record<string, unknown>) : {}
    const discount = Number(promo.type) === 4 ? readNumber(row.discount) ?? 0 : 0
    const payment = readNumber(row.payment) ?? readNumber(row.amount) ?? 0
    const amount = Math.round((Math.max(0, payment) + Math.max(0, discount)) * 100) / 100
    const timeMs = normalizeEpochMs(readNumber(row.utime) ?? readNumber(row.ctime))
    const id =
      String(row.id ?? row.billId ?? row.sn ?? '').trim() ||
      `${timeMs}-${amount}-${devName || String(row.msg ?? '')}`
    if (seen.has(id)) continue
    seen.add(id)

    const title = devName || String(row.msg ?? row.title ?? '').trim()
    let kind: Life798WaterKind
    if (type === 21) kind = 'bath'
    else if (type === 91 || cata === 6) kind = 'drink'
    else kind = classifyByName(title) === 'bath' ? 'bath' : 'drink'
    bills.push({
      id,
      title: title || (kind === 'bath' ? '洗浴消费' : '饮水消费'),
      amount,
      kind,
      timeMs,
    })
  }
  return bills.sort((a, b) => b.timeMs - a.timeMs)
}

function computeLife798Stats(bills: Life798Bill[]): Life798Stats {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const startOfYear = new Date(now.getFullYear(), 0, 1).getTime()
  const upperBound = now.getTime() + 24 * 3600 * 1000
  let today = 0
  let month = 0
  let year = 0
  for (const bill of bills) {
    if (!bill.timeMs || bill.timeMs > upperBound) continue
    if (bill.timeMs >= startOfYear) year += bill.amount
    if (bill.timeMs >= startOfMonth) month += bill.amount
    if (bill.timeMs >= startOfToday) today += bill.amount
  }
  const round = (value: number) => Math.round(value * 100) / 100
  return { today: round(today), month: round(month), year: round(year) }
}

export async function fetchLife798Bills(
  session: Life798Session,
  maxPages = 3,
): Promise<Life798BillData> {
  const records: unknown[] = []
  for (let page = 0; page < maxPages; page += 1) {
    const json = await requestOnce('GET', 'bill/lst-owner', {
      token: session.token,
      query: { page, size: 20 },
      mode: 'app',
    })
    const data = json.data
    let list: unknown[] = []
    if (Array.isArray(data)) list = data
    else if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>
      const candidate = obj.records ?? obj.list ?? obj.content ?? obj.items
      if (Array.isArray(candidate)) list = candidate
    }
    records.push(...list)
    if (list.length < 20) break
  }
  const bills = parseLife798BillRows(records)
  return { bills, stats: computeLife798Stats(bills) }
}

export function parseLife798DeviceId(raw: string): string {
  const input = raw.trim()
  if (!input) return ''
  let decoded = input
  try {
    decoded = decodeURIComponent(input)
  } catch {
    decoded = input
  }
  const keyed = decoded.match(
    /(?:[?&#;,\s{]|^)["']?(?:did|deviceId|device_id|id)["']?\s*(?:=|:)\s*["']?([^&#/,\s}"']+)/i,
  )
  if (keyed?.[1]) {
    return keyed[1].trim().replace(/^["']|["']$/g, '').slice(0, 160)
  }
  try {
    const url = new URL(decoded)
    if (['http:', 'https:', 'ilife:'].includes(url.protocol)) {
      const segments = url.pathname
        .split('/')
        .map((part) => {
          try {
            return decodeURIComponent(part)
          } catch {
            return part
          }
        })
        .map((part) => part.trim())
        .filter(Boolean)
      const markers = ['device', 'devices', 'did', 'bind', 'binding', 'q', 'qr']
      let markerIndex = -1
      segments.forEach((part, index) => {
        if (markers.includes(part.toLowerCase())) markerIndex = index
      })
      if (markerIndex >= 0) {
        const found = [...segments.slice(markerIndex + 1)]
          .reverse()
          .find((part) => /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/.test(part) && /\d/.test(part))
        if (found) return found
      }
      const strong = [...segments].reverse().find((part) => /^\d{8,32}$/.test(part))
      if (strong) return strong
    }
  } catch {
    /* 不是 URL，按设备号处理 */
  }
  return decoded
    .replace(/^(did|DID):/, '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .slice(0, 160)
}

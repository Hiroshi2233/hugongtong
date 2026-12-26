import * as SecureStore from 'expo-secure-store'
import { cookieFetch, type CookieJar } from './cookieFetch'

export const UJING_BASE = 'https://phoenix.ujing.online/api/v1/'

const SESSION_KEY = 'hgt.ujing.session.v1'
const TIMEOUT_MS = 15000

/**
 * 客户端指纹（对齐 2026-09 实机验证版本）：
 * - 取码 / 登录：ZI + 2.4.3 + iOS UA
 * - 业务（扫码 / 套餐 / 订单）：BI + 2.4.2 + weex 1.1.30 + iOS UA
 * 服务端收紧校验时先改这里。
 */
const APP_CODE_ACCOUNT = 'ZI'
const APP_VERSION_ACCOUNT = '2.4.3'
const UA_ACCOUNT = 'U jing/2.4.3 (iPhone; iOS 17.3; Scale/3.00)'
const APP_CODE_BUSINESS = 'BI'
const APP_VERSION_BUSINESS = '2.4.2'
const UA_BUSINESS = 'U jing/2.4.2 (iPhone; iOS 17.0.1; Scale/3.00)'
const WEEX_VERSION = '1.1.30'
const USER_GEO_UNKNOWN = '-180.000000,-180.000000'
const MOBILE_BRAND = 'apple'
const MOBILE_MODEL = 'iPhone14,5'

/** 发送验证码与登录之间共享的临时 Cookie（验证码接口可能下发会话 Cookie）。 */
let pendingCookies: CookieJar = {}

export class UjingError extends Error {
  code?: string
  authInvalid: boolean
  constructor(message: string, code?: string, authInvalid = false) {
    super(message)
    this.name = 'UjingError'
    this.code = code
    this.authInvalid = authInvalid
  }
}

export interface UjingSession {
  mobile: string
  token: string
  userId: string
  serviceSubjectId: string
  cookies: CookieJar
}

export interface UjingWasherModel {
  id: number
  name: string
  priceFen: number
  timeMinutes: number
  isDefault?: boolean
}

export interface UjingWasherProgram {
  deviceId: string
  deviceTypeId: number
  storeId: string
  deviceNo: string
  deviceTypeName: string
  storeName: string
  status: string
  reason: string
  createOrderEnabled: boolean
  defaultWashModelId: number
  models: UjingWasherModel[]
  /** 设备业务类型：1 洗衣机 / 2 烘干机（下单 body 的 type 字段）。 */
  type: number
  /** 机型开放水温选择（true 时下单才带 washTemperatureId）。 */
  washTemperatureEnabled: boolean
  /** 机型强制投放洗涤剂（下单带 wp_detergentGearId = 1）。 */
  forceDetergent: boolean
  /** 机型强制投放消毒液（下单带 wp_disinfectantGearId = 4）。 */
  forceDisinfectant: boolean
}

export interface UjingWasherOrder {
  orderId: string
  deviceNo: string
  statusText: string
  payPrice: string
  status: string
  remainTimeSeconds: number
  countDownSeconds: number
  fetchedAt: number
  /** 支付标记：0 未付 / 1 已付 */
  paid: boolean
}

const STATUS_TEXT: Record<string, string> = {
  pending: '待查询',
  '0': '已创建',
  '10': '待支付',
  '17': '支付处理中',
  '20': '已支付 · 待启动',
  '21': '启动中',
  '22': '自洁启动中',
  '24': '正在投放洗衣液',
  '29': '订单保护中',
  '30': '自洁中',
  '35': '自洁完成',
  '40': '洗涤中',
  '50': '已完成',
  '51': '支付超时',
  '52': '启动失败',
  '53': '已取消',
  '60': '已取消',
  cancelled: '已取消',
}

export function ujingStatusLabel(status: string): string {
  if (!status) return '状态未知'
  return STATUS_TEXT[status] ?? `状态 ${status}`
}

const ACTIVE_STATUSES = new Set([
  'pending',
  '0',
  '10',
  '17',
  '20',
  '21',
  '22',
  '24',
  '29',
  '30',
  '35',
  '40',
])

export function ujingIsActiveStatus(status: string): boolean {
  return ACTIVE_STATUSES.has(status)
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

function pickBool(obj: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = obj[key]
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    const lowered = value.trim().toLowerCase()
    if (lowered === 'true' || lowered === '1') return true
    if (lowered === 'false' || lowered === '0') return false
  }
  return fallback
}

export function extractUjingQrCode(raw: string): string {
  const text = raw.trim()
  if (!text) return ''
  const index = text.indexOf('cd=')
  if (index < 0) return text
  const value = text.slice(index + 3)
  const end = value.indexOf('&')
  return (end >= 0 ? value.slice(0, end) : value).trim()
}

function isSessionExpired(code: number, message: string): boolean {
  if (code === 401 || code === -99) return true
  if (!message) return false
  if (message.includes('未登录') || message.includes('未登陆')) return true
  if (message.includes('请先登录') || message.includes('请先登陆')) return true
  return message.includes('登录') && (message.includes('过期') || message.includes('失效'))
}

export async function loadUjingSession(): Promise<UjingSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<UjingSession>
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token.trim()) return null
    return {
      mobile: String(parsed.mobile ?? ''),
      token: parsed.token.trim(),
      userId: String(parsed.userId ?? ''),
      serviceSubjectId: String(parsed.serviceSubjectId ?? ''),
      cookies: parsed.cookies && typeof parsed.cookies === 'object' ? (parsed.cookies as CookieJar) : {},
    }
  } catch {
    return null
  }
}

export async function saveUjingSession(session: UjingSession): Promise<void> {
  try {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* 忽略安全存储失败，保留内存登录态 */
  }
}

export async function clearUjingSession(): Promise<void> {
  pendingCookies = {}
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined)
}

interface UjingRequestOptions {
  query?: Record<string, string | number | boolean | undefined>
  body?: Record<string, unknown>
  /** 'ZI' 账号组 / 'BI' 业务组（默认业务组） */
  appCode?: string
  auth?: boolean
  /** 允许即使非 0 也返回响应体的业务码（例如启动受理 1703） */
  acceptCodes?: number[]
}

function buildQuery(query?: Record<string, string | number | boolean | undefined>): string {
  if (!query) return ''
  const parts: string[] = []
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return parts.length ? `?${parts.join('&')}` : ''
}

function buildHeaders(options: UjingRequestOptions, token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': '*/*',
    'Accept-Language': 'zh-Hans-CN;q=1',
    'x-user-geo': USER_GEO_UNKNOWN,
    'x-mobile-brand': MOBILE_BRAND,
    'x-mobile-model': MOBILE_MODEL,
  }
  if (options.appCode === APP_CODE_ACCOUNT) {
    headers['x-app-code'] = APP_CODE_ACCOUNT
    headers['x-app-version'] = APP_VERSION_ACCOUNT
    headers['User-Agent'] = UA_ACCOUNT
  } else {
    headers['x-app-code'] = APP_CODE_BUSINESS
    headers['x-app-version'] = APP_VERSION_BUSINESS
    headers['weex-version'] = WEEX_VERSION
    headers['User-Agent'] = UA_BUSINESS
  }
  if (options.auth && token) headers['Authorization'] = `Bearer ${token}`
  if (options.body) headers['Content-Type'] = 'application/json; charset=utf-8'
  return headers
}

async function ujingRequest(
  session: UjingSession | null,
  method: 'GET' | 'POST',
  path: string,
  options: UjingRequestOptions = {},
): Promise<Record<string, unknown>> {
  if (options.auth && !session?.token) throw new UjingError('请先登录 U净账号')
  const url = `${UJING_BASE}${path}${buildQuery(options.query)}`
  const headers = buildHeaders(options, session?.token)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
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
    if (!res.ok) {
      throw new UjingError(
        `HTTP ${res.status}，请求未完成`,
        String(res.status),
        res.status === 401 || res.status === 403,
      )
    }
    if (!text) throw new UjingError('服务器返回为空，结果未确认')
    let decoded: unknown
    try {
      decoded = JSON.parse(text)
    } catch {
      throw new UjingError('响应不是合法 JSON，结果未确认')
    }
    const json = asRecord(decoded)
    const code = json.code
    if (typeof code !== 'number') throw new UjingError('响应缺少有效成功码，结果未确认')
    const message = pickString(json, 'message', 'msg')
    if (code !== 0) {
      const accepted = options.acceptCodes?.includes(code) ?? false
      if (!accepted) {
        throw new UjingError(
          message || `请求失败（code=${code}）`,
          String(code),
          isSessionExpired(code, message),
        )
      }
    }
    return json
  } catch (err) {
    if (err instanceof UjingError) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new UjingError('请求超时，结果可能尚未确认，请查询订单后再操作')
    }
    throw new UjingError('网络请求失败，请检查网络后重试')
  } finally {
    clearTimeout(timer)
  }
}

function readData(json: Record<string, unknown>): unknown {
  return json.data
}

export async function requestUjingSmsCode(mobile: string): Promise<void> {
  const holder: UjingSession = {
    mobile: mobile.trim(),
    token: '',
    userId: '',
    serviceSubjectId: '',
    cookies: { ...pendingCookies },
  }
  await ujingRequest(holder, 'GET', 'captcha', {
    appCode: APP_CODE_ACCOUNT,
    query: {
      mobile: mobile.trim(),
      type: 1,
      sessionId: 'AFS_SWITCH_OFF',
      token: 'AFS_SWITCH_OFF',
      sig: 'AFS_SWITCH_OFF',
    },
  })
  pendingCookies = holder.cookies
}

export async function loginUjing(mobile: string, captcha: string): Promise<UjingSession> {
  const holder: UjingSession = {
    mobile: mobile.trim(),
    token: '',
    userId: '',
    serviceSubjectId: '',
    cookies: { ...pendingCookies },
  }
  const json = await ujingRequest(holder, 'POST', 'login', {
    appCode: APP_CODE_ACCOUNT,
    body: { mobile: mobile.trim(), captcha: captcha.trim() },
  })
  pendingCookies = {}
  const data = asRecord(readData(json))
  const token = pickString(data, 'token')
  if (!token) throw new UjingError('登录响应缺少有效 token，结果未确认')
  return {
    mobile: pickString(data, 'mobile') || mobile.trim(),
    token,
    userId: pickString(data, 'userId'),
    serviceSubjectId: pickString(data, 'serviceSubjectId'),
    cookies: holder.cookies,
  }
}

async function scanWasherRaw(
  session: UjingSession,
  qrCode: string,
): Promise<Record<string, unknown>> {
  return ujingRequest(session, 'POST', 'devices/scanWasherCode', {
    appCode: APP_CODE_BUSINESS,
    auth: true,
    body: { qrCode },
  })
}

export async function scanUjingWasher(
  session: UjingSession,
  rawQr: string,
): Promise<UjingWasherProgram> {
  const content = rawQr.trim()
  if (!content) throw new UjingError('没有识别到洗衣机设备码')

  // 服务端要求二维码原文直传（由服务端解析）；失败时再退回旧的 cd= 提取值。
  let scanJson: Record<string, unknown>
  try {
    scanJson = await scanWasherRaw(session, content)
  } catch (err) {
    const extracted = extractUjingQrCode(content)
    const expired = err instanceof UjingError && err.authInvalid
    if (extracted && extracted !== content && !expired) {
      scanJson = await scanWasherRaw(session, extracted)
    } else {
      throw err
    }
  }
  const result = asRecord(asRecord(readData(scanJson)).result)
  const deviceId = pickString(result, 'deviceId')
  if (!deviceId) throw new UjingError('设备响应缺少 deviceId，结果未确认')
  const deviceTypeId = pickInt(result, 'deviceTypeId')
  const status = pickString(result, 'status')
  const reason = pickString(result, 'reason')
  const createOrderEnabled = pickBool(result, 'createOrderEnabled', true)
  if (!createOrderEnabled) {
    return {
      deviceId,
      deviceTypeId,
      storeId: '',
      deviceNo: '',
      deviceTypeName: '',
      storeName: '',
      status,
      reason,
      createOrderEnabled: false,
      defaultWashModelId: 0,
      models: [],
      type: 1,
      washTemperatureEnabled: false,
      forceDetergent: false,
      forceDisinfectant: false,
    }
  }
  const infoJson = await ujingRequest(session, 'GET', 'app/washer/devices/program/info', {
    appCode: APP_CODE_BUSINESS,
    auth: true,
    query: { deviceId },
  })
  const info = asRecord(readData(infoJson))
  const storeId = pickString(info, 'storeId')
  if (!storeId) throw new UjingError('套餐响应缺少门店信息，结果未确认')
  const models: UjingWasherModel[] = []
  const rawModels = info.deviceWashModel
  if (Array.isArray(rawModels)) {
    for (const item of rawModels) {
      const row = asRecord(item)
      const id = pickInt(row, 'workModelId')
      if (!id) continue
      if (pickBool(row, 'hide', false)) continue
      models.push({
        id,
        name: pickString(row, 'workModelName') || `档位 ${id}`,
        priceFen: pickInt(row, 'basePrice'),
        timeMinutes: pickInt(row, 'time'),
        isDefault: pickBool(row, 'isDefault', false),
      })
    }
  }
  let defaultWashModelId =
    models.find((model) => model.isDefault)?.id ??
    models.find((model) => model.id === 1)?.id ??
    0
  if (!defaultWashModelId && models.length) defaultWashModelId = models[0].id
  return {
    deviceId,
    deviceTypeId: deviceTypeId || pickInt(info, 'deviceTypeId'),
    storeId,
    deviceNo: pickString(info, 'deviceNo'),
    deviceTypeName: pickString(info, 'deviceTypeName'),
    storeName: pickString(info, 'storeName'),
    status,
    reason,
    createOrderEnabled: true,
    defaultWashModelId,
    models,
    type: pickInt(info, 'type') || 1,
    washTemperatureEnabled: pickBool(info, 'isWashTemperatureEnable', false),
    forceDetergent: pickBool(info, 'isForceDetergent', false),
    forceDisinfectant: pickBool(info, 'isForceDisinfectant', false),
  }
}

export async function createUjingWasherOrder(
  session: UjingSession,
  program: UjingWasherProgram,
  washModelId: number,
  temperatureId = 0,
  detergentGearId?: number,
  disinfectantGearId?: number,
): Promise<UjingWasherOrder> {
  if (!program.storeId) throw new UjingError('请先扫描洗衣机并获取套餐')
  const type = program.type === 2 ? 2 : 1
  const body: Record<string, unknown> = {
    type,
    deviceTypeId: program.deviceTypeId,
    deviceId: program.deviceId,
    deviceWashModelId: washModelId,
    storeId: program.storeId,
  }
  if (type !== 2) {
    if (program.washTemperatureEnabled && temperatureId > 0) {
      body.washTemperatureId = temperatureId
    }
    const detergent = detergentGearId ?? (program.forceDetergent ? 1 : undefined)
    if (detergent !== undefined) body.wp_detergentGearId = detergent
    const disinfectant = disinfectantGearId ?? (program.forceDisinfectant ? 4 : undefined)
    if (disinfectant !== undefined) body.wp_disinfectantGearId = disinfectant
  }
  const json = await ujingRequest(session, 'POST', 'orders/create', {
    appCode: APP_CODE_BUSINESS,
    auth: true,
    body,
  })
  const data = asRecord(readData(json))
  const orderId = pickString(data, 'orderId')
  if (!orderId || orderId === '0') throw new UjingError('创建订单结果未确认，缺少有效 orderId')
  return {
    orderId,
    deviceNo: program.deviceNo,
    statusText: '订单已创建，待查询状态',
    payPrice: '',
    status: 'pending',
    remainTimeSeconds: 0,
    countDownSeconds: 0,
    fetchedAt: Date.now(),
    paid: false,
  }
}

export async function fetchUjingWasherOrder(
  session: UjingSession,
  orderId: string,
): Promise<UjingWasherOrder> {
  const json = await ujingRequest(session, 'GET', `orders/${encodeURIComponent(orderId)}/detail`, {
    appCode: APP_CODE_BUSINESS,
    auth: true,
    query: { additional: 'price' },
  })
  const detail = asRecord(readData(json))
  const returnedId = pickString(detail, 'orderId')
  if (returnedId && returnedId !== orderId) {
    throw new UjingError('订单响应标识不匹配，结果未确认，请稍后刷新')
  }
  const status = pickString(detail, 'status')
  if (!status) throw new UjingError('订单详情缺少状态，结果未确认')
  const rawPrice = detail.payPrice
  let payPrice = ''
  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice)) {
    payPrice = `¥${rawPrice.toFixed(2)}`
  } else if (typeof rawPrice === 'string' && rawPrice.trim()) {
    const parsed = Number(rawPrice)
    payPrice = Number.isFinite(parsed) ? `¥${parsed.toFixed(2)}` : rawPrice.trim()
  }
  return {
    orderId,
    deviceNo: pickString(detail, 'deviceNo'),
    statusText: pickString(detail, 'statusRemark') || ujingStatusLabel(status),
    payPrice,
    status,
    remainTimeSeconds: pickInt(detail, 'remainTime'),
    countDownSeconds: pickInt(detail, 'countDown'),
    fetchedAt: Date.now(),
    paid: pickInt(detail, 'payFlag') === 1,
  }
}

export async function getUjingPaymentOrderInfo(
  session: UjingSession,
  orderId: string,
): Promise<string> {
  const json = await ujingRequest(session, 'GET', 'payment/arguments', {
    appCode: APP_CODE_BUSINESS,
    auth: true,
    query: {
      channel: 'alipay',
      orderId,
      couponId: '',
      isUseRedPacket: false,
      redPacketId: 0,
      alipayF2FNoAds: false,
      branchType: 0,
      jumpToAliMini: false,
      payVersion: 1,
    },
  })
  const payInfo = asRecord(asRecord(readData(json)).payInfo)
  const orderInfo = payInfo.orderInfo
  if (typeof orderInfo === 'string' && orderInfo.trim()) return orderInfo.trim()
  if (payInfo.prepayid || payInfo.prepayId) {
    throw new UjingError('服务端返回了微信支付参数，当前暂只支持支付宝')
  }
  if (typeof payInfo.h5_url === 'string' && payInfo.h5_url.trim()) {
    throw new UjingError('服务端返回了 H5 支付链接，当前暂只支持支付宝')
  }
  throw new UjingError('支付宝支付参数缺少 orderInfo')
}

/** 支付回跳后的确认查询。 */
export async function fetchUjingLastPayStatus(
  session: UjingSession,
  orderId: string,
): Promise<{ paid: boolean; status: string }> {
  const json = await ujingRequest(
    session,
    'GET',
    `app/payment/${encodeURIComponent(orderId)}/lastPayStatus`,
    { appCode: APP_CODE_BUSINESS, auth: true },
  )
  const data = asRecord(readData(json))
  return { paid: pickInt(data, 'payFlag') === 1, status: pickString(data, 'status') }
}

export async function startUjingWasherOrder(
  session: UjingSession,
  orderId: string,
): Promise<UjingWasherOrder> {
  // 受理判定：code == 0，或 1703 且内层 errorCode == 0
  const json = await ujingRequest(
    session,
    'GET',
    `orders/${encodeURIComponent(orderId)}/control/start`,
    { appCode: APP_CODE_BUSINESS, auth: true, acceptCodes: [1703] },
  )
  if (json.code === 1703) {
    const data = asRecord(readData(json))
    const innerCode = pickInt(data, 'errorCode')
    if (innerCode !== 0) {
      throw new UjingError(pickString(data, 'errorMessage') || '启动指令未被服务端受理', '1703')
    }
  }
  return fetchUjingWasherOrder(session, orderId)
}

export async function stopUjingWasherOrder(
  session: UjingSession,
  orderId: string,
): Promise<UjingWasherOrder> {
  await ujingRequest(session, 'GET', `orders/${encodeURIComponent(orderId)}/control/stop`, {
    appCode: APP_CODE_BUSINESS,
    auth: true,
  })
  return fetchUjingWasherOrder(session, orderId)
}

export async function cancelUjingWasherOrder(
  session: UjingSession,
  orderId: string,
): Promise<void> {
  await ujingRequest(session, 'POST', `orders/${encodeURIComponent(orderId)}/cancel`, {
    appCode: APP_CODE_BUSINESS,
    auth: true,
    body: { orderId },
  })
}

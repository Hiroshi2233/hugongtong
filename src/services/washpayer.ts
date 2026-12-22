export const WASHPAYER_BASE = 'https://www.washpayer.com'

export class WashpayerError extends Error {
  status: number

  constructor(message: string, status = 0) {
    super(message)
    this.name = 'WashpayerError'
    this.status = status
  }
}

export interface WpUserInfo {
  userId?: string
  nickname?: string
  avatarUrl?: string
  balance?: string
  productName?: string
  agentId?: string
  platformType?: string
  phone?: string
  [key: string]: unknown
}

export interface WpDeviceItem {
  logicalCode?: string
  groupId?: string
  groupName?: string
  devNo?: string
  devTypeCode?: string
  devTypeName?: string
  majorDeviceType?: string
  address?: string
  status?: number
  allPorts?: number
  usedPorts?: number
  usePorts?: number
  online?: boolean | number
  signal?: number | string
  lat?: number
  lng?: number
  [key: string]: unknown
}

export interface WpPort {
  portName?: string
  status?: string | number
  [key: string]: unknown
}

export interface WpDevType {
  code?: string
  name?: string
  chargeIndex?: Record<string, WpPort | string | number>
  [key: string]: unknown
}

export interface WpEquipment {
  logicalCode?: string
  groupId?: string
  groupName?: string
  groupNumber?: string
  devNo?: string
  devTypeName?: string
  majorDeviceType?: string
  address?: string
  serviceTel?: string
  devType?: WpDevType
  devTypeInfo?: WpDevType
  carConf?: unknown
  [key: string]: unknown
}

export interface WpPackage {
  id?: string
  name?: string
  price?: number | string
  payAmount?: number | string
  mid?: string
  unit?: string
  customUnit?: string
  time?: number | string
  minTime?: number | string
  maxTime?: number | string
  minFee?: number
  isDefault?: number | boolean
  backendPackageId?: string
  fromCustomPrice?: boolean
  editable?: boolean
  liquidId?: string
  [key: string]: unknown
}

export interface WpAllPackage {
  defaultPackage?: string
  package?: WpPackage[]
  tempPackage?: WpPackage[]
  policyType?: string
  priceDescription?: { package?: string; tempPackage?: string }
  [key: string]: unknown
}

/** 按默认套餐类型挑出可选套餐；保留自定义充值套餐（金额由用户在选择套餐时输入） */
export function selectablePackages(all: WpAllPackage | null): WpPackage[] {
  if (!all) return []
  const useTemp = all.defaultPackage === 'tempPackage'
  const primary = useTemp ? all.tempPackage : all.package
  const fallback = useTemp ? all.package : all.tempPackage
  const source = primary && primary.length ? primary : fallback ?? []
  return source.filter((pkg) => {
    if (pkg.id === 'customPackage' || pkg.fromCustomPrice) return true
    const price = Number(pkg.price ?? pkg.payAmount ?? NaN)
    return Number.isFinite(price) && price > 0
  })
}

export function makeStartKey(seed = ''): string {
  const prefix = String(seed || '').trim() || 'app'
  return `${prefix}-${Date.now()}-${Math.floor(10000 + Math.random() * 9000)}`
}

const CUSTOM_VALUE_DEVICE_CODES = new Set([
  101270, 101280, 101281, 101249, 101206, 102206, 103210, 102256, 100293,
  100298, 102217, 100294, 100295, 100299, 101298, 101299, 120002, 120008,
  101260, 106210, 101290, 101259, 103259, 107210, 105206, 101294, 101295,
  120005, 108267, 120010, 120009, 120011,
])

export type CustomPackageKind = 'money' | 'minutes' | 'hours'

/** policyType 为 power/billAsService/mix 或指定机型时，自定义值通过 customValue 提交 */
export function customPackageUsesCustomValue(
  deviceCode?: string | number | null,
  policyType?: string | null,
): boolean {
  if (policyType && ['power', 'billAsService', 'mix'].includes(policyType)) return true
  const code = Number(deviceCode)
  if (Number.isFinite(code) && CUSTOM_VALUE_DEVICE_CODES.has(code)) return true
  return false
}

export function customPackageUnit(pkg: WpPackage | null, usesCustomValue: boolean): string {
  // 充电页的自定义套餐统一按金额（元）输入，后端返回的 unit/customUnit 可能是“分钟”。
  if (usesCustomValue || pkg?.id === 'customPackage' || pkg?.fromCustomPrice) return '元'
  const raw = String(pkg?.customUnit || pkg?.unit || '').trim()
  if (raw) return raw
  return '元'
}

export function customPackageKind(unit: string): CustomPackageKind {
  if (unit.includes('元')) return 'money'
  if (unit.includes('分')) return 'minutes'
  if (unit.includes('时')) return 'hours'
  return 'money'
}

export interface WpBill {
  id: string
  amount?: string
  balance?: string
  via?: string
  groupName?: string
  createTime?: string
  ref?: string
}

export interface WpRecord {
  id?: string
  ownerId?: string
  via?: string
  amount?: string
  actualAmount?: string
  order_amount?: string
  orderNo?: string
  orderStatus?: string
  duration?: string
  portName?: string
  devTypeName?: string
  groupName?: string
  logicalCode?: string
  consumeType?: string
  createdTime?: string
  [key: string]: unknown
}

export interface WpUseOrder {
  id?: string
  orderNo?: string
  logicalCode?: string
  groupName?: string
  devTypeName?: string
  majorDeviceType?: string
  portName?: string
  port?: string | number
  chargeIndex?: string | number
  orderStatus?: string
  startTime?: string
  createdTime?: string
  duration?: string
  usedTime?: string | number
  stayTime?: string | number
  leftTime?: string | number
  leftTimeUnit?: string
  remLeftTime?: string | number
  needTime?: string | number
  actualNeedTime?: string | number
  elec?: string | number
  leftElec?: string | number
  needElec?: string | number
  power?: string | number
  voltage?: string | number
  outputVoltage?: string | number
  ampere?: string | number
  current?: string | number
  outputElec?: string | number
  coin?: string | number
  coins?: string | number
  chargedMoney?: string | number
  consumeMoney?: string | number
  leftMoney?: string | number
  occMoney?: string | number
  needPayMoney?: string | number
  coinMoney?: string | number
  elecPrice?: string | number
  servicePrice?: string | number
  sevicePrice?: string | number
  elecFee?: string | number
  serviceFee?: string | number
  totalPrice?: string | number
  cardLeftMoney?: string | number
  money?: string | number
  payAmount?: string | number
  pay_amount?: string | number
  orderAmount?: string | number
  order_amount?: string | number
  workStatus?: string | number
  workStatName?: string
  statusInfo?: string
  consumeType?: string
  [key: string]: unknown
}

type Query = Record<string, string | number | undefined>

function wpHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'jwt-token': token,
    'jwt-auth-domain': 'MyUser',
    platform: 'h5',
    Cookie: `MyUser_session_id=${token}; jwt_auth_domain=MyUser`,
    Referer: `${WASHPAYER_BASE}/user/index.html`,
    'User-Agent':
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36 MicroMessenger/8.0.50',
  }
  if (json) headers['Content-Type'] = 'application/json'
  return headers
}

async function wpRequest<T>(
  token: string,
  path: string,
  options: {
    method?: 'GET' | 'POST'
    query?: Query
    body?: unknown
  } = {},
): Promise<T> {
  const envelope = await wpEnvelope<T>(token, path, options)
  if (envelope.result === 0) {
    throw new WashpayerError(envelope.description || '操作失败')
  }
  return (envelope.payload ?? {}) as T
}

async function wpEnvelope<T>(
  token: string,
  path: string,
  options: {
    method?: 'GET' | 'POST'
    query?: Query
    body?: unknown
  } = {},
): Promise<{ payload?: T; result?: number; description?: string }> {
  const method = options.method ?? (options.body !== undefined ? 'POST' : 'GET')
  let url = `${WASHPAYER_BASE}${path}`
  if (options.query) {
    const qs = new URLSearchParams()
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined && value !== null) qs.append(key, String(value))
    }
    const queryString = qs.toString()
    if (queryString) url += `${url.includes('?') ? '&' : '?'}${queryString}`
  }
  const res = await fetch(url, {
    method,
    headers: wpHeaders(token, options.body !== undefined),
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  if (res.status === 401) {
    throw new WashpayerError('充电登录已过期，请重新导入登录令牌。', 401)
  }
  const text = await res.text()
  let json: { payload?: T; result?: number; description?: string }
  try {
    json = JSON.parse(text) as { payload?: T; result?: number; description?: string }
  } catch {
    throw new WashpayerError('充电服务返回异常，请稍后重试。', res.status)
  }
  if (!res.ok) {
    throw new WashpayerError(json.description || `充电服务返回 ${res.status}`, res.status)
  }
  return json
}

export async function wpUserInfo(token: string, logicalCode = ''): Promise<WpUserInfo> {
  return wpRequest<WpUserInfo>(token, '/user/userInfo', { query: { logicalCode } })
}

export async function wpBalance(
  token: string,
  logicalCode = '',
): Promise<{ balance: string; userId?: string; jifen?: number }> {
  return wpRequest(token, '/user/balance', { query: { logicalCode } })
}

export async function wpAssetSummary(
  token: string,
  logicalCode = '',
  groupId = '',
): Promise<{
  balanceSummary?: { key: string; title: string; value: string; unit: string }[]
  vCardSummary?: { title: string; value: string | number; unit: string }[]
  cardSummary?: { title: string; value: string | number; unit: string }[]
}> {
  return wpRequest(token, '/user/assetSummary', { query: { logicalCode, groupId } })
}

export async function wpCurrentUse(
  token: string,
  pageIndex = 1,
  pageSize = 10,
): Promise<{ dataList: WpUseOrder[]; total?: number }> {
  const payload = await wpRequest<{ dataList?: WpUseOrder[]; total?: number }>(
    token,
    '/user/getCurrentUse',
    { query: { pageIndex, pageSize } },
  )
  return { dataList: payload.dataList ?? [], total: payload.total }
}

export async function wpRecentlyDevice(
  token: string,
  pageIndex = 1,
  pageSize = 20,
  chargeType = 0,
): Promise<WpDeviceItem[]> {
  const payload = await wpRequest<{ items?: WpDeviceItem[] }>(
    token,
    '/user/getRecentlyDevice',
    { query: { pageIndex, pageSize, chargeType } },
  )
  return payload.items ?? []
}

export interface WpGroup {
  groupId?: string
  groupName?: string
  logicalCode?: string
  devTypeCode?: string
  address?: string
  [key: string]: unknown
}

export interface WpDiscount {
  id?: string
  ruleId?: string
  name?: string
  payAmount?: number | string
  coins?: number | string
  giveCoins?: number | string
  description?: string
  isRecommend?: boolean
  [key: string]: unknown
}

export async function wpRecentlyGroup(token: string): Promise<WpGroup[]> {
  const payload = await wpRequest<{ dataList?: WpGroup[] }>(
    token,
    '/user/getRecentlyGroup',
  )
  return payload.dataList ?? []
}

export interface WpDiscountConfig {
  groupName?: string
  discountList?: WpDiscount[]
  user_defined_recharge_amount?: boolean
  coin_not_equal_price?: boolean
  showRefundTips?: boolean
  discountInstructions?: string | null
  [key: string]: unknown
}

export async function wpAsynDiscountList(
  token: string,
  groupId: string,
  logicalCode: string,
): Promise<WpDiscountConfig> {
  return wpRequest<WpDiscountConfig>(token, '/user/asynDiscountList', {
    query: { groupId, logicalCode },
  })
}

export async function wpFirstOrderSpecial(
  token: string,
  logicalCode: string,
): Promise<{ discountList?: WpDiscount[] }> {
  return wpRequest<{ discountList?: WpDiscount[] }>(token, '/user/firstOrderSpecial', {
    query: { logicalCode },
  })
}

export async function wpSupportPayment(
  token: string,
  logicalCode: string,
  groupId: string,
): Promise<{ supportPayment?: string; payUrl?: string; [key: string]: unknown }> {
  return wpRequest(token, '/user/supportPayment', {
    query: { logicalCode, groupId },
  })
}

export interface WpGatewayPayload {
  payUrl?: string
  checkoutCounterHTML?: string
  outTradeNo?: string
  [key: string]: unknown
}

export async function wpRechargeGateway(
  token: string,
  input: {
    logicalCode: string
    groupId?: string
    attachParas: Record<string, unknown>
  },
): Promise<WpGatewayPayload> {
  const data = {
    logicalCode: input.logicalCode,
    groupId: input.groupId,
    type: 'charge',
    front_url: `${WASHPAYER_BASE}/user/index.html#/pages-user/charge/index`,
    attachParas: { ...input.attachParas, webType: 'unknown' },
  }
  return wpRequest<WpGatewayPayload>(token, '/user/pay/gateway', {
    query: { params: JSON.stringify(data) },
  })
}

export async function wpBillList(
  token: string,
  pageIndex = 1,
  pageSize = 30,
  groupId = 'all',
  via = 'all',
): Promise<{ count: number; dataList: WpBill[] }> {
  const payload = await wpRequest<{ count?: number; dataList?: WpBill[] }>(
    token,
    '/user/balance/getBillList',
    { query: { pageIndex, pageSize, groupId, via } },
  )
  return { count: payload.count ?? 0, dataList: payload.dataList ?? [] }
}

export async function wpChargeRecords(
  token: string,
  pageIndex = 1,
  pageSize = 20,
): Promise<WpRecord[]> {
  const payload = await wpRequest<{ dataList?: WpRecord[] }>(
    token,
    '/user/getChargeRecord',
    { query: { pageIndex, pageSize, cardId: '', groupId: '' } },
  )
  return payload.dataList ?? []
}

export async function wpTransactionRecords(
  token: string,
  pageIndex = 1,
  pageSize = 20,
): Promise<WpRecord[]> {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const endTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const from = new Date(now.getTime() - 365 * 24 * 3600 * 1000)
  const startTime = `${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}`
  const payload = await wpRequest<{ dataList?: WpRecord[] }>(
    token,
    '/user/asynTransactionRecord',
    { query: { pageIndex, pageSize, cardTicketId: '', startTime, endTime } },
  )
  return payload.dataList ?? []
}

export async function wpConsumeRecord(
  token: string,
  ownerId: string,
  id: string,
  orderNo = '',
): Promise<Record<string, unknown>> {
  return wpRequest(token, '/user/getConsumeRecord', {
    query: { ownerId, id, cardTicketId: '', orderNo },
  })
}

export async function wpChargeRecordDetail(
  token: string,
  id: string,
  ownerId: string,
): Promise<Record<string, unknown>> {
  return wpRequest(token, '/user/getChargeRecordDetail', {
    query: { id, ownerId },
  })
}

export interface WpPowerPoint {
  time?: string
  power2?: string
  voltage2?: string
  current2?: string
  temperature2?: string
  left_money?: string
  used_elec?: string
  leftTime?: string
  leftElec?: string
  consume?: string
}

function formatApiDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function parseApiDate(value?: string | number | null): Date | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const raw = String(value).trim()
  if (!raw) return null
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)
    ? raw.replace(' ', 'T')
    : raw
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

export async function wpActivePowerGraph(
  token: string,
  input: { logicalCode: string; startTime?: string; finishedTime?: string; port?: string | number },
): Promise<WpPowerPoint[]> {
  const start = parseApiDate(input.startTime)
  if (!start) return []
  const finished = parseApiDate(input.finishedTime)
  const now = new Date()
  const end = finished || new Date(Math.min(start.getTime() + 12 * 3600 * 1000, now.getTime()))
  const payload = await wpRequest<{ dataList?: WpPowerPoint[] }>(
    token,
    '/common/getPowerGraph',
    {
      query: {
        logicalCode: input.logicalCode,
        startTime: formatApiDateTime(start),
        endTime: formatApiDateTime(end),
        port: input.port === undefined || input.port === null ? '' : String(input.port),
      },
    },
  )
  return payload.dataList ?? []
}

export async function wpPowerGraph(
  token: string,
  orderNo: string,
): Promise<WpPowerPoint[]> {
  const payload = await wpRequest<{ dataList?: WpPowerPoint[] }>(
    token,
    '/common/getPowerGraphByOrder',
    { query: { orderNo } },
  )
  return payload.dataList ?? []
}

export async function wpEquipmentPara(
  token: string,
  logicalCode: string,
): Promise<WpEquipment> {
  return wpRequest<WpEquipment>(token, '/user/message/equipmentPara', {
    query: { logicalCode, refresh: 'false' },
  })
}

export async function wpRefreshPortStatus(
  token: string,
  logicalCode: string,
): Promise<{ devType?: WpDevType; carConf?: unknown; online?: number; signal?: number }> {
  return wpRequest(token, '/user/device/refreshPortStatus', {
    query: { logicalCode },
  })
}

export async function wpPreJudgment(
  token: string,
  logicalCode: string,
): Promise<{ result: number; payload: Record<string, unknown>; description?: string }> {
  const envelope = await wpEnvelope<Record<string, unknown>>(token, '/user/preJudgment', {
    query: { logicalCode },
  })
  return {
    result: Number(envelope.result ?? 0),
    payload: envelope.payload ?? {},
    description: envelope.description,
  }
}

export async function wpPortCanUse(
  token: string,
  logicalCode: string,
  chargeIndex: string,
): Promise<{ canUse: boolean; desc?: string }> {
  const payload = await wpRequest<{ canUse?: boolean; desc?: string }>(
    token,
    '/user/device/portCanUse',
    { method: 'POST', body: { logicalCode, chargeIndex } },
  )
  return { canUse: Boolean(payload.canUse), desc: payload.desc }
}

export async function wpAllPackage(
  token: string,
  logicalCode: string,
): Promise<WpAllPackage> {
  return wpRequest<WpAllPackage>(token, '/user/getAllPackage', {
    method: 'POST',
    body: { logicalCode },
  })
}

export interface WpStartPayload {
  devNo: string
  packageId: string
  attachParas: Record<string, unknown>
}

export async function wpCheckBeforeStart(
  token: string,
  payload: WpStartPayload,
): Promise<void> {
  const envelope = await wpEnvelope(token, '/user/device/checkBeforeStart', {
    method: 'POST',
    body: payload,
  })
  const result = Number(envelope.result ?? 0)
  if (result !== 1 && result !== 0) {
    throw new WashpayerError(
      envelope.description || '设备当前暂不可用，请更换端口或稍后重试。',
      result,
    )
  }
  if (result === 0 && envelope.description) {
    throw new WashpayerError(envelope.description)
  }
}

export async function wpStartAction(
  token: string,
  payload: WpStartPayload,
): Promise<{
  result: number
  payload: Record<string, unknown>
  description?: string
}> {
  const envelope = await wpEnvelope<Record<string, unknown>>(token, '/user/startAction', {
    method: 'POST',
    body: payload,
  })
  return {
    result: Number(envelope.result ?? 0),
    payload: envelope.payload ?? {},
    description: envelope.description,
  }
}

export async function wpStopCharge(
  token: string,
  order: { logicalCode: string; chargeIndex?: string | number; orderNo?: string },
): Promise<{ orderNo?: string }> {
  const payload = await wpRequest<{ orderNo?: string }>(token, '/user/stopCountDown', {
    method: 'POST',
    body: {
      logicalCode: order.logicalCode,
      chargeIndex: order.chargeIndex,
      orderNo: order.orderNo,
    },
  })
  return payload
}

export interface WpPayGatewayResult {
  result?: number
  description?: string
  payUrl?: string
  checkoutCounterHTML?: string
  outTradeNo?: string
  preOrder?: boolean
  appId?: string
  timeStamp?: string
  nonceStr?: string
  package?: string
  signType?: string
  paySign?: string
  [key: string]: unknown
}

export async function wpPayGateway(
  token: string,
  data: Record<string, unknown>,
): Promise<WpPayGatewayResult> {
  const envelope = await wpEnvelope<Record<string, unknown>>(token, '/user/pay/gateway', {
    query: { params: JSON.stringify(data) },
  })
  const result = Number(envelope.result ?? 0)
  if (result === 0) {
    throw new WashpayerError(envelope.description || '发起支付失败，请稍后重试。')
  }
  return {
    ...(envelope.payload ?? {}),
    result,
    description: envelope.description,
  } as WpPayGatewayResult
}

export async function wpWxpayGateway(
  token: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return wpRequest<Record<string, unknown>>(token, '/miniuser/wechat/wxpay/gateway', {
    method: 'POST',
    body,
  })
}

export function parseWashpayerQr(text: string): string | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const fromParam = /[?&](?:l|logicalCode|code)=([^&#]+)/i.exec(trimmed)
  if (fromParam) return decodeURIComponent(fromParam[1])
  if (/^https?:\/\//i.test(trimmed)) {
    const seg = trimmed.replace(/[#?].*$/, '').split('/').filter(Boolean).pop()
    if (seg && /^[A-Za-z0-9_-]{4,}$/.test(seg)) return seg
    return null
  }
  if (/^[A-Za-z0-9_-]{4,}$/.test(trimmed)) return trimmed.toUpperCase()
  return null
}

export function portEntries(
  devType?: WpDevType,
): { index: string; port: WpPort }[] {
  const map = devType?.chargeIndex
  if (!map || typeof map !== 'object') return []
  return Object.entries(map).map(([index, raw]) => {
    const port: WpPort =
      raw && typeof raw === 'object' ? (raw as WpPort) : { status: raw as string | number }
    return { index, port }
  })
}

export function portStatusLabel(status: WpPort['status']): {
  label: string
  tone: 'green' | 'amber' | 'red' | 'grey'
  available: boolean
} {
  const value = String(status ?? '').toLowerCase()
  if (['idle', 'free', 'normal', 'ok', '0', '1', '可用', '空闲'].includes(value)) {
    return { label: '空闲', tone: 'green', available: true }
  }
  if (['estop', 'fault', 'error', 'offline', '故障'].includes(value)) {
    return { label: '不可用', tone: 'red', available: false }
  }
  if (['working', 'busy', 'using', 'charging', '2', '使用中', '充电中'].includes(value)) {
    return { label: '使用中', tone: 'amber', available: false }
  }
  return {
    label: status === undefined || status === '' ? '空闲' : `状态 ${String(status)}`,
    tone: 'grey',
    available: status === undefined || status === '',
  }
}

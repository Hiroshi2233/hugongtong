import * as Crypto from 'expo-crypto'

export const QZHQ_BASE = 'https://qzhqapi.china-qzxy.cn/combination'
export const QZHQ_APP_ID = '10006'

export interface QzhqSession {
  telPhone: string
  loginCode: string
  projectId: number
  accountId?: number
  name?: string
  studentNo?: string
}

export class QzhqError extends Error {
  code?: number

  constructor(message: string, code?: number) {
    super(message)
    this.name = 'QzhqError'
    this.code = code
  }
}

export interface QzhqEnvelope<T = unknown> {
  errorCode: number
  message?: string
  data?: T
}

export interface QzhqDevice {
  snCode: string
  devMac: string
  DevName?: string
  DevDescript?: string
  Dsbtypeid: number
  devTypeStatus: number
  isOnline: number
  IsUse?: number
  DevID?: number
  DevTypeName?: string
  QUName?: string
  LDName?: string
  LCName?: string
  FJName?: string
  PrjName?: string
}

export interface QzhqBill {
  dealDate: string
  dealMark?: string
  xfMoney?: number
  upMoney?: number
  perMoney?: number
  areaName?: string
  opName?: string
  description?: string
  consumeType?: string
}

export interface QzhqDeviceStatus {
  state: 'idle' | 'busy' | 'mine' | 'offline'
  message?: string
  timeIds?: string
  perMoney?: number
  isOwner?: boolean
}

type ParamValue = string | number | undefined | null

async function md5(value: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, value)
}

async function request<T = unknown>(
  method: 'GET' | 'POST',
  path: string,
  params: Record<string, ParamValue>,
  session?: QzhqSession | null,
  anonymous = false,
): Promise<QzhqEnvelope<T>> {
  const body: Record<string, ParamValue> = {
    ...params,
    phoneSystem: 'WeChat',
    version: '5.0.0',
  }
  if (session && !anonymous) {
    if (!('projectId' in body)) body.projectId = session.projectId
    if (!('loginCode' in body)) body.loginCode = session.loginCode
  }
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined && value !== null) query.append(key, String(value))
  }

  let url = `${QZHQ_BASE}${path}`
  const init: RequestInit = {
    method,
    headers: {
      Accept: 'application/json',
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36 MicroMessenger/8.0',
    },
  }
  if (method === 'GET') {
    url += `${url.includes('?') ? '&' : '?'}${query.toString()}`
  } else {
    init.headers = {
      ...(init.headers as Record<string, string>),
      'Content-Type': 'application/x-www-form-urlencoded',
    }
    init.body = query.toString()
  }

  const res = await fetch(url, init)
  const text = await res.text()
  let json: QzhqEnvelope<T>
  try {
    json = JSON.parse(text) as QzhqEnvelope<T>
  } catch {
    throw new QzhqError('趣智服务返回异常，请稍后重试。')
  }
  if (!res.ok) throw new QzhqError(`趣智服务返回 ${res.status}`)
  if (json.errorCode === 8) {
    throw new QzhqError('趣智登录已过期，请重新登录。', 8)
  }
  return json
}

export async function sendQzhqCode(phone: string): Promise<void> {
  const secret = await md5(`${phone.slice(0, 3)}${phone.slice(7, 11)}klcx`)
  const res = await request(
    'GET',
    '/user/verifyCode',
    { telPhone: phone, secret, typeId: 3 },
    null,
    true,
  )
  if (res.errorCode !== 0) {
    throw new QzhqError(res.message || '验证码发送失败')
  }
}

export async function smsLoginQzhq(
  phone: string,
  code: string,
): Promise<QzhqSession> {
  const res = await request<QzhqSession>(
    'POST',
    '/sms/login',
    { phone, msg: code },
    null,
    true,
  )
  if (res.errorCode !== 0 || !res.data) {
    throw new QzhqError(res.message || '验证码错误或已过期')
  }
  return {
    telPhone: res.data.telPhone || phone,
    loginCode: res.data.loginCode,
    projectId: res.data.projectId || 47,
    accountId: res.data.accountId,
    name: res.data.name,
    studentNo: res.data.studentNo,
  }
}

export async function fetchQzhqUser(
  session: QzhqSession,
): Promise<Record<string, unknown>> {
  const res = await request<Record<string, unknown>>(
    'GET',
    '/user/info',
    { telPhone: session.telPhone },
    session,
  )
  return (res.data as Record<string, unknown>) || {}
}

export function formatQzhqMac(mac: string): string {
  const hex = mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
  const pairs = hex.match(/.{1,2}/g) || []
  return pairs.join(':')
}

export function parseQzhqQr(text: string): { mac: string; snCode: string } | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('KLCXKJ-Water')) {
    const parts = trimmed.split(',')
    const rawMac = (parts[2] || '').trim()
    if (!rawMac) return null
    const formatted = formatQzhqMac(rawMac)
    return { mac: formatted, snCode: formatted.replace(/:/g, '') }
  }
  // 兼容直接扫到 SN / MAC 的情况
  const digits = trimmed.replace(/[^0-9a-fA-F]/g, '')
  if (digits.length === 12 && /^[0-9a-fA-F:]+$/.test(trimmed.replace(/-/g, ':'))) {
    const formatted = formatQzhqMac(digits)
    return { mac: formatted, snCode: formatted.replace(/:/g, '') }
  }
  return null
}

export async function findQzhqDevice(
  mac: string,
  session: QzhqSession,
): Promise<QzhqDevice | null> {
  const res = await request<QzhqDevice[]>(
    'GET',
    '/device/info/list',
    { projectId: session.projectId, macList: formatQzhqMac(mac) },
    session,
  )
  if (res.errorCode !== 0) {
    throw new QzhqError(res.message || '设备查询失败')
  }
  return Array.isArray(res.data) && res.data.length ? res.data[0] : null
}

export async function fetchQzhqDeviceStatus(
  snCode: string,
  session: QzhqSession,
): Promise<QzhqDeviceStatus> {
  const res = await request<{
    isOwner?: boolean
    timeIds?: string
    perMoney?: number
  }>('POST', '/order/query/deviceStatus', {
    deviceSncode: snCode,
    telPhone: session.telPhone,
    appId: QZHQ_APP_ID,
  }, session)

  if (res.errorCode === 307) {
    const data = res.data || {}
    return {
      state: data.isOwner ? 'mine' : 'busy',
      message: res.message || '设备正在使用中',
      timeIds: data.timeIds,
      perMoney: data.perMoney,
      isOwner: data.isOwner,
    }
  }
  if (res.errorCode === 0 && (res.data === null || res.data === undefined)) {
    return { state: 'idle' }
  }
  if (res.errorCode === 311 || res.errorCode === 314) {
    return { state: 'offline', message: res.message || '设备暂不可用' }
  }
  return { state: 'idle', message: res.message }
}

export async function startQzhqWater(
  snCode: string,
  session: QzhqSession,
): Promise<void> {
  const res = await request<null>(
    'POST',
    '/order/downRate/snWater',
    { deviceSncode: snCode, telPhone: session.telPhone, appId: QZHQ_APP_ID },
    session,
  )
  if (res.errorCode !== 0) {
    throw new QzhqError(res.message || '开启失败，请稍后重试')
  }
}

export async function closeQzhqOrder(
  snCode: string,
  timeIds: string,
  session: QzhqSession,
): Promise<void> {
  const res = await request<null>(
    'POST',
    '/order/send/closeOrder',
    {
      deviceSncode: snCode,
      telPhone: session.telPhone,
      timeIds,
      appId: QZHQ_APP_ID,
    },
    session,
  )
  if (res.errorCode !== 0) {
    throw new QzhqError(res.message || '关闭失败，请稍后重试')
  }
}

export async function fetchQzhqCloseOrderRst(
  snCode: string,
  timeIds: string,
  session: QzhqSession,
): Promise<{ closed: boolean; code: number; message?: string }> {
  const res = await request<unknown>(
    'POST',
    '/order/query/closeOrder/rst',
    {
      deviceSncode: snCode,
      timeIds,
      appId: QZHQ_APP_ID,
    },
    session,
  )
  const code = res.errorCode
  const message = res.message
  return {
    closed: code === 0 || code === 40 || /已关闭|关闭成功|已结束/.test(message || ''),
    code,
    message,
  }
}

export interface QzhqConsumeResult {
  upMoney: number
  perMoney: number
  fishTime?: string
}

export async function fetchQzhqConsume(
  snCode: string,
  timeIds: string,
  session: QzhqSession,
): Promise<QzhqConsumeResult> {
  const res = await request<{
    upMoney?: number
    perMoney?: number
    fishTime?: string
  }>(
    'POST',
    '/order/query/consume/info',
    {
      telPhone: session.telPhone,
      timeIds,
      appId: QZHQ_APP_ID,
      deviceSncode: snCode,
    },
    session,
  )
  const data = res.data || {}
  return {
    upMoney: Number(data.upMoney ?? 0),
    perMoney: Number(data.perMoney ?? 0),
    fishTime: data.fishTime,
  }
}

export async function fetchQzhqWallet(
  session: QzhqSession,
): Promise<Record<string, unknown>> {
  const res = await request<Record<string, unknown>>(
    'GET',
    '/wallet/my',
    { telPhone: session.telPhone },
    session,
  )
  return (res.data as Record<string, unknown>) || {}
}

export async function fetchQzhqBills(
  session: QzhqSession,
  typeId = 0,
  curNum = 1,
): Promise<QzhqBill[]> {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const endDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate(),
  )} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  const res = await request<QzhqBill[]>(
    'GET',
    '/wallet/billList',
    {
      telPhone: session.telPhone,
      curNum,
      typeId,
      beginDate: '2025-09-01 00:00:00',
      endDate,
      isOpUser: 0,
    },
    session,
  )
  if (res.errorCode !== 0) return []
  return Array.isArray(res.data) ? res.data : []
}

export async function fetchAllQzhqBills(
  session: QzhqSession,
  typeId = 0,
  maxPages = 30,
): Promise<QzhqBill[]> {
  const all: QzhqBill[] = []
  const seen = new Set<string>()
  for (let page = 1; page <= maxPages; page += 1) {
    const list = await fetchQzhqBills(session, typeId, page)
    if (!list.length) break
    let added = 0
    for (const bill of list) {
      const key = [
        bill.dealDate,
        bill.opName,
        bill.areaName,
        bill.description,
        bill.xfMoney,
        bill.upMoney,
      ].join('|')
      if (seen.has(key)) continue
      seen.add(key)
      all.push(bill)
      added += 1
    }
    if (added === 0) break
  }
  return all
}

export async function fetchQzhqPerMoney(
  mainTypeId: number,
  session: QzhqSession,
): Promise<number> {
  try {
    const res = await request<string | number>(
      'GET',
      '/order/perMoney',
      { mainTypeId, projectId: session.projectId },
      session,
    )
    const parsed = Number(res.data)
    return Number.isFinite(parsed) ? parsed : mainTypeId === 4 ? 3 : 1
  } catch {
    return mainTypeId === 4 ? 3 : 1
  }
}

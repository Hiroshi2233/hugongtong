import * as Crypto from 'expo-crypto'
import { fromByteArray, toByteArray } from 'base64-js'
import type {
  Course,
  CourseSession,
  StudentProfile,
  WeekRule,
} from '../types'

export const DEFAULT_JWXT_URL =
  'http://jwgl.hbeu.edu.cn/jwglxt/xtgl/login_slogin.html'
export const EHALL_JWXT_URL =
  'http://219.138.200.19/jwglxt/xtgl/login_slogin.html'
export const EHALL_JW_SSO_URL = 'http://219.138.200.19/sso/jziotlogin'

const HBEU_BASE = 'http://jwgl.hbeu.edu.cn/jwglxt'

export interface ImportProgress {
  percent: number
}

export interface JwxtSyncResult {
  courses: Course[]
  student: StudentProfile
}

export interface HbeuImportResult extends JwxtSyncResult {
  semester: string
}

export class JwxtError extends Error {
  code: 'auth' | 'network' | 'parse'

  constructor(message: string, code: JwxtError['code']) {
    super(message)
    this.name = 'JwxtError'
    this.code = code
  }
}

export function semesterOptions(now = new Date()): string[] {
  const year = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1
  return [
    `${year}-${year + 1} 学年 第一学期`,
    `${year}-${year + 1} 学年 第二学期`,
    `${year - 1}-${year} 学年 第二学期`,
    `${year - 1}-${year} 学年 第一学期`,
  ]
}

export function autoTermParams(now = new Date()): { xnm: string; xqm: string } {
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  if (month === 1) return { xnm: String(year - 1), xqm: '3' }
  if (month >= 8) return { xnm: String(year), xqm: '3' }
  return { xnm: String(year - 1), xqm: '12' }
}

export function semesterLabel(xnm: string, xqm: string): string {
  const match = xnm.match(/\d{4}/)
  const auto = autoTermParams()
  const year = match ? Number(match[0]) : Number(auto.xnm)
  const second = xqm === '12' || xqm === '2' || /二/.test(xqm)
  return `${year}-${year + 1} 学年 第${second ? '二' : '一'}学期`
}

export function normalizeJwxtUrl(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const url = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url)) return null
  return url
}

export function hostOfUrl(url: string): string {
  return url.match(/^https?:\/\/([^/]+)/i)?.[1] ?? url
}

export function jwxtDisplayName(url: string): string {
  const host = hostOfUrl(url).toLowerCase()
  if (
    host === hostOfUrl(DEFAULT_JWXT_URL).toLowerCase() ||
    host === hostOfUrl(EHALL_JWXT_URL).toLowerCase()
  ) {
    return '湖北工程学院教务'
  }
  return '正方教务'
}

function textFromHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 湖工首页的 <p>学院 班级</p> 是页面异步加载的，
 * 课表接口的 xsxx 只带专业/班级，因此单独拉取用户信息。
 */
export function parseCollegeFromUserInfo(
  html: string,
  className?: string,
): string | undefined {
  const body =
    html.match(
      /<div[^>]*class="[^"]*media-body[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    )?.[1] ?? html
  const paragraph = body.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1]
  let text = textFromHtml(paragraph ?? '')
  if (!text) return undefined
  if (className) text = text.replace(className, '')
  text = text.replace(/\s*\d{6,}\s*$/, '').trim()
  return text || undefined
}

interface ZfTimetableItem {
  kcmc?: string
  xm?: string
  cdmc?: string
  kcb?: string
  xqj?: string | number
  jcs?: string
  zcd?: string
}

export interface ZfTimetableResponse {
  kbList?: ZfTimetableItem[]
  xsxx?: Record<string, unknown>
  msg?: string
}

export interface JwxtBridgeMessage {
  type: 'zk-kb'
  text?: string
  error?: string
  xnm?: string
  xqm?: string
}

export function parseWeekRules(zcd: string): WeekRule[] {
  const clean = zcd
    .replace(/\s+/g, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/周/g, '')
  const parity: WeekRule['parity'] = /单/.test(zcd)
    ? 'odd'
    : /双/.test(zcd)
      ? 'even'
      : undefined
  const rules: WeekRule[] = []

  for (const part of clean.split(/[,，、]/)) {
    if (!part) continue
    const range = part.match(/(\d+)\s*-\s*(\d+)/)
    if (range) {
      const from = Number(range[1])
      const to = Number(range[2])
      if (from > 0 && to >= from) rules.push({ from, to, parity })
      continue
    }
    const single = part.match(/\d+/)
    if (single) {
      const week = Number(single[0])
      if (week > 0) rules.push({ from: week, to: week, parity })
    }
  }

  return rules.length ? rules : [{ from: 1, to: 16 }]
}

function parsePeriods(jcs: string): { start: number; end: number }[] {
  const parts = jcs.split(/[,，、]/)
  const periods: { start: number; end: number }[] = []
  for (const part of parts) {
    const nums = (part.match(/\d+/g) ?? []).map(Number)
    if (!nums.length) continue
    const start = nums[0]
    const end = nums.length > 1 ? nums[nums.length - 1] : start
    if (start > 0 && end >= start) periods.push({ start, end })
  }
  return periods.length ? periods : [{ start: 1, end: 2 }]
}

function pickText(
  source: Record<string, unknown> | undefined,
  keys: string[],
): string | undefined {
  if (!source) return undefined
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return undefined
}

function parseStudent(
  xsxx: Record<string, unknown> | undefined,
): StudentProfile {
  return {
    studentId:
      pickText(xsxx, ['XH', 'xh', 'studentId', 'studentCode']) ?? '',
    name: pickText(xsxx, ['XM', 'xm', 'name']) ?? '同学',
    college: pickText(xsxx, [
      'YXMC',
      'yxmc',
      'YXM',
      'yxm',
      'YXDM',
      'yxdm',
      'GLYXMC',
      'gylxmc',
      'YXDWMC',
      'yxdwmc',
      'department',
      'departmentName',
      'college',
      'collegeName',
    ]),
    major: pickText(xsxx, [
      'ZYMC',
      'zymc',
      'ZYM',
      'zym',
      'major',
      'majorName',
    ]),
    className: pickText(xsxx, [
      'BJMC',
      'bjmc',
      'BJM',
      'bjm',
      'class',
      'className',
    ]),
    grade: pickText(xsxx, ['NJMC', 'njmc', 'NJDM', 'grade']),
  }
}

export function parseTimetableText(text: string): ZfTimetableResponse {
  const trimmed = text.trim()
  if (!trimmed) {
    throw new JwxtError(
      '未获取到课表数据，请确认已完成登录并停留在教务系统页面后重试。',
      'auth',
    )
  }
  if (trimmed.startsWith('<')) {
    throw new JwxtError('登录状态已失效，请先登录教务系统后再导入。', 'auth')
  }
  try {
    return JSON.parse(trimmed) as ZfTimetableResponse
  } catch {
    throw new JwxtError('课表返回格式无法解析。', 'parse')
  }
}

export function parseTimetable(payload: ZfTimetableResponse): JwxtSyncResult {
  const items = payload.kbList ?? []
  if (!items.length) {
    const msg = payload.msg?.trim()
    if (msg) throw new JwxtError(textFromHtml(msg), 'parse')
    throw new JwxtError(
      '本学期课表为空，请确认所选学期后重试。',
      'parse',
    )
  }

  const groups = new Map<string, Course>()

  for (const item of items) {
    const name = item.kcmc?.trim() || '未命名课程'
    const teacher = item.xm?.trim() || '教师待定'
    const location = item.cdmc?.trim() || item.kcb?.trim() || '地点待定'
    const day = Number(item.xqj)
    if (!Number.isFinite(day) || day < 1 || day > 7) continue

    const key = `${name}|${teacher}|${location}`
    let course = groups.get(key)
    if (!course) {
      course = {
        id: `zf-${groups.size + 1}`,
        name,
        teacher,
        location,
        colorIndex: groups.size % 8,
        sessions: [],
      }
      groups.set(key, course)
    }

    const weekRules = parseWeekRules(item.zcd ?? '')
    for (const { start, end } of parsePeriods(item.jcs ?? '')) {
      for (const weeks of weekRules) {
        const session: CourseSession = { day, start, end, weeks }
        const duplicate = course.sessions.some(
          (s) =>
            s.day === session.day &&
            s.start === session.start &&
            s.end === session.end &&
            s.weeks.from === session.weeks.from &&
            s.weeks.to === session.weeks.to &&
            s.weeks.parity === session.weeks.parity,
        )
        if (!duplicate) course.sessions.push(session)
      }
    }
  }

  const courses = [...groups.values()].filter((course) => course.sessions.length > 0)
  if (!courses.length) {
    throw new JwxtError('已登录，但没有解析到有效课程。', 'parse')
  }
  return { courses, student: parseStudent(payload.xsxx) }
}

async function request(
  url: string,
  init?: RequestInit,
  timeout = 20000,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch {
    throw new JwxtError('无法连接教务系统，请检查网络后重试。', 'network')
  } finally {
    clearTimeout(timer)
  }
}

function utf8Bytes(text: string): Uint8Array {
  const encoded = unescape(encodeURIComponent(text))
  const bytes = new Uint8Array(encoded.length)
  for (let i = 0; i < encoded.length; i++) bytes[i] = encoded.charCodeAt(i)
  return bytes
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return hex ? BigInt(`0x${hex}`) : 0n
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  let v = value
  for (let i = length - 1; i >= 0; i--) {
    bytes[i] = Number(v & 0xffn)
    v >>= 8n
  }
  return bytes
}

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n
  let b = base % modulus
  let e = exponent
  while (e > 0n) {
    if (e & 1n) result = (result * b) % modulus
    e >>= 1n
    b = (b * b) % modulus
  }
  return result
}

function encryptPassword(
  password: string,
  modulusB64: string,
  exponentB64: string,
): string {
  const modulus = bytesToBigInt(toByteArray(modulusB64))
  const exponent = bytesToBigInt(toByteArray(exponentB64))
  const keyBytes = Math.ceil(modulus.toString(2).length / 8)
  const message = utf8Bytes(password)
  if (message.length > keyBytes - 11) {
    throw new JwxtError('密码长度超出教务系统限制', 'auth')
  }

  const padding = new Uint8Array(keyBytes - message.length - 3)
  const random = Crypto.getRandomValues(new Uint8Array(padding.length))
  for (let i = 0; i < padding.length; i++) {
    let byte = random[i]
    while (byte === 0) byte = Crypto.getRandomValues(new Uint8Array(1))[0]
    padding[i] = byte
  }

  const block = new Uint8Array(keyBytes)
  block[1] = 2
  block.set(padding, 2)
  block.set(message, 2 + padding.length + 1)
  const cipher = modPow(bytesToBigInt(block), exponent, modulus)
  return fromByteArray(bigIntToBytes(cipher, keyBytes))
}

function pickHtmlValue(html: string, id: string): string {
  const direct = html.match(
    new RegExp(`<(?:input|select)[^>]*(?:id|name)="${id}"[^>]*value="([^"]*)"`, 'i'),
  )
  if (direct) return direct[1]
  const block = html.match(
    new RegExp(`(?:id|name)="${id}"[\\s\\S]{0,4000}?<\\/select>`, 'i'),
  )
  if (block) {
    const option = block[0].match(/<option[^>]*selected[^>]*>/i)
    if (option) {
      const value = option[0].match(/value="([^"]+)"/i)
      if (value) return value[1]
    }
  }
  return ''
}

async function loginHbeu(studentId: string, password: string): Promise<void> {
  const pageRes = await request(
    `${HBEU_BASE}/xtgl/login_slogin.html?time=${Date.now()}`,
  )
  const loginHtml = await pageRes.text()
  if (!pageRes.ok) {
    throw new JwxtError(`教务系统登录页返回 ${pageRes.status}`, 'network')
  }

  const csrf =
    loginHtml.match(/<input[^>]+id="csrftoken"[^>]*value="([^"]+)"/i)?.[1] ??
    loginHtml.match(/<input[^>]+name="csrftoken"[^>]*value="([^"]+)"/i)?.[1] ??
    ''
  const encryptFlag =
    loginHtml.match(/<input[^>]+id="mmsfjm"[^>]*value=\s*"?(\d)/i)?.[1] ?? '1'

  let payloadPassword = password
  if (encryptFlag === '1') {
    const keyRes = await request(
      `${HBEU_BASE}/xtgl/login_getPublicKey.html?time=${Date.now()}`,
    )
    if (!keyRes.ok) throw new JwxtError('无法获取教务系统登录公钥', 'network')
    const key = (await keyRes.json()) as { modulus?: string; exponent?: string }
    if (!key.modulus || !key.exponent) {
      throw new JwxtError('教务系统登录公钥格式异常', 'parse')
    }
    payloadPassword = encryptPassword(password, key.modulus, key.exponent)
  }

  const res = await request(`${HBEU_BASE}/xtgl/login_slogin.html?time=${Date.now()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      csrftoken: csrf,
      language: 'zh_CN',
      yhm: studentId,
      mm: payloadPassword,
    }).toString(),
  })
  const html = await res.text()

  if (res.url.includes('index_initMenu') || html.includes('index_initMenu')) return

  if (html.includes('name="yhm"') || html.includes('id="yhm"')) {
    const tip =
      html.match(/id="tips"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ??
      html.match(/id="tips"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ??
      ''
    const message = textFromHtml(tip)
    if (/验证码|yzm/i.test(message)) {
      throw new JwxtError(
        '教务系统要求输入验证码，请改用「自定义教务系统」网页登录。',
        'auth',
      )
    }
    throw new JwxtError(
      message ? `登录失败：${message}` : '登录失败，请检查学号和密码。',
      'auth',
    )
  }

  if (!res.ok) throw new JwxtError('教务系统登录状态异常', 'network')
}

async function fetchCurrentTerm(): Promise<{ xnm: string; xqm: string }> {
  const fallback = autoTermParams()
  try {
    const res = await request(
      `${HBEU_BASE}/kbcx/xskbcx_cxXskbcxIndex.html?gnmkdm=N2151`,
    )
    if (!res.ok) return fallback
    const html = await res.text()
    return {
      xnm: pickHtmlValue(html, 'xnm') || fallback.xnm,
      xqm: pickHtmlValue(html, 'xqm') || fallback.xqm,
    }
  } catch {
    return fallback
  }
}

async function fetchHbeuCollege(
  className?: string,
): Promise<string | undefined> {
  try {
    const res = await request(
      `${HBEU_BASE}/xtgl/index_cxYhxxIndex.html?xt=jw&localeKey=zh_CN&gnmkdm=index`,
    )
    if (!res.ok) return undefined
    return parseCollegeFromUserInfo(await res.text(), className)
  } catch {
    return undefined
  }
}

export async function importHbeuTimetable(
  studentId: string,
  password: string,
  onProgress?: (progress: ImportProgress) => void,
): Promise<HbeuImportResult> {
  onProgress?.({ percent: 10 })
  await loginHbeu(studentId, password)
  onProgress?.({ percent: 45 })

  const term = await fetchCurrentTerm()
  onProgress?.({ percent: 60 })

  const res = await request(
    `${HBEU_BASE}/kbcx/xskbcx_cxXsKb.html?gnmkdm=N2151`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: new URLSearchParams({ ...term, kzlx: 'ck' }).toString(),
    },
    30000,
  )

  if (!res.ok) {
    throw new JwxtError(
      res.status === 901 || res.status === 302
        ? '登录状态已失效，请重新登录。'
        : `教务课表接口返回 ${res.status}`,
      res.status === 901 || res.status === 302 ? 'auth' : 'network',
    )
  }

  const text = await res.text()
  if (text.trim().startsWith('<')) {
    throw new JwxtError('登录状态已失效，请重新登录。', 'auth')
  }

  let payload: ZfTimetableResponse
  try {
    payload = JSON.parse(text) as ZfTimetableResponse
  } catch {
    throw new JwxtError('课表返回格式无法解析。', 'parse')
  }

  onProgress?.({ percent: 85 })
  const result = parseTimetable(payload)
  const college =
    result.student.college ??
    (await fetchHbeuCollege(result.student.className))
  onProgress?.({ percent: 100 })
  return {
    ...result,
    student: {
      ...result.student,
      college: college ?? result.student.college,
    },
    semester: semesterLabel(term.xnm, term.xqm),
  }
}
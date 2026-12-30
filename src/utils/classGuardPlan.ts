import type { Course, CourseSession, ScheduleSettings } from '../types'
import { isActive } from './course'
import { buildPeriodTimes } from './schedule'
import { isoDate, weekDates, weekdayIndex } from './date'

/**
 * 「上课静音 / 课前提醒」的设置与计划。
 *
 * 原生端只认这里生成的 JSON 计划：它不碰课表结构，只按时间点（毫秒）判断
 * 现在是否在上课、是否该响提醒。每次课表、作息或设置变了就重新生成一遍。
 */

export interface GuardSettings {
  /** 上课时把手机切到振动，下课恢复进来之前的铃声模式 */
  silent: boolean
  /** 上课前发一条通知 */
  remind: boolean
  /** 提前几分钟 */
  leadMin: number
  /** true = 每个半天只提醒第一节课；false = 每节课都提醒 */
  firstOnly: boolean
  /** 今天暂停的日期（YYYY-MM-DD）；空串表示没暂停 */
  pausedDate: string
}

export const GUARD_LEADS = [5, 10, 15, 20, 30]

export const DEFAULT_GUARD_SETTINGS: GuardSettings = {
  silent: false,
  remind: false,
  leadMin: 10,
  firstOnly: false,
  pausedDate: '',
}

export type GuardHalf = 'am' | 'pm' | 'eve'

export interface GuardPlanEvent {
  /** 唯一键：日期|开始分钟|课程 id */
  k: string
  /** 开始（epoch ms） */
  s: number
  /** 结束（epoch ms） */
  e: number
  /** 课名 */
  t: string
  /** 地点 */
  r: string
  /** 节次，如 1-2节 */
  p: string
  /** 开始时间 HH:mm */
  hm: string
  /** 结束时间 HH:mm */
  em: string
  /** 上午 / 下午 / 晚上 */
  half: GuardHalf
  /** 这一场要不要提醒（firstOnly 时只有半天第一场为 true） */
  remind: boolean
}

export interface GuardPlan {
  enabled: boolean
  silent: boolean
  remind: boolean
  leadMin: number
  firstOnly: boolean
  pausedDate: string
  events: GuardPlanEvent[]
}

interface RawSession {
  startMin: number
  endMin: number
  startPeriod: number
  endPeriod: number
  course: Course
  session: CourseSession
}

interface Block {
  startMin: number
  endMin: number
  startPeriod: number
  endPeriod: number
  course: Course
}

const MERGE_GAP = 15

function toMin(hhmm: string): number {
  const parts = hhmm.split(':')
  return Number(parts[0] ?? 0) * 60 + Number(parts[1] ?? 0)
}

function fmt(minute: number): string {
  const h = Math.floor(minute / 60)
  const m = minute % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function atMinute(date: Date, minute: number): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Math.floor(minute / 60),
    minute % 60,
    0,
    0,
  ).getTime()
}

function halfOf(startMin: number): GuardHalf {
  if (startMin < 12 * 60) return 'am'
  if (startMin < 18 * 60) return 'pm'
  return 'eve'
}

export function emptyGuardPlan(settings: GuardSettings): GuardPlan {
  return {
    enabled: settings.silent || settings.remind,
    silent: settings.silent,
    remind: settings.remind,
    leadMin: settings.leadMin,
    firstOnly: settings.firstOnly,
    pausedDate: settings.pausedDate,
    events: [],
  }
}

/**
 * 把整学期所有「场」课展开成时间点列表。
 * 相邻间隔 ≤15 分钟的小节（同一堂课的课间）会合并成一场，大课间（≥30 分钟）分开。
 */
export function buildGuardPlan(
  courses: Course[],
  schedule: ScheduleSettings,
  semesterStart: string,
  settings: GuardSettings,
): GuardPlan {
  const plan = emptyGuardPlan(settings)
  if (!semesterStart || courses.length === 0) return plan

  const times = buildPeriodTimes(schedule)
  if (times.length === 0) return plan

  let maxWeek = 0
  for (const course of courses) {
    for (const session of course.sessions) {
      if (session.weeks && session.weeks.to > maxWeek) maxWeek = session.weeks.to
    }
  }
  maxWeek = Math.min(40, Math.max(1, maxWeek))

  const weekStart = schedule.weekStart || 1

  for (let week = 1; week <= maxWeek; week++) {
    const dates = weekDates(week, semesterStart, weekStart)
    for (const date of dates) {
      const dayNumber = weekdayIndex(date) + 1
      const raws: RawSession[] = []

      for (const course of courses) {
        for (const session of course.sessions) {
          if (session.day !== dayNumber) continue
          if (!isActive(session.weeks, week)) continue
          const first = times[Math.min(session.start, times.length) - 1]
          const last = times[Math.min(session.end, times.length) - 1]
          if (!first || !last) continue
          raws.push({
            startMin: toMin(first.start),
            endMin: toMin(last.end),
            startPeriod: session.start,
            endPeriod: session.end,
            course,
            session,
          })
        }
      }

      if (raws.length === 0) continue
      raws.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)

      const blocks: Block[] = []
      for (const raw of raws) {
        const last = blocks[blocks.length - 1]
        if (last && raw.startMin - last.endMin <= MERGE_GAP) {
          if (raw.endMin > last.endMin) {
            last.endMin = raw.endMin
            last.endPeriod = raw.endPeriod
          }
        } else {
          blocks.push({
            startMin: raw.startMin,
            endMin: raw.endMin,
            startPeriod: raw.startPeriod,
            endPeriod: raw.endPeriod,
            course: raw.course,
          })
        }
      }

      const seenHalf: Record<string, boolean> = {}
      const dayKey = isoDate(date)

      for (const block of blocks) {
        const half = halfOf(block.startMin)
        let remind = true
        if (settings.firstOnly) {
          if (seenHalf[half]) remind = false
          else seenHalf[half] = true
        }
        plan.events.push({
          k: `${dayKey}|${block.startMin}|${block.course.id}`,
          s: atMinute(date, block.startMin),
          e: atMinute(date, block.endMin),
          t: block.course.name,
          r: block.course.location || '',
          p:
            block.startPeriod === block.endPeriod
              ? `${block.startPeriod}节`
              : `${block.startPeriod}-${block.endPeriod}节`,
          hm: fmt(block.startMin),
          em: fmt(block.endMin),
          half,
          remind,
        })
      }
    }
  }

  plan.events.sort((a, b) => a.s - b.s)
  return plan
}

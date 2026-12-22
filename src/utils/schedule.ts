import type {
  Course,
  CourseSession,
  PeriodTime,
  ScheduleSettings,
} from '../types'
import { addDays, weekNumberFor, weekdayIndex } from './date'
import { isActive } from './course'

export const DEFAULT_SCHEDULE: ScheduleSettings = {
  lessonMinutes: 45,
  breakMinutes: 10,
  courseGapMinutes: 30,
  weekStart: 7,
  morningStart: '08:00',
  afternoonStart: '14:00',
  eveningStart: '19:00',
  morningPeriods: 4,
  afternoonPeriods: 4,
  eveningPeriods: 3,
}

export function totalPeriods(schedule: ScheduleSettings): number {
  return Math.max(
    1,
    Math.round(
      schedule.morningPeriods + schedule.afternoonPeriods + schedule.eveningPeriods,
    ),
  )
}

/**
 * 小节课按两节一门课分组；节数为奇数时，最后一门课安排三小节。
 */
export function courseGroupSizes(count: number): number[] {
  const total = Math.max(0, Math.round(count))
  if (total === 0) return []
  if (total === 1) return [1]

  const pairs = Math.floor(total / 2)
  if (total % 2 === 0) {
    return Array.from({ length: pairs }, () => 2)
  }
  return [...Array.from({ length: pairs - 1 }, () => 2), 3]
}

/**
 * 兼容旧版本：旧数据没有课程间隔字段，夜晚上课节数默认由 4 小节迁移为 3 小节。
 */
export function normalizeSchedule(
  raw?: Partial<ScheduleSettings> | null,
): ScheduleSettings {
  const merged = { ...DEFAULT_SCHEDULE, ...raw }
  if (
    raw &&
    raw.courseGapMinutes === undefined &&
    raw.morningPeriods === 4 &&
    raw.afternoonPeriods === 4 &&
    raw.eveningPeriods === 4
  ) {
    merged.eveningPeriods = DEFAULT_SCHEDULE.eveningPeriods
  }
  return merged
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function formatMinutes(total: number): string {
  const normalized = ((total % 1440) + 1440) % 1440
  const h = Math.floor(normalized / 60)
  const m = normalized % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * 按上午 / 下午 / 晚上三段生成作息时间，各段以配置的开始时间锚定。
 * 同一门课的小节之间使用课间时间，两门课之间使用课程间隔。
 */
export function buildPeriodTimes(schedule: ScheduleSettings): PeriodTime[] {
  const blocks = [
    { start: schedule.morningStart, count: schedule.morningPeriods },
    { start: schedule.afternoonStart, count: schedule.afternoonPeriods },
    { start: schedule.eveningStart, count: schedule.eveningPeriods },
  ]
  const times: PeriodTime[] = []

  for (const block of blocks) {
    const groups = courseGroupSizes(block.count)
    let cursor = toMinutes(block.start)

    groups.forEach((size, groupIndex) => {
      for (let i = 0; i < size; i++) {
        times.push({
          start: formatMinutes(cursor),
          end: formatMinutes(cursor + schedule.lessonMinutes),
        })
        cursor += schedule.lessonMinutes
        if (i < size - 1) cursor += schedule.breakMinutes
      }
      if (groupIndex < groups.length - 1) cursor += schedule.courseGapMinutes
    })
  }

  return times
}

export function periodHour(time: PeriodTime | undefined): number {
  return time ? Number(time.start.slice(0, 2)) : 8
}

export interface SessionSlot {
  course: Course
  session: CourseSession
  date: Date
  start: Date
  end: Date
}

function buildSlot(
  course: Course,
  session: CourseSession,
  date: Date,
  times: PeriodTime[],
): SessionSlot {
  const startTime = times[session.start - 1] ?? times[times.length - 1]
  const endTime = times[Math.min(session.end, times.length) - 1] ?? startTime
  const [sh, sm] = startTime.start.split(':').map(Number)
  const [eh, em] = endTime.end.split(':').map(Number)

  const start = new Date(date)
  start.setHours(sh, sm, 0, 0)
  const end = new Date(date)
  end.setHours(eh, em, 0, 0)
  if (end <= start) end.setDate(end.getDate() + 1)

  return { course, session, date, start, end }
}

/** 找到正在上的课和下一节课（最多向后找 21 天） */
export function findLiveAndNext(
  courses: Course[],
  semesterStart: string,
  times: PeriodTime[],
  now: Date,
  weekStart = 1,
): { live: SessionSlot | null; next: SessionSlot | null } {
  let live: SessionSlot | null = null
  let next: SessionSlot | null = null
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  for (let offset = 0; offset < 21; offset++) {
    const date = addDays(base, offset)
    const week = weekNumberFor(date, semesterStart, weekStart)
    if (week < 1) continue

    const day = weekdayIndex(date) + 1
    const slots = courses
      .flatMap((course) =>
        course.sessions
          .filter(
            (s) => s.day === day && s.start <= times.length && isActive(s.weeks, week),
          )
          .map((session) => buildSlot(course, session, date, times)),
      )
      .sort((a, b) => a.start.getTime() - b.start.getTime())

    for (const slot of slots) {
      if (!live && slot.start <= now && slot.end > now) live = slot
      if (!next && slot.start > now) next = slot
    }
  }

  return { live, next }
}

export function countdownLabel(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime()
  if (diff <= 0) return '即将开始'

  const totalMinutes = Math.floor(diff / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours >= 24) return `${Math.floor(hours / 24)} 天后`
  if (hours > 0) return `${hours} 小时 ${minutes} 分`

  const seconds = Math.floor((diff % 60000) / 1000)
  return `${minutes} 分 ${String(seconds).padStart(2, '0')} 秒`
}
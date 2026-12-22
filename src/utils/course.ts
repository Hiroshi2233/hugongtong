import type { CourseSession, PeriodTime, WeekRule } from '../types'

export function isActive(rule: WeekRule, week: number): boolean {
  if (week < rule.from || week > rule.to) return false
  const parity = rule.parity ?? 'all'
  if (parity === 'odd') return week % 2 === 1
  if (parity === 'even') return week % 2 === 0
  return true
}

export function weeksLabel(rule: WeekRule): string {
  const parity = rule.parity ?? 'all'
  const suffix = parity === 'odd' ? ' 单周' : parity === 'even' ? ' 双周' : ''
  return `第${rule.from}-${rule.to}周${suffix}`
}

export function sessionTime(session: CourseSession, times: PeriodTime[]): string {
  const start = times[Math.min(session.start, times.length) - 1]
  const end = times[Math.min(session.end, times.length) - 1]
  return `${start.start}-${end.end}`
}
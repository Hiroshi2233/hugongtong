export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** weekStart: 1 = 周一 ... 7 = 周日 */
export function startOfWeek(date: Date, weekStart = 1): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (d.getDay() - (weekStart % 7) + 7) % 7
  d.setDate(d.getDate() - offset)
  return d
}

export function addDays(date: Date, n: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

export function weekNumberFor(
  date: Date,
  semesterStartISO: string,
  weekStart = 1,
): number {
  const start = startOfWeek(parseISODate(semesterStartISO), weekStart)
  const diff = startOfWeek(date, weekStart).getTime() - start.getTime()
  return Math.floor(diff / (7 * 86400000)) + 1
}

export function weekDates(
  week: number,
  semesterStartISO: string,
  weekStart = 1,
): Date[] {
  const start = startOfWeek(parseISODate(semesterStartISO), weekStart)
  const first = addDays(start, (week - 1) * 7)
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}

/** 0 = 周一 ... 6 = 周日 */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

export function weekdayCN(date: Date): string {
  return WEEKDAYS[weekdayIndex(date)]
}

export function monthDayRange(dates: Date[]): string {
  const first = dates[0]
  const last = dates[dates.length - 1]
  return `${first.getMonth() + 1}月${first.getDate()}日 - ${last.getMonth() + 1}月${last.getDate()}日`
}
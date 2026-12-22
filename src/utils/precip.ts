import type { PrecipType } from '../types'
import type { ForecastData } from '../services/weather'
import { isSnowKind } from '../services/weather'
import { isoDate } from './date'

export interface PrecipBar {
  label: string
  amount: number
  active: boolean
}

export interface PrecipSummary {
  bars: PrecipBar[]
  windowLabel: string
  total: number
  label: string
  type: 'rain' | 'snow' | 'sleet'
  active: boolean
  hasData: boolean
}

const WET_THRESHOLD = 0.03

function wordFor(type: 'rain' | 'snow' | 'sleet'): string {
  if (type === 'snow') return '下雪'
  if (type === 'sleet') return '雨夹雪'
  return '下雨'
}

function typeOf(types: PrecipType[], fallback: 'rain' | 'snow' | 'sleet'): 'rain' | 'snow' | 'sleet' {
  if (types.includes('sleet') || types.includes('mixed') || types.includes('ice')) {
    return 'sleet'
  }
  if (types.includes('snow') && types.includes('rain')) return 'sleet'
  if (types.includes('snow')) return 'snow'
  if (types.includes('rain')) return 'rain'
  return fallback
}

function minutesUntil(time: number, now: number): number {
  return Math.max(0, Math.round((time - now) / 60000))
}

function minuteText(minutes: number): string {
  return minutes <= 2 ? '即将' : `${minutes}分钟后`
}

function clockText(time: number): string {
  const date = new Date(time)
  return `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`
}

function hourText(time: number): string {
  return `${String(new Date(time).getHours()).padStart(2, '0')}:00`
}

function fallbackType(weather: ForecastData): 'rain' | 'snow' | 'sleet' {
  if (weather.current.kind === 'sleet') return 'sleet'
  if (isSnowKind(weather.current.kind)) return 'snow'
  return 'rain'
}

function buildMinutely(
  weather: ForecastData,
  now: number,
): PrecipSummary | null {
  const slots = [...(weather.minutely ?? [])]
    .filter((slot) => Number.isFinite(slot.time))
    .sort((a, b) => a.time - b.time)
  if (slots.length < 3) return null

  let currentIndex = -1
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i].time <= now + 150000) currentIndex = i
  }
  if (currentIndex < 0) {
    currentIndex = slots.findIndex((slot) => slot.time >= now)
    if (currentIndex < 0) currentIndex = 0
  }

  const isWet = (index: number) =>
    (slots[index]?.amount ?? 0) >= WET_THRESHOLD
  const active = isWet(currentIndex)
  let startIndex = active ? currentIndex : -1
  if (startIndex < 0) {
    for (let i = currentIndex; i < slots.length; i += 1) {
      if (isWet(i)) {
        startIndex = i
        break
      }
    }
  }
  let stopIndex = -1
  if (startIndex >= 0) {
    for (let i = startIndex + 1; i < slots.length; i += 1) {
      if (!isWet(i)) {
        stopIndex = i
        break
      }
    }
  }

  const wetSlots = startIndex >= 0 ? slots.slice(startIndex, stopIndex < 0 ? undefined : stopIndex) : []
  const type = typeOf(
    wetSlots.map((slot) => slot.type),
    fallbackType(weather),
  )
  const word = wordFor(type)

  let label = '未来2小时无降水'
  if (active) {
    label =
      stopIndex >= 0
        ? `正在${word}，约${minutesUntil(slots[stopIndex].time, now)}分钟后停`
        : `正在${word}，未来2小时持续`
  } else if (startIndex >= 0) {
    const start = minuteText(minutesUntil(slots[startIndex].time, now))
    label =
      stopIndex >= 0
        ? `${start}开始${word}，约${minutesUntil(slots[stopIndex].time, now)}分钟后停`
        : `${start}开始${word}，未来2小时持续`
  }

  const bars: PrecipBar[] = Array.from({ length: 8 }, (_, bin) => {
    let amount = 0
    for (let i = currentIndex + bin * 3; i < currentIndex + (bin + 1) * 3; i += 1) {
      amount += Math.max(0, slots[i]?.amount ?? 0)
    }
    const slotTime = slots[currentIndex + bin * 3]?.time
    return {
      label:
        bin % 2 === 0
          ? clockText(slotTime ?? now + bin * 15 * 60000)
          : '',
      amount,
      active: bin === 0 && active,
    }
  })

  return {
    bars,
    windowLabel: '未来2小时',
    total: bars.reduce((sum, bar) => sum + bar.amount, 0),
    label,
    type,
    active,
    hasData: true,
  }
}

function buildHourly(
  weather: ForecastData,
  now: number,
): PrecipSummary {
  const hours: { amount: number; pop: number; type: PrecipType; active: boolean }[] = []
  for (let i = 0; i < 6; i += 1) {
    const date = new Date(now + i * 3600000)
    const hour = weather.days[isoDate(date)]?.hourly[date.getHours()]
    hours.push({
      amount: Math.max(0, hour?.precip ?? 0),
      pop: hour?.pop ?? 0,
      type: hour?.precipType ?? (i === 0 ? weather.current.precipType : undefined) ?? 'unknown',
      active: i === 0,
    })
  }

  const possible = (item: (typeof hours)[number]) =>
    item.amount >= 0.1 || item.pop >= 50
  const first = hours.findIndex(possible)
  let stop = -1
  if (first >= 0) {
    for (let i = first + 1; i < hours.length; i += 1) {
      if (!possible(hours[i])) {
        stop = i
        break
      }
    }
  }

  const wet = first >= 0 ? hours.slice(first, stop < 0 ? undefined : stop) : []
  const currentWet = possible(hours[0])
  const type = typeOf(
    (currentWet ? hours.slice(0, 1) : wet).map((item) => item.type),
    fallbackType(weather),
  )
  const word = wordFor(type)
  const noun = word === '下雨' ? '雨' : word === '下雪' ? '雪' : '雨夹雪'
  let label = '未来6小时无明显降水'
  if (currentWet) {
    label =
      stop >= 0
        ? `当前有${noun}，约${stop}小时后停`
        : `当前有${noun}，未来6小时持续`
  } else if (first > 0) {
    label =
      stop > 0
        ? `约${first}小时后${word}，约${stop}小时后停`
        : `约${first}小时后${word}`
  }

  const bars: PrecipBar[] = hours.map((item, index) => ({
    label: index % 2 === 0 ? hourText(now + index * 3600000) : '',
    amount: item.amount,
    active: index === 0 && currentWet,
  }))

  return {
    bars,
    windowLabel: '未来6小时',
    total: bars.reduce((sum, bar) => sum + bar.amount, 0),
    label,
    type,
    active: currentWet,
    hasData: hours.some((item) => item.amount > 0 || item.pop > 0),
  }
}

export function buildPrecipSummary(
  weather: ForecastData | null,
  now = Date.now(),
): PrecipSummary {
  if (!weather) {
    return {
      bars: Array.from({ length: 6 }, (_, i) => ({
        label: i === 0 ? clockText(now) : '',
        amount: 0,
        active: false,
      })),
      windowLabel: '未来时段',
      total: 0,
      label: '暂无降水数据',
      type: 'rain',
      active: false,
      hasData: false,
    }
  }
  const minutely = buildMinutely(weather, now)
  if (minutely) {
    const snowing =
      weather.current.precipType === 'snow' ||
      weather.current.precipType === 'sleet' ||
      weather.current.kind === 'sleet' ||
      isSnowKind(weather.current.kind)
    if (!snowing || minutely.total > 0 || minutely.active) return minutely
  }
  return buildHourly(weather, now)
}
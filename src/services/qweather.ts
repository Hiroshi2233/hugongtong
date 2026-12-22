import type {
  CurrentWeather,
  HourWeather,
  MinutelyPrecip,
  PrecipType,
  WeatherDay,
  WeatherKind,
  WeatherLocation,
} from '../types'
import type { ForecastData } from './weather'
import {
  apparentTemperature,
  popBaseline,
  precipTypeFor,
  WEATHER_TEXT,
  windLevel,
} from './weather'

import { QWEATHER_API_HOST } from '../config/weather'

const HOST = `https://${QWEATHER_API_HOST.trim()
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '')}`

interface V1Text {
  text: string
  code: string
}

interface V1Value {
  value: number
  unit?: string
}

interface V1Wind {
  direction?: { degree?: number; compass?: string }
  speed: V1Value
  scale?: number
}

interface V1Precipitation {
  amount?: V1Value
  intensity?: V1Value
  probability?: number
  type?: string
}

export interface QWeatherV1Current {
  validTime: string
  condition: V1Text
  temperature: V1Value
  feelsLike: V1Value
  humidity: number
  wind: V1Wind
  precipitation: V1Precipitation
  cloudCover?: number
}

export interface QWeatherV1Hour {
  forecastTime: string
  condition: V1Text
  temperature: V1Value
  feelsLike: V1Value
  humidity: number
  wind: V1Wind
  precipitation: V1Precipitation
}

export interface QWeatherV1Day {
  forecastStartTime: string
  temperatureMax: V1Value
  temperatureMin: V1Value
  daytime: {
    condition: V1Text
    humidity: number
    wind: V1Wind
    precipitation: V1Precipitation
  }
  nighttime?: {
    condition: V1Text
    humidity: number
    wind: V1Wind
    precipitation: V1Precipitation
  }
}

interface QWeatherNow {
  code: string
  updateTime?: string
  now?: {
    obsTime: string
    temp: string
    feelsLike: string
    icon: string
    text: string
    wind360: string
    windDir: string
    windScale: string
    windSpeed: string
    humidity: string
    precip: string
    pressure: string
    vis: string
    cloud: string
    dew: string
  }
}

interface QWeatherHourly {
  code: string
  hourly?: {
    fxTime: string
    temp: string
    icon: string
    text: string
    wind360: string
    windDir: string
    windScale: string
    windSpeed: string
    humidity: string
    pop: string
    precip: string
    pressure: string
    cloud: string
    dew: string
  }[]
}

interface QWeatherDaily {
  code: string
  daily?: {
    fxDate: string
    sunrise: string
    sunset: string
    tempMax: string
    tempMin: string
    iconDay: string
    textDay: string
    iconNight: string
    textNight: string
    wind360Day: string
    windDirDay: string
    windScaleDay: string
    windSpeedDay: string
    humidity: string
    precip: string
    pop: string
    pressure: string
    cloud: string
    uvIndex: string
    vis: string
  }[]
}

interface QWeatherMinutely {
  code: string
  summary?: string
  minutely?: { fxTime: string; precip: string; type: string }[]
}

function number(value: number | string | undefined, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function percent(value: number | undefined, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback
  const raw = value ?? fallback
  return clamp(raw <= 1 ? raw * 100 : raw)
}

function normalizePrecipType(type: string | undefined): PrecipType {
  if (type === 'rain' || type === 'snow' || type === 'sleet') return type
  if (type === 'mixed' || type === 'ice') return 'sleet'
  if (type === 'none') return 'none'
  return 'unknown'
}

function amountOf(value: number | undefined): number {
  return Math.max(0, number(value))
}

function toMinutely(
  minutely: QWeatherMinutely | null,
): { list: MinutelyPrecip[]; summary?: string } {
  const list = (minutely?.minutely ?? [])
    .map((item) => ({
      time: Date.parse(item.fxTime),
      amount: amountOf(number(item.precip)),
      type: normalizePrecipType(item.type),
    }))
    .filter((item) => Number.isFinite(item.time))
  return { list, summary: minutely?.summary }
}

export function kindFromQWeatherIcon(
  icon: string | undefined,
  text = '',
): WeatherKind {
  const code = Number.parseInt(icon ?? '', 10)
  const description = text.replace(/\s/g, '')

  if (code >= 100 && code <= 103) {
    return code === 100 ? 'sunny' : code === 101 ? 'partly' : 'cloudy'
  }
  if (code === 104) return 'overcast'
  if (code >= 150 && code <= 153) {
    return code === 150 ? 'sunny' : code === 151 ? 'partly' : 'cloudy'
  }
  if (code >= 300 && code <= 399) {
    if (code === 302 || code === 303 || code === 304) return 'thunderstorm'
    if ([308, 310, 311, 312, 317, 318].includes(code)) return 'rainstorm'
    if (code === 307 || code === 316) return 'heavyRain'
    if (code === 306 || code === 315) return 'moderateRain'
    if (description.includes('雷')) return 'thunderstorm'
    if (description.includes('暴雨')) return 'rainstorm'
    if (description.includes('大雨')) return 'heavyRain'
    if (description.includes('中雨')) return 'moderateRain'
    return 'lightRain'
  }
  if (code >= 400 && code <= 499) {
    if (code === 404 || code === 405 || code === 406) return 'sleet'
    if (code === 403 || code === 410) return 'heavySnow'
    if (code === 401 || code === 409) return 'moderateSnow'
    if (description.includes('雨夹雪') || description.includes('雨雪')) {
      return 'sleet'
    }
    if (description.includes('暴雪') || description.includes('大雪')) {
      return 'heavySnow'
    }
    if (description.includes('中雪')) return 'moderateSnow'
    return 'lightSnow'
  }
  if (code >= 500 && code <= 515) {
    if ([503, 504, 507, 508].includes(code)) return 'dust'
    if ([502, 511, 512, 513].includes(code)) return 'haze'
    if (description.includes('沙') || description.includes('尘')) return 'dust'
    if (description.includes('霾')) return 'haze'
    return 'fog'
  }
  if (description.includes('雷')) return 'thunderstorm'
  if (description.includes('雨夹雪') || description.includes('雨雪')) {
    return 'sleet'
  }
  if (description.includes('雪')) return 'lightSnow'
  if (description.includes('雨')) return 'lightRain'
  if (description.includes('霾')) return 'haze'
  if (description.includes('沙') || description.includes('尘')) return 'dust'
  if (description.includes('雾')) return 'fog'
  if (description.includes('阴')) return 'overcast'
  if (description.includes('多云')) return 'cloudy'
  return 'cloudy'
}

function splitIsoTime(value: string): { date: string; hour: number } {
  return {
    date: value.slice(0, 10),
    hour: Number(value.slice(11, 13)),
  }
}

function scaleLabel(scale: string | number | undefined): string {
  if (scale === undefined || scale === '') return ''
  const text = String(scale)
  return text.endsWith('级') ? text : `${text}级`
}

function v1WindLabel(wind: V1Wind): string {
  if (wind.scale !== undefined && Number.isFinite(wind.scale)) {
    return scaleLabel(wind.scale)
  }
  const speed = number(wind.speed?.value)
  return windLevel(speed * 3.6)
}

function v1Rain(minutely: QWeatherMinutely | null, precip: V1Precipitation): boolean {
  if (minutely?.minutely?.some((item) => number(item.precip) > 0)) return true
  return number(precip?.amount?.value) > 0 && (precip?.type ?? 'none') !== 'none'
}

async function readJson<T>(res: Response, label: string): Promise<T> {
  if (!res.ok) {
    let detail = ''
    try {
      const body = (await res.json()) as {
        error?: { title?: string; detail?: string }
        code?: string
      }
      detail =
        body.error?.detail || body.error?.title || (body.code ? `错误码 ${body.code}` : '')
    } catch {
      /* 忽略错误响应解析失败 */
    }
    throw new Error(`和风天气${label}返回 ${res.status}${detail ? `（${detail}）` : ''}`)
  }
  const data = (await res.json()) as T & {
    code?: string
    error?: { title?: string; detail?: string }
  }
  if (data.error) {
    throw new Error(
      `和风天气返回：${data.error.detail || data.error.title || '请求失败'}`,
    )
  }
  if (data.code && data.code !== '200') {
    throw new Error(`和风天气返回错误码 ${data.code}`)
  }
  return data
}

async function getJson<T>(
  path: string,
  key: string,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(`${HOST}${path}`, {
    signal,
    headers: {
      Accept: 'application/json',
      'X-QW-Api-Key': key,
    },
  })
  return readJson<T>(res, '')
}

function buildForecast(
  location: WeatherLocation,
  current: CurrentWeather,
  days: Record<string, WeatherDay>,
  extra?: {
    observedAt?: number
    minutely?: MinutelyPrecip[]
    minutelySummary?: string
  },
): ForecastData {
  return {
    current,
    days,
    observedAt: extra?.observedAt,
    minutely: extra?.minutely,
    minutelySummary: extra?.minutelySummary,
    updatedAt: Date.now(),
    source: '和风天气',
    locationKey: `${location.lat.toFixed(3)},${location.lon.toFixed(3)}`,
  }
}

/**
 * v1 实时/逐小时/每日 + v7 分钟级降水。
 * 所有时间统一请求 localTime=true，因此日期与小时直接取本地时间字符串。
 */
export function normalizeQWeatherV1(
  location: WeatherLocation,
  now: QWeatherV1Current,
  hourly: QWeatherV1Hour[],
  daily: QWeatherV1Day[],
  minutely: QWeatherMinutely | null,
): ForecastData {
  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}
  hourly.forEach((item) => {
    const { date, hour } = splitIsoTime(item.forecastTime)
    const kind = kindFromQWeatherIcon(item.condition?.code, item.condition?.text)
    if (!hourlyByDate[date]) hourlyByDate[date] = {}
    const temp = number(item.temperature?.value)
    const amount = amountOf(item.precipitation?.amount?.value)
    hourlyByDate[date][hour] = {
      temp: Math.round(temp),
      kind,
      pop: percent(item.precipitation?.probability, popBaseline(kind)),
      feels: Math.round(number(item.feelsLike?.value, temp)),
      wind: v1WindLabel(item.wind),
      precip: amount,
      precipType: normalizePrecipType(item.precipitation?.type),
    }
  })

  const days: Record<string, WeatherDay> = {}
  daily.forEach((item) => {
    const date = item.forecastStartTime?.slice(0, 10)
    if (!date) return
    const day = item.daytime ?? item.nighttime
    if (!day) return
    const kind = kindFromQWeatherIcon(day.condition?.code, day.condition?.text)
    const humidity = percent(day.humidity, 60)
    const amount = amountOf(day.precipitation?.amount?.value)
    days[date] = {
      iso: date,
      kind,
      text: WEATHER_TEXT[kind],
      high: Math.round(number(item.temperatureMax?.value)),
      low: Math.round(number(item.temperatureMin?.value)),
      humidity,
      wind: v1WindLabel(day.wind),
      pop: percent(day.precipitation?.probability, popBaseline(kind)),
      precip: amount,
      precipType: normalizePrecipType(day.precipitation?.type),
      hourly: hourlyByDate[date] ?? {},
    }
  })

  const { date: nowDate, hour: nowHour } = splitIsoTime(now.validTime)
  const nowKind = kindFromQWeatherIcon(
    now.condition?.code,
    now.condition?.text,
  )
  const hourlyNow = hourlyByDate[nowDate]?.[nowHour]
  const raining = v1Rain(minutely, now.precipitation)
  const amount = amountOf(now.precipitation?.amount?.value)
  const current: CurrentWeather = {
    temp: Math.round(number(now.temperature?.value)),
    kind: nowKind,
    pop: clamp(
      Math.max(
        hourlyNow?.pop ?? popBaseline(nowKind),
        raining ? 70 : 0,
      ),
    ),
    humidity: percent(now.humidity, 60),
    wind: v1WindLabel(now.wind),
    isDay: nowHour >= 6 && nowHour < 18,
    precip: amount,
    precipType: normalizePrecipType(now.precipitation?.type),
  }

  const minutelyData = toMinutely(minutely)
  return buildForecast(location, current, days, {
    observedAt: Date.parse(now.validTime),
    minutely: minutelyData.list,
    minutelySummary: minutelyData.summary,
  })
}

function normalizeQWeatherV7(
  location: WeatherLocation,
  now: QWeatherNow,
  hourlyData: QWeatherHourly,
  dailyData: QWeatherDaily,
  minutely: QWeatherMinutely | null,
): ForecastData {
  if (!now.now || !dailyData.daily?.length || !hourlyData.hourly?.length) {
    throw new Error('和风天气数据不完整')
  }

  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}
  hourlyData.hourly.forEach((item) => {
    const { date, hour } = splitIsoTime(item.fxTime)
    const kind = kindFromQWeatherIcon(item.icon, item.text)
    if (!hourlyByDate[date]) hourlyByDate[date] = {}
    const temp = number(item.temp)
    const humidity = Math.round(number(item.humidity, 60))
    const windKmh = number(item.windSpeed)
    const amount = amountOf(number(item.precip))
    hourlyByDate[date][hour] = {
      temp: Math.round(temp),
      kind,
      pop: clamp(number(item.pop, popBaseline(kind))),
      feels: apparentTemperature(temp, humidity, windKmh),
      wind: scaleLabel(item.windScale) || windLevel(windKmh),
      precip: amount,
      precipType: precipTypeFor(kind, amount),
    }
  })

  const days: Record<string, WeatherDay> = {}
  dailyData.daily.forEach((item) => {
    const kind = kindFromQWeatherIcon(item.iconDay, item.textDay)
    const amount = amountOf(number(item.precip))
    days[item.fxDate] = {
      iso: item.fxDate,
      kind,
      text: WEATHER_TEXT[kind],
      high: Math.round(number(item.tempMax)),
      low: Math.round(number(item.tempMin)),
      humidity: Math.round(number(item.humidity, 60)),
      wind: scaleLabel(item.windScaleDay) || windLevel(number(item.windSpeedDay)),
      pop: clamp(number(item.pop, popBaseline(kind))),
      precip: amount,
      precipType: precipTypeFor(kind, amount),
      hourly: hourlyByDate[item.fxDate] ?? {},
    }
  })

  const nowData = now.now
  const nowKind = kindFromQWeatherIcon(nowData.icon, nowData.text)
  const { date: nowDate, hour: nowHour } = splitIsoTime(nowData.obsTime)
  const hourlyNow = hourlyByDate[nowDate]?.[nowHour]
  const minutelyRain =
    minutely?.minutely?.some((item) => number(item.precip) > 0) ?? false
  const amount = amountOf(number(nowData.precip))
  const current: CurrentWeather = {
    temp: Math.round(number(nowData.temp)),
    kind: nowKind,
    pop: clamp(
      Math.max(
        hourlyNow?.pop ?? popBaseline(nowKind),
        minutelyRain || amount > 0 ? 70 : 0,
      ),
    ),
    humidity: Math.round(number(nowData.humidity, 60)),
    wind:
      scaleLabel(nowData.windScale) || windLevel(number(nowData.windSpeed)),
    isDay: nowHour >= 6 && nowHour < 18,
    precip: amount,
    precipType: precipTypeFor(nowKind, amount),
  }

  const minutelyData = toMinutely(minutely)
  return buildForecast(location, current, days, {
    observedAt: Date.parse(nowData.obsTime),
    minutely: minutelyData.list,
    minutelySummary: minutelyData.summary,
  })
}

/**
 * 和风天气（国内数据源，分钟级降水每 5 分钟更新）。
 * 优先使用 2026 推荐的 v1 接口，失败时回退到 v7 接口。
 */
export async function fetchQWeather(
  location: WeatherLocation,
  key: string,
  signal?: AbortSignal,
): Promise<ForecastData> {
  if (!QWEATHER_API_HOST.trim()) {
    throw new Error('和风天气未配置 API Host')
  }
  const lat = location.lat.toFixed(2)
  const lon = location.lon.toFixed(2)
  const v1 = `/weather/v1`
  const minutelyPath = `/v7/minutely/5m?location=${lon},${lat}`

  try {
    const [now, hourly, daily, minutely] = await Promise.all([
      getJson<QWeatherV1Current>(
        `${v1}/current/${lat}/${lon}?localTime=true`,
        key,
        signal,
      ),
      getJson<{ hours?: QWeatherV1Hour[] }>(
        `${v1}/hourly/${lat}/${lon}?hours=48&localTime=true`,
        key,
        signal,
      ),
      getJson<{ days?: QWeatherV1Day[] }>(
        `${v1}/daily/${lat}/${lon}?days=7&localTime=true`,
        key,
        signal,
      ),
      getJson<QWeatherMinutely>(minutelyPath, key, signal).catch(() => null),
    ])

    if (signal?.aborted) throw new Error('天气请求已取消')
    if (!hourly.hours?.length || !daily.days?.length) {
      throw new Error('和风天气数据不完整')
    }
    return normalizeQWeatherV1(
      location,
      now,
      hourly.hours,
      daily.days,
      minutely,
    )
  } catch (v1Error) {
    if (signal?.aborted) throw new Error('天气请求已取消')
    try {
      const point = `${lon},${lat}`
      const [now, hourly, daily, minutely] = await Promise.all([
        getJson<QWeatherNow>(
          `/v7/weather/now?location=${point}`,
          key,
          signal,
        ),
        getJson<QWeatherHourly>(
          `/v7/weather/24h?location=${point}`,
          key,
          signal,
        ),
        getJson<QWeatherDaily>(
          `/v7/weather/7d?location=${point}`,
          key,
          signal,
        ),
        getJson<QWeatherMinutely>(minutelyPath, key, signal).catch(() => null),
      ])
      if (signal?.aborted) throw new Error('天气请求已取消')
      return normalizeQWeatherV7(location, now, hourly, daily, minutely)
    } catch (v7Error) {
      if (signal?.aborted) throw new Error('天气请求已取消')
      const message =
        v7Error instanceof Error ? v7Error.message : '和风天气请求失败'
      const first =
        v1Error instanceof Error ? v1Error.message : '和风天气 v1 请求失败'
      throw new Error(v1Error === v7Error ? message : `${first}；${message}`)
    }
  }
}
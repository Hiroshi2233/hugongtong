import type {
  CurrentWeather,
  HourWeather,
  MinutelyPrecip,
  PrecipType,
  WeatherDay,
  WeatherKind,
  WeatherLocation,
} from '../types'

export const WEATHER_TEXT: Record<WeatherKind, string> = {
  sunny: '晴',
  partly: '多云',
  cloudy: '多云',
  overcast: '阴',
  lightRain: '小雨',
  moderateRain: '中雨',
  heavyRain: '大雨',
  rainstorm: '暴雨',
  thunderstorm: '雷阵雨',
  lightSnow: '小雪',
  moderateSnow: '中雪',
  heavySnow: '大雪',
  sleet: '雨夹雪',
  fog: '雾',
  haze: '霾',
  dust: '扬沙',
}

export const RAIN_KINDS: WeatherKind[] = [
  'lightRain',
  'moderateRain',
  'heavyRain',
  'rainstorm',
  'thunderstorm',
  'sleet',
]

export const SNOW_KINDS: WeatherKind[] = [
  'lightSnow',
  'moderateSnow',
  'heavySnow',
  'sleet',
]

export function isRainKind(kind: WeatherKind): boolean {
  return RAIN_KINDS.includes(kind)
}

export function isSnowKind(kind: WeatherKind): boolean {
  return SNOW_KINDS.includes(kind)
}

export function precipTypeFor(
  kind: WeatherKind,
  amount: number,
): PrecipType {
  if (amount <= 0) return 'none'
  if (kind === 'sleet') return 'sleet'
  if (isSnowKind(kind)) return 'snow'
  return 'rain'
}

export function precipLabel(kind: WeatherKind): string {
  if (kind === 'sleet') return '雨雪'
  if (kind === 'lightSnow' || kind === 'moderateSnow' || kind === 'heavySnow') {
    return '降雪'
  }
  if (isRainKind(kind)) return '降雨'
  return '降水'
}

export function kindFromWmo(code: number): WeatherKind {
  if (code === 0) return 'sunny'
  if (code === 1) return 'partly'
  if (code === 2) return 'cloudy'
  if (code === 3) return 'overcast'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'lightRain'
  if (code === 61 || code === 80) return 'lightRain'
  if (code === 63 || code === 81) return 'moderateRain'
  if (code === 65 || code === 82) return 'heavyRain'
  if (code === 66 || code === 67) return 'sleet'
  if (code === 71 || code === 77 || code === 85) return 'lightSnow'
  if (code === 73) return 'moderateSnow'
  if (code === 75 || code === 86) return 'heavySnow'
  if (code >= 95) return 'thunderstorm'
  if (code >= 30 && code <= 35) return 'dust'
  return 'cloudy'
}

export function windLevel(kmh: number): string {
  const limits = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117]
  const level = limits.findIndex((limit) => kmh <= limit)
  return `${level === -1 ? 12 : level + 1}级`
}

/**
 * 体感温度（澳大利亚气象局 Apparent Temperature 公式）：
 * 综合气温、湿度（水汽压）与风速，比单纯气温更接近人体感受。
 */
export function apparentTemperature(
  tempC: number,
  humidity: number,
  windKmh: number,
): number {
  const rh = Math.max(1, Math.min(100, humidity))
  const vapourPressure =
    (rh / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC))
  const windMs = Math.max(0, windKmh) / 3.6
  return Math.round(
    tempC + 0.33 * vapourPressure - 0.7 * windMs - 4,
  )
}

const POP_BASE: Record<WeatherKind, number> = {
  sunny: 4,
  partly: 14,
  cloudy: 24,
  overcast: 42,
  lightRain: 68,
  moderateRain: 78,
  heavyRain: 86,
  rainstorm: 92,
  thunderstorm: 88,
  lightSnow: 62,
  moderateSnow: 72,
  heavySnow: 84,
  sleet: 76,
  fog: 30,
  haze: 18,
  dust: 10,
}

export function popBaseline(kind: WeatherKind): number {
  return POP_BASE[kind]
}

function clampPop(value: number): number {
  return Math.max(0, Math.min(95, Math.round(value)))
}

interface OpenMeteoResponse {
  current?: {
    time: string
    temperature_2m: number
    relative_humidity_2m: number
    weather_code: number
    wind_speed_10m: number
    is_day: number
    precipitation?: number
  }
  hourly?: {
    time: string[]
    temperature_2m: number[]
    relative_humidity_2m: number[]
    weather_code: number[]
    precipitation_probability: number[]
    precipitation?: number[]
    wind_speed_10m: number[]
  }
  daily?: {
    time: string[]
    weather_code: number[]
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: number[]
    precipitation_sum?: number[]
    wind_speed_10m_max: number[]
  }
}

export interface ForecastData {
  current: CurrentWeather
  days: Record<string, WeatherDay>
  /** 数据源观测/发布时间（epoch 毫秒） */
  observedAt?: number
  /** 分钟级降水（未来 2 小时） */
  minutely?: MinutelyPrecip[]
  minutelySummary?: string
  updatedAt: number
  source: string
  locationKey: string
}

export function weatherLocationKey(location: WeatherLocation): string {
  return `${location.lat.toFixed(3)},${location.lon.toFixed(3)}`
}

export async function fetchWeather(
  location: WeatherLocation,
  signal?: AbortSignal,
): Promise<ForecastData> {
  const params = new URLSearchParams({
    latitude: location.lat.toFixed(4),
    longitude: location.lon.toFixed(4),
    current:
      'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day,precipitation',
    hourly:
      'temperature_2m,relative_humidity_2m,weather_code,precipitation_probability,precipitation,wind_speed_10m',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: '16',
  })
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal,
  })
  if (!res.ok) throw new Error(`天气服务返回 ${res.status}`)
  const raw = (await res.json()) as OpenMeteoResponse
  if (!raw.daily || !raw.hourly || !raw.current) {
    throw new Error('天气服务数据不完整')
  }

  const hourly = raw.hourly
  const dailyStats = new Map<
    string,
    { tempSum: number; humiditySum: number; count: number }
  >()
  const hourlyByDate: Record<string, Record<number, HourWeather>> = {}

  hourly.time.forEach((time, i) => {
    const [datePart, timePart] = time.split('T')
    const hour = Number(timePart?.slice(0, 2) ?? 0)
    const rawTemp = hourly.temperature_2m[i]
    const temp = Math.round(rawTemp)
    const kind = kindFromWmo(hourly.weather_code[i])
    const pop = clampPop(hourly.precipitation_probability?.[i] ?? POP_BASE[kind])
    const humidity = Math.round(hourly.relative_humidity_2m?.[i] ?? 60)
    const windKmh = hourly.wind_speed_10m?.[i] ?? 0
    const amount = Math.max(0, hourly.precipitation?.[i] ?? 0)
    if (!hourlyByDate[datePart]) hourlyByDate[datePart] = {}
    hourlyByDate[datePart][hour] = {
      temp,
      kind,
      pop,
      feels: apparentTemperature(rawTemp, humidity, windKmh),
      wind: windLevel(windKmh),
      precip: amount,
      precipType: precipTypeFor(kind, amount),
    }

    const stats = dailyStats.get(datePart) ?? {
      tempSum: 0,
      humiditySum: 0,
      count: 0,
    }
    stats.tempSum += hourly.temperature_2m[i]
    stats.humiditySum += hourly.relative_humidity_2m?.[i] ?? 60
    stats.count += 1
    dailyStats.set(datePart, stats)
  })

  const days: Record<string, WeatherDay> = {}
  raw.daily.time.forEach((iso, i) => {
    const kind = kindFromWmo(raw.daily!.weather_code[i])
    const hourlyMap = hourlyByDate[iso] ?? {}
    const stats = dailyStats.get(iso)
    const hourlyPop = Object.values(hourlyMap).map((h) => h.pop)
    const amount = Math.max(0, raw.daily!.precipitation_sum?.[i] ?? 0)
    days[iso] = {
      iso,
      kind,
      text: WEATHER_TEXT[kind],
      high: Math.round(raw.daily!.temperature_2m_max[i]),
      low: Math.round(raw.daily!.temperature_2m_min[i]),
      humidity: stats ? Math.round(stats.humiditySum / stats.count) : 60,
      wind: windLevel(raw.daily!.wind_speed_10m_max[i] ?? 0),
      pop: clampPop(
        hourlyPop.length
          ? Math.max(...hourlyPop)
          : raw.daily!.precipitation_probability_max[i] ?? POP_BASE[kind],
      ),
      precip: amount,
      precipType: precipTypeFor(kind, amount),
      hourly: hourlyMap,
    }
  })

  const currentHour = Number(raw.current.time.slice(11, 13))
  const currentMap = days[raw.current.time.slice(0, 10)]?.hourly[currentHour]
  const currentKind = kindFromWmo(raw.current.weather_code)
  const currentAmount = Math.max(0, raw.current.precipitation ?? 0)
  const current: CurrentWeather = {
    temp: Math.round(raw.current.temperature_2m),
    kind: currentKind,
    pop: currentMap?.pop ?? POP_BASE[currentKind],
    humidity: Math.round(raw.current.relative_humidity_2m),
    wind: windLevel(raw.current.wind_speed_10m),
    isDay: raw.current.is_day === 1,
    precip: currentAmount,
    precipType: precipTypeFor(currentKind, currentAmount),
  }

  return {
    current,
    days,
    observedAt: Date.parse(raw.current.time),
    updatedAt: Date.now(),
    source: 'Open-Meteo',
    locationKey: weatherLocationKey(location),
  }
}
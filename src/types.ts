export type WeatherKind =
  | 'sunny'
  | 'partly'
  | 'cloudy'
  | 'overcast'
  | 'lightRain'
  | 'moderateRain'
  | 'heavyRain'
  | 'rainstorm'
  | 'thunderstorm'
  | 'lightSnow'
  | 'moderateSnow'
  | 'heavySnow'
  | 'sleet'
  | 'fog'
  | 'haze'
  | 'dust'

export interface WeekRule {
  from: number
  to: number
  parity?: 'all' | 'odd' | 'even'
}

export interface CourseSession {
  /** 1 = 周一, 7 = 周日 */
  day: number
  /** 起始节次（1-12） */
  start: number
  /** 结束节次（1-12） */
  end: number
  weeks: WeekRule
}

export interface Course {
  id: string
  name: string
  teacher: string
  location: string
  colorIndex: number
  sessions: CourseSession[]
}

export type PrecipType =
  | 'rain'
  | 'snow'
  | 'sleet'
  | 'mixed'
  | 'ice'
  | 'none'
  | 'unknown'

export interface MinutelyPrecip {
  /** epoch 毫秒 */
  time: number
  /** 该时段降水量（毫米） */
  amount: number
  type: PrecipType
}

export interface HourWeather {
  temp: number
  kind: WeatherKind
  pop: number
  /** 体感温度（摄氏度） */
  feels?: number
  /** 风力，如 “3级” */
  wind?: string
  /** 该小时降水量（毫米） */
  precip?: number
  precipType?: PrecipType
}

export interface CurrentWeather {
  temp: number
  kind: WeatherKind
  pop: number
  humidity: number
  wind: string
  isDay: boolean
  /** 当前降水（毫米） */
  precip?: number
  precipType?: PrecipType
}

export interface WeatherLocation {
  id: string
  name: string
  city?: string
  province?: string
  lat: number
  lon: number
  source: 'default' | 'search' | 'geo'
}

export interface WeatherDay {
  iso: string
  kind: WeatherKind
  text: string
  high: number
  low: number
  humidity: number
  wind: string
  /** 降雨概率 0-100 */
  pop: number
  /** 当日总降水量（毫米） */
  precip?: number
  precipType?: PrecipType
  hourly: Record<number, HourWeather>
}

export interface ScheduleSettings {
  /** 每小节课时长 */
  lessonMinutes: number
  /** 同一门课两小节之间的课间时间 */
  breakMinutes: number
  /** 两门课之间的间隔 */
  courseGapMinutes: number
  /** 1 = 周一, 7 = 周日 */
  weekStart: number
  morningStart: string
  afternoonStart: string
  eveningStart: string
  morningPeriods: number
  afternoonPeriods: number
  eveningPeriods: number
}

export interface PeriodTime {
  start: string
  end: string
}

export interface SelectedSession {
  course: Course
  session: CourseSession
  date: Date
}

export interface StudentProfile {
  studentId: string
  name: string
  college?: string
  major?: string
  className?: string
  grade?: string
}

export interface StoredAppData {
  student: StudentProfile | null
  courses: Course[]
  schedule: ScheduleSettings
  semesterStart: string
  semester: string
  jwxtUrl: string
  lastSyncAt: number | null
  /** 启动时自动同步课表（默认开启） */
  autoSync: boolean
}
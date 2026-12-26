import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AppState } from 'react-native'
import type {
  Course,
  CurrentWeather,
  HourWeather,
  ScheduleSettings,
  StoredAppData,
  StudentProfile,
  WeatherDay,
} from '../types'
import { SCHOOL_LOCATION } from '../services/location'
import { cleanupStaleUpdateApks, maybeAutoCleanupAppCache } from '../services/cache'
import {
  DEFAULT_JWXT_URL,
  parseTimetable,
  parseTimetableText,
  semesterOptions,
  type JwxtSyncResult,
} from '../services/jwxt'
import {
  clearJwxtSecrets,
  loadJwxtSecrets,
  saveJwxtSecrets,
  type CustomLoginSecrets,
  type JwxtLoginSecrets,
} from '../services/credentials'
import { DEFAULT_SCHEDULE, normalizeSchedule } from '../utils/schedule'
import { isoDate, startOfWeek } from '../utils/date'
import {
  fetchWeather,
  weatherLocationKey,
  type ForecastData,
} from '../services/weather'
import { fetchQWeather } from '../services/qweather'
import { hasQWeatherKey, QWEATHER_API_KEY } from '../config/weather'
import {
  checkForUpdate,
  currentAppVersion,
  downloadUpdate,
  installUpdate,
  type UpdateCheckResult,
  type UpdateManifest,
} from '../services/update'
import { friendlyError } from '../utils/errors'

const DATA_KEY = 'zhike.local.v1'
const CREDENTIALS_KEY = 'zhike.credentials.v1'
const WEATHER_KEY = 'zhike.weather.v1'
/** 天气缓存有效期：1 小时内直接用缓存，避免频繁消耗和风天气额度。 */
const WEATHER_TTL_MS = 60 * 60 * 1000
const WEEK_START_MIGRATION_KEY = 'zhike.schedule.weekStart.v2'

function defaultSemesterStart(now = new Date()): string {
  const year = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1
  const month = now.getMonth() >= 7 ? 8 : 2
  return isoDate(startOfWeek(new Date(year, month, 1), 1))
}

function defaultData(): StoredAppData {
  return {
    student: null,
    courses: [],
    schedule: DEFAULT_SCHEDULE,
    semesterStart: defaultSemesterStart(),
    semester: semesterOptions()[0],
    jwxtUrl: DEFAULT_JWXT_URL,
    lastSyncAt: null,
    autoSync: true,
  }
}

function parseStoredData(raw: string | null): StoredAppData {
  if (!raw) return defaultData()
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAppData>
    return {
      ...defaultData(),
      ...parsed,
      autoSync: parsed.autoSync !== false,
      schedule: normalizeSchedule(parsed.schedule),
      jwxtUrl:
        typeof parsed.jwxtUrl === 'string' && parsed.jwxtUrl.trim()
          ? parsed.jwxtUrl
          : DEFAULT_JWXT_URL,
    }
  } catch {
    return defaultData()
  }
}

type WeatherStatus = 'loading' | 'ready' | 'error'

interface AppContextValue {
  hydrated: boolean
  student: StudentProfile | null
  courses: Course[]
  schedule: ScheduleSettings
  semester: string
  semesterStart: string
  jwxtUrl: string
  lastSyncAt: number | null
  autoSync: boolean
  savedCustom: CustomLoginSecrets | null
  ehallSyncing: boolean
  ehallSyncError: string | null
  ehallSyncTick: number
  setAutoSync: (enabled: boolean) => void
  importTimetable: (
    payloadText: string,
    meta: {
      url: string
      semester: string
      username?: string
      password?: string
    },
  ) => Promise<JwxtSyncResult>
  applyEhallTimetable: (
    payloadText: string,
    meta: {
      url: string
      semester: string
      college?: string
    },
  ) => JwxtSyncResult
  syncEhallTimetable: () => void
  failEhallSync: (message: string) => void
  logout: () => Promise<void>
  setSchedule: (patch: Partial<ScheduleSettings>) => void
  setSemesterStart: (iso: string) => void
  setSemester: (semester: string) => void
  weather: {
    status: WeatherStatus
    current: CurrentWeather | null
    forecast: ForecastData | null
    updatedAt: number | null
    observedAt: number | null
    source: string | null
    error: string | null
    getDay: (date: Date) => WeatherDay | null
    getHour: (date: Date, hour: number) => HourWeather | null
    refresh: () => void
  }
  update: {
    info: UpdateCheckResult | null
    checking: boolean
    error: string | null
    downloading: boolean
    progress: number
    check: () => Promise<UpdateCheckResult | null>
    downloadAndInstall: (manifest: UpdateManifest) => Promise<void>
  }
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<StoredAppData>(defaultData)
  const [hydrated, setHydrated] = useState(false)
  const [weatherData, setWeatherData] = useState<ForecastData | null>(null)
  const [weatherStatus, setWeatherStatus] = useState<WeatherStatus>('loading')
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [weatherTick, setWeatherTick] = useState(0)
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [updateProgress, setUpdateProgress] = useState(0)
  const [secrets, setSecrets] = useState<JwxtLoginSecrets | null>(null)
  const secretsRef = useRef<JwxtLoginSecrets | null>(null)
  const [ehallSyncing, setEhallSyncing] = useState(false)
  const [ehallSyncError, setEhallSyncError] = useState<string | null>(null)
  const [ehallSyncTick, setEhallSyncTick] = useState(0)

  const updateActive = useRef(false)

  useEffect(() => {
    try {
      cleanupStaleUpdateApks(currentAppVersion().code)
    } catch {
      /* 清理失败不影响应用启动 */
    }
    void maybeAutoCleanupAppCache({ aggressive: true })
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [rawData, weekStartMigrated, storedSecrets] = await Promise.all([
        AsyncStorage.getItem(DATA_KEY),
        AsyncStorage.getItem(WEEK_START_MIGRATION_KEY),
        loadJwxtSecrets(),
      ])
      if (cancelled) return
      let restored = parseStoredData(rawData)
      if (!weekStartMigrated && restored.schedule.weekStart === 1) {
        restored = {
          ...restored,
          schedule: { ...restored.schedule, weekStart: 7 },
        }
      }
      if (!weekStartMigrated) {
        void AsyncStorage.setItem(WEEK_START_MIGRATION_KEY, '1').catch(
          () => undefined,
        )
      }
      setData(restored)
      setHydrated(true)
      if (storedSecrets) {
        secretsRef.current = storedSecrets
        setSecrets(storedSecrets)
      }
      void SecureStore.deleteItemAsync(CREDENTIALS_KEY).catch(() => undefined)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    void AsyncStorage.setItem(DATA_KEY, JSON.stringify(data)).catch(() => undefined)
  }, [data, hydrated])

  const persistSecrets = useCallback(async (next: JwxtLoginSecrets) => {
    secretsRef.current = next
    setSecrets(next)
    await saveJwxtSecrets(next).catch(() => undefined)
  }, [])

  const applyResult = useCallback(
    (result: JwxtSyncResult, meta: { url: string; semester: string }) => {
      setData((prev) => {
        const sameStudent =
          prev.student?.studentId === result.student.studentId
        return {
          ...prev,
          student: sameStudent
            ? {
                ...result.student,
                name:
                  result.student.name === '同学' && prev.student
                    ? prev.student.name
                    : result.student.name,
                college: result.student.college ?? prev.student?.college,
                major: result.student.major ?? prev.student?.major,
                className:
                  result.student.className ?? prev.student?.className,
                grade: result.student.grade ?? prev.student?.grade,
              }
            : result.student,
          courses: result.courses,
          semester: meta.semester,
          jwxtUrl: meta.url,
          lastSyncAt: Date.now(),
        }
      })
    },
    [],
  )

  const importTimetable = useCallback(
    async (
      payloadText: string,
      meta: {
        url: string
        semester: string
        username?: string
        password?: string
      },
    ) => {
      const result = parseTimetable(parseTimetableText(payloadText))
      applyResult(result, meta)
      if (meta.username && meta.password) {
        await persistSecrets({
          active: 'custom',
          custom: {
            url: meta.url,
            username: meta.username,
            password: meta.password,
          },
        })
      }
      return result
    },
    [applyResult, persistSecrets],
  )

  const applyEhallTimetable = useCallback(
    (
      payloadText: string,
      meta: { url: string; semester: string; college?: string },
    ) => {
      const result = parseTimetable(parseTimetableText(payloadText))
      if (meta.college && !result.student.college) {
        result.student = { ...result.student, college: meta.college }
      }
      applyResult(result, { url: meta.url, semester: meta.semester })
      setEhallSyncing(false)
      setEhallSyncError(null)
      return result
    },
    [applyResult],
  )

  const syncEhallTimetable = useCallback(() => {
    setEhallSyncError(null)
    setEhallSyncing(true)
    setEhallSyncTick((tick) => tick + 1)
  }, [])

  const failEhallSync = useCallback((message: string) => {
    setEhallSyncing(false)
    setEhallSyncError(message)
  }, [])

  const logout = useCallback(async () => {
    setData(defaultData())
    setWeatherData(null)
    secretsRef.current = null
    setSecrets(null)
    setEhallSyncing(false)
    setEhallSyncError(null)
    setEhallSyncTick(0)
    await Promise.all([
      AsyncStorage.removeItem(DATA_KEY),
      clearJwxtSecrets(),
    ])
  }, [])

  const setSchedule = useCallback((patch: Partial<ScheduleSettings>) => {
    setData((prev) => ({ ...prev, schedule: { ...prev.schedule, ...patch } }))
  }, [])

  const setSemesterStart = useCallback((iso: string) => {
    setData((prev) => ({ ...prev, semesterStart: iso }))
  }, [])

  const setSemester = useCallback((semester: string) => {
    setData((prev) => ({ ...prev, semester }))
  }, [])

  const setAutoSync = useCallback((enabled: boolean) => {
    setData((prev) => ({ ...prev, autoSync: enabled }))
  }, [])


  const weatherForceRef = useRef(false)

  const refreshWeather = useCallback((force = false) => {
    weatherForceRef.current = force === true
    setWeatherTick((tick) => tick + 1)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    let cancelled = false
    const location = SCHOOL_LOCATION
    const key = weatherLocationKey(location)
    const loadingTimer = setTimeout(() => {
      if (cancelled) return
      setWeatherStatus('loading')
      setWeatherError(null)
      setWeatherData((prev) => (prev && prev.locationKey !== key ? null : prev))
    }, 0)

    ;(async () => {
      let cachedForecast: ForecastData | null = null
      try {
        const raw = await AsyncStorage.getItem(WEATHER_KEY)
        if (raw) {
          const cached = JSON.parse(raw) as ForecastData
          if (!cancelled && cached.locationKey === key) {
            cachedForecast = cached
            setWeatherData(cached)
            setWeatherStatus('ready')
          }
        }
      } catch {
        /* 忽略缓存解析失败 */
      }

      // 缓存还在有效期内且不是手动强制刷新：直接使用，不再请求接口。
      if (
        cachedForecast &&
        !weatherForceRef.current &&
        Date.now() - cachedForecast.updatedAt < WEATHER_TTL_MS
      ) {
        clearTimeout(loadingTimer)
        if (!cancelled) setWeatherStatus('ready')
        return
      }
      weatherForceRef.current = false

      try {
        let fresh: ForecastData
        if (hasQWeatherKey) {
          try {
            fresh = await fetchQWeather(location, QWEATHER_API_KEY)
          } catch (qweatherError) {
            const reason = friendlyError(
              qweatherError,
              '和风天气请求失败。',
            )
            const recent =
              cachedForecast?.source === '和风天气' &&
              Date.now() - cachedForecast.updatedAt < 30 * 60 * 1000
            if (recent && cachedForecast) {
              if (!cancelled) {
                setWeatherData(cachedForecast)
                setWeatherStatus('ready')
                setWeatherError(`${reason} 暂时显示最近一次和风天气数据。`)
              }
              return
            }
            fresh = await fetchWeather(location)
            fresh = { ...fresh, source: 'Open-Meteo（备用）' }
            if (!cancelled) {
              setWeatherError(`${reason} 已切换到备用天气源。`)
            }
          }
        } else {
          fresh = await fetchWeather(location)
        }
        if (cancelled) return
        setWeatherData(fresh)
        setWeatherStatus('ready')
        await AsyncStorage.setItem(WEATHER_KEY, JSON.stringify(fresh))
      } catch (err) {
        if (cancelled) return
        setWeatherStatus('error')
        setWeatherError(
          friendlyError(err, '天气更新失败，请下拉刷新重试。'),
        )
      }
    })()

    return () => {
      cancelled = true
      clearTimeout(loadingTimer)
    }
  }, [hydrated, weatherTick])

  const checkUpdate = useCallback(async () => {
    if (updateActive.current) return null
    updateActive.current = true
    setUpdateChecking(true)
    setUpdateError(null)
    try {
      const result = await checkForUpdate()
      setUpdateInfo(result)
      return result
    } catch (err) {
      setUpdateError(friendlyError(err, '检查更新失败，请稍后重试。'))
      return null
    } finally {
      updateActive.current = false
      setUpdateChecking(false)
    }
  }, [])

  const downloadAndInstall = useCallback(async (manifest: UpdateManifest) => {
    setDownloading(true)
    setUpdateProgress(0)
    setUpdateError(null)
    try {
      const uri = await downloadUpdate(manifest, setUpdateProgress)
      await installUpdate(uri)
    } catch (err) {
      setUpdateError(friendlyError(err, '更新安装失败，请稍后重试。'))
      throw err
    } finally {
      setDownloading(false)
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const timer = setTimeout(() => {
      void checkUpdate()
    }, 0)
    return () => clearTimeout(timer)
  }, [hydrated, checkUpdate])

  useEffect(() => {
    if (!hydrated) return
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      refreshWeather(false)
      void maybeAutoCleanupAppCache()
      void checkUpdate()
    })
    return () => subscription.remove()
  }, [hydrated, refreshWeather, checkUpdate])

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      student: data.student,
      courses: data.courses,
      schedule: data.schedule,
      semester: data.semester,
      semesterStart: data.semesterStart,
      jwxtUrl: data.jwxtUrl,
      lastSyncAt: data.lastSyncAt,
      autoSync: data.autoSync,
      savedCustom: secrets?.custom ?? null,
      ehallSyncing,
      ehallSyncError,
      ehallSyncTick,
      importTimetable,
      applyEhallTimetable,
      syncEhallTimetable,
      failEhallSync,
      logout,
      setSchedule,
      setSemesterStart,
      setSemester,
      setAutoSync,
      weather: {
        status: weatherStatus,
        current: weatherData?.current ?? null,
        forecast: weatherData,
        updatedAt: weatherData?.updatedAt ?? null,
        observedAt: weatherData?.observedAt ?? weatherData?.updatedAt ?? null,
        source: weatherData?.source ?? null,
        error: weatherError,
        getDay: (date) => weatherData?.days[isoDate(date)] ?? null,
        getHour: (date, hour) => {
          const hourly = weatherData?.days[isoDate(date)]?.hourly
          if (!hourly) return null
          const clamped = Math.min(23, Math.max(0, hour))
          if (hourly[clamped]) return hourly[clamped]
          // 逐小时预报从下一个整点开始，当前正在上的课回退到当天最近的一个可用时段
          const keys = Object.keys(hourly)
            .map(Number)
            .filter((key) => hourly[key])
          if (!keys.length) return null
          const nearest = keys.reduce((best, key) =>
            Math.abs(key - clamped) < Math.abs(best - clamped) ? key : best,
          )
          return hourly[nearest]
        },
        refresh: () => refreshWeather(true),
      },
      update: {
        info: updateInfo,
        checking: updateChecking,
        error: updateError,
        downloading,
        progress: updateProgress,
        check: checkUpdate,
        downloadAndInstall,
      },
    }),
    [
      hydrated,
      data,
      secrets,
      ehallSyncing,
      ehallSyncError,
      ehallSyncTick,
      importTimetable,
      applyEhallTimetable,
      syncEhallTimetable,
      failEhallSync,
      logout,
      setSchedule,
      setSemesterStart,
      setSemester,
      setAutoSync,
      weatherStatus,
      weatherData,
      weatherError,
      refreshWeather,
      updateInfo,
      updateChecking,
      updateError,
      downloading,
      updateProgress,
      checkUpdate,
      downloadAndInstall,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
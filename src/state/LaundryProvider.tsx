import AsyncStorage from '@react-native-async-storage/async-storage'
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
import { alipayResultMessage, payWithAlipay } from '../services/alipay'
import * as S from '../services/shehuitong'
import * as U from '../services/ujing'

export type LaundryProviderId = 'ujing' | 'shehuitong'

const PROVIDER_KEY = 'hgt.laundry.provider.v1'
const UJING_STATE_KEY = 'hgt.laundry.ujing.state.v1'
const SH_STATE_KEY = 'hgt.laundry.shehuitong.state.v1'
const DEVICES_KEY = 'hgt.laundry.devices.v1'
/** 保存的设备状态刷新最小间隔：U净扫码接口有频控，刷太勤会被限流。 */
const DEVICE_REFRESH_GAP_MS = 45 * 1000

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

/** 「门店 · N号机」：U净 program/info 里拿得到才有值 */
function ujingDeviceAutoName(program: U.UjingWasherProgram): string {
  return [program.storeName, program.deviceNo ? `${program.deviceNo}号机` : '']
    .filter(Boolean)
    .join(' · ')
}

function ujingFallbackName(program: U.UjingWasherProgram): string {
  const id = program.deviceId || ''
  const short = id.length > 8 ? `${id.slice(0, 6)}…` : id
  return `U净洗衣机 ${program.deviceNo || short}`
}

interface UjingPersistedState {
  program?: U.UjingWasherProgram | null
  order?: U.UjingWasherOrder | null
}

interface ShePersistedState {
  pos?: { site: S.ShehuitongSite; pos: S.ShehuitongPos } | null
  quote?: S.ShehuitongQuote | null
  optionIndex?: number
  washOpts?: S.ShehuitongWashRelation | null
  detIndex?: number
  disIndex?: number
  order?: S.ShehuitongOrder | null
}

export interface SavedLaundryDevice {
  id: string
  provider: LaundryProviderId
  name: string
  /** 名称还是自动生成的（设备名补全后可以自动改成「门店 · N号机」） */
  autoNamed?: boolean
  rawQr: string
  addedAt: number
  deviceId?: string
  deviceNo?: string
  location?: string
  siteId?: number
  posId?: number
  quoteNum?: number
  modeId?: number
}

export interface SavedLaundryDeviceStatus {
  statusText: string
  tone: 'green' | 'amber' | 'indigo' | 'grey'
  updatedAt: number
}

interface LaundryContextValue {
  hydrated: boolean
  provider: LaundryProviderId
  setProvider: (provider: LaundryProviderId) => Promise<void>

  ujingSession: U.UjingSession | null
  ujingProgram: U.UjingWasherProgram | null
  ujingOrder: U.UjingWasherOrder | null
  ujingBusy: string | null
  ujingError: string | null
  ujingSendCode: (mobile: string) => Promise<void>
  ujingLogin: (mobile: string, code: string) => Promise<void>
  ujingLogout: () => Promise<void>
  ujingScan: (rawQr: string) => Promise<boolean>
  ujingCreateOrder: (washModelId: number) => Promise<void>
  ujingRefreshOrder: () => Promise<void>
  ujingPayOrder: () => Promise<void>
  ujingStartOrder: () => Promise<void>
  ujingStopOrder: () => Promise<void>
  ujingCancelOrder: () => Promise<void>
  ujingClearOrder: () => void
  clearUjingError: () => void
  savedDevices: SavedLaundryDevice[]
  deviceStatuses: Record<string, SavedLaundryDeviceStatus>
  addUjingDevice: (rawQr: string, name?: string) => Promise<SavedLaundryDevice>
  addShehuitongDevice: (rawQr: string, name?: string) => Promise<SavedLaundryDevice>
  renameSavedDevice: (id: string, name: string) => Promise<void>
  removeSavedDevice: (id: string) => Promise<void>
  refreshSavedDevices: (force?: boolean) => Promise<void>

  shSession: S.ShehuitongSession | null
  shPos: { site: S.ShehuitongSite; pos: S.ShehuitongPos } | null
  shQuote: S.ShehuitongQuote | null
  shOptionIndex: number
  setShOptionIndex: (index: number) => void
  shWashOpts: S.ShehuitongWashRelation | null
  shDetIndex: number
  shDisIndex: number
  setShDetIndex: (index: number) => void
  setShDisIndex: (index: number) => void
  shWashStatus: S.ShehuitongOrderLineStatus | null
  shOrder: S.ShehuitongOrder | null
  shBusy: string | null
  shError: string | null
  /** 社慧通登录链路诊断文本（排查「未知登录」用，可复制） */
  shDiagnostics: string | null
  shSendCode: (phone: string) => Promise<void>
  shLogin: (phone: string, code: string) => Promise<void>
  shLogout: () => Promise<void>
  shRefreshBalance: () => Promise<void>
  shSearchSites: (query: string) => Promise<S.ShehuitongSite[]>
  shSelectSite: (siteId: number) => Promise<boolean>
  shScan: (rawQr: string) => Promise<boolean>
  shStartOrder: () => Promise<void>
  shRefreshOrder: () => Promise<void>
  shControlOrder: (act: S.ShehuitongOrderAct) => Promise<void>
  shStartWash: () => Promise<void>
  shStopWash: () => Promise<void>
  shClearOrder: () => void
  clearShError: () => void
}

const LaundryContext = createContext<LaundryContextValue | null>(null)

export function LaundryProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false)
  const [provider, setProviderState] = useState<LaundryProviderId>('ujing')

  const [ujingSession, setUjingSession] = useState<U.UjingSession | null>(null)
  const [ujingProgram, setUjingProgram] = useState<U.UjingWasherProgram | null>(null)
  const [ujingOrder, setUjingOrder] = useState<U.UjingWasherOrder | null>(null)
  const [ujingBusy, setUjingBusy] = useState<string | null>(null)
  const [ujingError, setUjingError] = useState<string | null>(null)

  const [shSession, setShSession] = useState<S.ShehuitongSession | null>(null)
  const [shPos, setShPos] = useState<{ site: S.ShehuitongSite; pos: S.ShehuitongPos } | null>(
    null,
  )
  const [shQuote, setShQuote] = useState<S.ShehuitongQuote | null>(null)
  const [shOptionIndex, setShOptionIndex] = useState(0)
  const [shWashOpts, setShWashOpts] = useState<S.ShehuitongWashRelation | null>(null)
  const [shDetIndex, setShDetIndex] = useState(-1)
  const [shDisIndex, setShDisIndex] = useState(-1)
  const [shWashStatus, setShWashStatus] = useState<S.ShehuitongOrderLineStatus | null>(null)
  const [shOrder, setShOrder] = useState<S.ShehuitongOrder | null>(null)
  const [shBusy, setShBusy] = useState<string | null>(null)
  const [shDiagnostics, setShDiagnostics] = useState<string | null>(null)
  const [shError, setShError] = useState<string | null>(null)
  const [savedDevices, setSavedDevices] = useState<SavedLaundryDevice[]>([])
  const lastDeviceRefreshRef = useRef(0)
  const [deviceStatuses, setDeviceStatuses] = useState<Record<string, SavedLaundryDeviceStatus>>({})

  const ujingSessionRef = useRef<U.UjingSession | null>(null)
  const ujingOrderRef = useRef<U.UjingWasherOrder | null>(null)
  const shSessionRef = useRef<S.ShehuitongSession | null>(null)
  const shOrderRef = useRef<S.ShehuitongOrder | null>(null)
  const savedDevicesRef = useRef<SavedLaundryDevice[]>([])
  const deviceStatusesRef = useRef<Record<string, SavedLaundryDeviceStatus>>({})
  const refreshingDevicesRef = useRef(false)

  useEffect(() => {
    ujingOrderRef.current = ujingOrder
  }, [ujingOrder])
  useEffect(() => {
    shOrderRef.current = shOrder
  }, [shOrder])

  // 初始化：读取服务商偏好、两边登录态与未完成订单
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [storedProvider, storedUjing, storedSh, storedUState, storedShState, storedDevices] =
        await Promise.all([
          AsyncStorage.getItem(PROVIDER_KEY),
          U.loadUjingSession(),
          S.loadShehuitongSession(),
          AsyncStorage.getItem(UJING_STATE_KEY),
          AsyncStorage.getItem(SH_STATE_KEY),
          AsyncStorage.getItem(DEVICES_KEY),
        ])
      if (cancelled) return
      if (storedDevices) {
        try {
          const parsed = JSON.parse(storedDevices) as SavedLaundryDevice[]
          if (Array.isArray(parsed)) {
            const clean = parsed.filter((item) => item && item.id && item.rawQr && item.provider)
            savedDevicesRef.current = clean
            setSavedDevices(clean)
          }
        } catch {
          /* 忽略损坏的设备列表 */
        }
      }
      if (storedProvider === 'shehuitong') setProviderState('shehuitong')
      if (storedUjing) {
        ujingSessionRef.current = storedUjing
        setUjingSession(storedUjing)
      }
      if (storedUState) {
        try {
          const parsed = JSON.parse(storedUState) as UjingPersistedState
          if (parsed.program) setUjingProgram(parsed.program)
          if (parsed.order) setUjingOrder(parsed.order)
        } catch {
          /* 忽略损坏的本地订单 */
        }
      }
      if (storedSh) {
        shSessionRef.current = storedSh
        setShSession(storedSh)
      }
      if (storedShState) {
        try {
          const parsed = JSON.parse(storedShState) as ShePersistedState
          if (parsed.pos) setShPos(parsed.pos)
          if (parsed.quote) setShQuote(parsed.quote)
          if (typeof parsed.optionIndex === 'number') setShOptionIndex(parsed.optionIndex)
          if (parsed.washOpts) setShWashOpts(parsed.washOpts)
          if (typeof parsed.detIndex === 'number') setShDetIndex(parsed.detIndex)
          if (typeof parsed.disIndex === 'number') setShDisIndex(parsed.disIndex)
          if (parsed.order) setShOrder(parsed.order)
        } catch {
          /* 忽略损坏的本地订单 */
        }
      }
      setHydrated(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const state: UjingPersistedState = { program: ujingProgram, order: ujingOrder }
    void AsyncStorage.setItem(UJING_STATE_KEY, JSON.stringify(state)).catch(() => undefined)
  }, [hydrated, ujingProgram, ujingOrder])

  useEffect(() => {
    if (!hydrated) return
    const state: ShePersistedState = {
      pos: shPos,
      quote: shQuote,
      optionIndex: shOptionIndex,
      washOpts: shWashOpts,
      detIndex: shDetIndex,
      disIndex: shDisIndex,
      order: shOrder,
    }
    void AsyncStorage.setItem(SH_STATE_KEY, JSON.stringify(state)).catch(() => undefined)
  }, [hydrated, shPos, shQuote, shOptionIndex, shWashOpts, shDetIndex, shDisIndex, shOrder])

  useEffect(() => {
    if (!hydrated) return
    void AsyncStorage.setItem(DEVICES_KEY, JSON.stringify(savedDevices)).catch(() => undefined)
  }, [hydrated, savedDevices])

  const setProvider = useCallback(async (next: LaundryProviderId) => {
    setProviderState(next)
    await AsyncStorage.setItem(PROVIDER_KEY, next).catch(() => undefined)
  }, [])

  // ===== U净 =====

  const clearUjingError = useCallback(() => setUjingError(null), [])

  const clearUjingState = useCallback(async (message: string | null = null) => {
    ujingSessionRef.current = null
    ujingOrderRef.current = null
    setUjingSession(null)
    setUjingProgram(null)
    setUjingOrder(null)
    setUjingError(message)
    await Promise.all([
      U.clearUjingSession(),
      AsyncStorage.removeItem(UJING_STATE_KEY).catch(() => undefined),
    ])
  }, [])

  const handleUjingFailure = useCallback(
    async (err: unknown, fallback: string) => {
      if (err instanceof U.UjingError && err.authInvalid) {
        await clearUjingState(err.message || 'U净登录已过期，请重新登录。')
        return err.message || 'U净登录已过期，请重新登录。'
      }
      return errorMessage(err, fallback)
    },
    [clearUjingState],
  )

  const ujingSendCode = useCallback(async (mobile: string) => {
    await U.requestUjingSmsCode(mobile)
  }, [])

  const ujingLogin = useCallback(async (mobile: string, code: string) => {
    const session = await U.loginUjing(mobile, code)
    ujingSessionRef.current = session
    ujingOrderRef.current = null
    setUjingSession(session)
    setUjingProgram(null)
    setUjingOrder(null)
    setUjingError(null)
    await U.saveUjingSession(session)
  }, [])

  const ujingLogout = useCallback(async () => {
    await clearUjingState(null)
  }, [clearUjingState])

  const ujingScan = useCallback(
    async (rawQr: string): Promise<boolean> => {
      const session = ujingSessionRef.current
      if (!session) {
        setUjingError('请先登录 U净账号。')
        return false
      }
      setUjingBusy('scan')
      setUjingError(null)
      try {
        const program = await U.scanUjingWasher(session, rawQr)
        setUjingProgram(program)
        await U.saveUjingSession(session)
        return true
      } catch (err) {
        setUjingError(await handleUjingFailure(err, '洗衣机二维码识别失败，请重试。'))
        return false
      } finally {
        setUjingBusy(null)
      }
    },
    [handleUjingFailure],
  )

  const ujingRefreshOrder = useCallback(async () => {
    const session = ujingSessionRef.current
    const order = ujingOrderRef.current
    if (!session || !order) return
    setUjingBusy((prev) => prev ?? 'refresh')
    try {
      const detail = await U.fetchUjingWasherOrder(session, order.orderId)
      ujingOrderRef.current = detail
      setUjingOrder(detail)
      setUjingError(null)
      await U.saveUjingSession(session)
    } catch (err) {
      setUjingError(await handleUjingFailure(err, '刷新订单失败，请稍后重试。'))
    } finally {
      setUjingBusy((prev) => (prev === 'refresh' ? null : prev))
    }
  }, [handleUjingFailure])

  const ujingCreateOrder = useCallback(
    async (washModelId: number) => {
      const session = ujingSessionRef.current
      if (!session) {
        setUjingError('请先登录 U净账号。')
        return
      }
      if (!ujingProgram) {
        setUjingError('请先扫描洗衣机并选择档位。')
        return
      }
      if (ujingOrderRef.current) {
        setUjingError('还有一笔洗衣订单未结束，请先完成或取消当前订单。')
        return
      }
      setUjingBusy('create')
      setUjingError(null)
      try {
        const created = await U.createUjingWasherOrder(session, ujingProgram, washModelId)
        ujingOrderRef.current = created
        setUjingOrder(created)
        await U.saveUjingSession(session)
        try {
          const detail = await U.fetchUjingWasherOrder(session, created.orderId)
          ujingOrderRef.current = detail
          setUjingOrder(detail)
        } catch {
          /* 保留已创建订单，等待刷新 */
        }
      } catch (err) {
        setUjingError(await handleUjingFailure(err, '创建订单失败，请稍后重试。'))
      } finally {
        setUjingBusy(null)
      }
    },
    [handleUjingFailure, ujingProgram],
  )

  const ujingPayOrder = useCallback(async () => {
    const session = ujingSessionRef.current
    const order = ujingOrderRef.current
    if (!session || !order) return
    setUjingBusy('pay')
    setUjingError(null)
    try {
      const orderInfo = await U.getUjingPaymentOrderInfo(session, order.orderId)
      const result = await payWithAlipay(orderInfo)
      if (result.resultStatus === '6001') {
        setUjingError('已取消支付')
        return
      }
      if (!['9000', '8000', '6004'].includes(result.resultStatus)) {
        setUjingError(alipayResultMessage(result))
        return
      }
      let latest = order
      for (let i = 0; i < 8; i += 1) {
        await sleep(1500)
        latest = await U.fetchUjingWasherOrder(session, order.orderId)
        ujingOrderRef.current = latest
        setUjingOrder(latest)
        if (['20', '21', '40', '50'].includes(latest.status)) break
      }
      if (latest.status === '20') {
        await sleep(1500)
        const started = await U.startUjingWasherOrder(session, order.orderId)
        ujingOrderRef.current = started
        setUjingOrder(started)
      } else if (!['21', '40', '50'].includes(latest.status)) {
        setUjingError('支付结果确认中，请稍后刷新订单；如已扣款会自动核对状态。')
      }
      await U.saveUjingSession(session)
    } catch (err) {
      setUjingError(await handleUjingFailure(err, '支付宝支付失败，请稍后重试。'))
    } finally {
      setUjingBusy(null)
    }
  }, [handleUjingFailure])

  const ujingStartOrder = useCallback(async () => {
    const session = ujingSessionRef.current
    const order = ujingOrderRef.current
    if (!session || !order) return
    setUjingBusy('start')
    setUjingError(null)
    try {
      const started = await U.startUjingWasherOrder(session, order.orderId)
      ujingOrderRef.current = started
      setUjingOrder(started)
      await U.saveUjingSession(session)
    } catch (err) {
      setUjingError(await handleUjingFailure(err, '启动洗衣机失败，请稍后重试。'))
    } finally {
      setUjingBusy(null)
    }
  }, [handleUjingFailure])

  const ujingStopOrder = useCallback(async () => {
    const session = ujingSessionRef.current
    const order = ujingOrderRef.current
    if (!session || !order) return
    setUjingBusy('stop')
    setUjingError(null)
    try {
      const stopped = await U.stopUjingWasherOrder(session, order.orderId)
      ujingOrderRef.current = stopped
      setUjingOrder(stopped)
      await U.saveUjingSession(session)
    } catch (err) {
      setUjingError(await handleUjingFailure(err, '提前停止失败，请稍后刷新订单。'))
    } finally {
      setUjingBusy(null)
    }
  }, [handleUjingFailure])

  const ujingCancelOrder = useCallback(async () => {
    const session = ujingSessionRef.current
    const order = ujingOrderRef.current
    if (!session || !order) return
    setUjingBusy('cancel')
    setUjingError(null)
    try {
      await U.cancelUjingWasherOrder(session, order.orderId)
      const next: U.UjingWasherOrder = {
        ...order,
        status: 'cancelled',
        statusText: '已取消',
      }
      ujingOrderRef.current = next
      setUjingOrder(next)
      await U.saveUjingSession(session)
    } catch (err) {
      setUjingError(await handleUjingFailure(err, '取消订单失败，请稍后重试。'))
    } finally {
      setUjingBusy(null)
    }
  }, [handleUjingFailure])

  const ujingClearOrder = useCallback(() => {
    ujingOrderRef.current = null
    setUjingOrder(null)
    setUjingError(null)
  }, [])

  const activeUjingOrderId =
    ujingOrder && U.ujingIsActiveStatus(ujingOrder.status) ? ujingOrder.orderId : null

  useEffect(() => {
    if (!hydrated || !ujingSession || !activeUjingOrderId) return undefined
    const timer = setInterval(() => {
      const session = ujingSessionRef.current
      if (!session) return
      void U.fetchUjingWasherOrder(session, activeUjingOrderId)
        .then((detail) => {
          if (ujingOrderRef.current?.orderId === detail.orderId) {
            ujingOrderRef.current = detail
            setUjingOrder(detail)
          }
        })
        .catch((err) => {
          if (err instanceof U.UjingError && err.authInvalid) {
            void clearUjingState(err.message || 'U净登录已过期，请重新登录。')
          }
        })
    }, 8000)
    return () => clearInterval(timer)
  }, [activeUjingOrderId, clearUjingState, hydrated, ujingSession])

  // ===== 社慧通生活服务（88wise）=====

  const clearShError = useCallback(() => setShError(null), [])

  const clearShState = useCallback(async (message: string | null = null) => {
    shSessionRef.current = null
    shOrderRef.current = null
    setShSession(null)
    setShPos(null)
    setShQuote(null)
    setShOptionIndex(0)
    setShWashOpts(null)
    setShDetIndex(-1)
    setShDisIndex(-1)
    setShWashStatus(null)
    setShOrder(null)
    setShError(message)
    await Promise.all([
      S.clearShehuitongSession(),
      AsyncStorage.removeItem(SH_STATE_KEY).catch(() => undefined),
    ])
  }, [])

  const commitShSession = useCallback(async (session: S.ShehuitongSession) => {
    const clone: S.ShehuitongSession = {
      ...session,
      cookies: { ...session.cookies },
      user: session.user ? { ...session.user } : undefined,
      site: session.site ? { ...session.site } : null,
      purse: session.purse ? { ...session.purse } : null,
    }
    shSessionRef.current = clone
    setShSession(clone)
    await S.saveShehuitongSession(clone)
  }, [])

  const handleShFailure = useCallback(
    async (err: unknown, fallback: string) => {
      if (err instanceof S.ShehuitongError && err.authInvalid) {
        await clearShState(err.message || '社慧通登录已过期，请重新登录。')
        return err.message || '社慧通登录已过期，请重新登录。'
      }
      return errorMessage(err, fallback)
    },
    [clearShState],
  )

  const shSendCode = useCallback(async (phone: string) => {
    try {
      await S.sendShehuitongSmsCode(phone)
    } catch (err) {
      setShDiagnostics(S.getShehuitongDiagnosticsText() || null)
      throw err
    }
  }, [])

  const shLogin = useCallback(
    async (phone: string, code: string) => {
      let session: S.ShehuitongSession
      try {
        session = await S.loginShehuitong(phone, code)
      } catch (err) {
        setShDiagnostics(S.getShehuitongDiagnosticsText() || null)
        throw err
      }
      setShDiagnostics(S.getShehuitongDiagnosticsText() || null)
      shOrderRef.current = null
      setShOrder(null)
      setShPos(null)
      setShQuote(null)
      setShOptionIndex(0)
      setShWashOpts(null)
      setShDetIndex(-1)
      setShDisIndex(-1)
      setShWashStatus(null)
      // 登录本身已成功；只是补全网点/钱包的后续请求失败时给一句可重试的说明，而不是「登录失败」
      setShError(
        session.bindingError
          ? `已登录，但读取钱包信息失败：${session.bindingError}${
              session.bindingStep ? `（${session.bindingStep}）` : ''
            }。可点击刷新重试。`
          : null,
      )
      await commitShSession(session)
    },
    [commitShSession],
  )

  const shLogout = useCallback(async () => {
    await clearShState(null)
  }, [clearShState])

  const shRefreshBalance = useCallback(async () => {
    const session = shSessionRef.current
    if (!session) return
    setShBusy('balance')
    setShError(null)
    try {
      await S.resolveShehuitongSitePurse(session)
      await commitShSession(session)
    } catch (err) {
      setShError(await handleShFailure(err, '刷新钱包余额失败，请稍后重试。'))
      setShDiagnostics(S.getShehuitongDiagnosticsText() || null)
    } finally {
      setShBusy(null)
    }
  }, [commitShSession, handleShFailure])

  const shSearchSites = useCallback(
    async (query: string): Promise<S.ShehuitongSite[]> => {
      const session = shSessionRef.current
      if (!session) return []
      const sites = await S.searchShehuitongSites(session, query)
      await commitShSession(session).catch(() => undefined)
      return sites
    },
    [commitShSession],
  )

  const shSelectSite = useCallback(
    async (siteId: number): Promise<boolean> => {
      const session = shSessionRef.current
      if (!session) {
        setShError('请先登录社慧通账号。')
        return false
      }
      setShBusy('site')
      setShError(null)
      try {
        const purseNum =
          session.user?.originSiteId === siteId ? session.user.originPurseNum : 0
        await S.selectShehuitongSitePurse(session, siteId, purseNum)
        await S.resolveShehuitongSitePurse(session)
        await commitShSession(session)
        if (!session.purse) {
          setShError('该网点暂未开通或绑定钱包，请在社慧通官方小程序开通后再试。')
          return false
        }
        return true
      } catch (err) {
        setShError(await handleShFailure(err, '选择网点失败，请稍后重试。'))
        return false
      } finally {
        setShBusy(null)
      }
    },
    [commitShSession, handleShFailure],
  )

  const shScan = useCallback(
    async (rawQr: string): Promise<boolean> => {
      const session = shSessionRef.current
      if (!session) {
        setShError('请先登录社慧通账号。')
        return false
      }
      setShBusy('scan')
      setShError(null)
      try {
        const { site, pos } = await S.scanShehuitongPos(session, rawQr)
        if (
          site &&
          site.id &&
          (!session.site || session.site.id !== site.id || !session.purse)
        ) {
          const purseNum =
            session.user?.originSiteId === site.id ? session.user.originPurseNum : 0
          await S.selectShehuitongSitePurse(session, site.id, purseNum)
        }
        const siteId = site?.id ?? session.site?.id ?? pos.siteId
        if (!siteId) throw new S.ShehuitongError('无法确定设备所属网点')
        if (site) session.site = site
        const quote = await S.fetchShehuitongQuote(session, siteId, pos.modeId, pos.quoteNum)
        let washOpts: S.ShehuitongWashRelation | null = null
        try {
          washOpts = await S.fetchShehuitongWashRelation(session, siteId, pos.id)
        } catch (err) {
          if (err instanceof S.ShehuitongError && err.authInvalid) throw err
        }
        setShPos({ site: session.site ?? { id: siteId, name: '' }, pos })
        setShQuote(quote)
        setShOptionIndex(0)
        setShWashOpts(washOpts)
        setShDetIndex(-1)
        setShDisIndex(-1)
        setShWashStatus(null)
        await commitShSession(session)
        if (!pos.active) setShError(pos.unactiveDesc || '该设备当前暂停使用')
        else if (!quote.active && quote.notice) setShError(quote.notice)
        return true
      } catch (err) {
        setShError(await handleShFailure(err, '社慧通设备二维码识别失败，请重试。'))
        return false
      } finally {
        setShBusy(null)
      }
    },
    [commitShSession, handleShFailure],
  )

  const shRefreshOrderInternal = useCallback(
    async (session: S.ShehuitongSession, serial: string) => {
      const detail = await S.fetchShehuitongOrder(session, serial)
      shOrderRef.current = detail
      setShOrder(detail)
      return detail
    },
    [],
  )

  const shRefreshWashStatusInternal = useCallback(
    async (session: S.ShehuitongSession, serial: string) => {
      const status = await S.fetchShehuitongOrderLineStatus(session, serial)
      setShWashStatus(status)
      return status
    },
    [],
  )

  const shRefreshOrder = useCallback(async () => {
    const session = shSessionRef.current
    const order = shOrderRef.current
    if (!session || !order) return
    setShBusy('refresh')
    setShError(null)
    try {
      const detail = await shRefreshOrderInternal(session, order.serial)
      if (
        S.shehuitongOrderActive(detail.stateId) &&
        (S.isShehuitongWasher(shPos?.pos) || detail.sceneId === 3)
      ) {
        await shRefreshWashStatusInternal(session, order.serial).catch(() => null)
      }
      await S.refreshShehuitongPurse(session).catch(() => null)
      await commitShSession(session)
    } catch (err) {
      setShError(await handleShFailure(err, '刷新订单失败，请稍后重试。'))
    } finally {
      setShBusy(null)
    }
  }, [commitShSession, handleShFailure, shPos, shRefreshOrderInternal, shRefreshWashStatusInternal])

  const shStartOrder = useCallback(async () => {
    const session = shSessionRef.current
    if (!session) {
      setShError('请先登录社慧通账号。')
      return
    }
    if (!shPos || !shQuote) {
      setShError('请先扫描洗衣设备二维码。')
      return
    }
    const option = shQuote.options[shOptionIndex] ?? shQuote.options[0]
    if (!option) {
      setShError('当前设备没有可用的洗衣档位。')
      return
    }
    const pickWash = (type: 'detergent' | 'disinfectant', index: number) => {
      if (!shWashOpts || index < 0) return null
      const group = shWashOpts.groups.find((item) => item.type === type)
      const addon = group?.options[index]
      return addon ? { index, raw: addon.raw } : null
    }
    const wash: S.ShehuitongWashSelection = {
      detergent: pickWash('detergent', shDetIndex),
      disinfectant: pickWash('disinfectant', shDisIndex),
      freeClean: false,
    }
    setShBusy('start-order')
    setShError(null)
    try {
      const created = await S.startShehuitongOrder(
        session,
        shPos.pos.id,
        option,
        shQuote.options.indexOf(option),
        wash,
      )
      shOrderRef.current = created
      setShOrder(created)
      setShWashStatus(null)
      await S.refreshShehuitongPurse(session).catch(() => null)
      await commitShSession(session)
      await shRefreshOrderInternal(session, created.serial).catch(() => created)
      if (S.isShehuitongWasher(shPos.pos) || created.sceneId === 3) {
        await shRefreshWashStatusInternal(session, created.serial).catch(() => null)
      }
    } catch (err) {
      setShError(await handleShFailure(err, '下单失败，请检查钱包余额后重试。'))
    } finally {
      setShBusy(null)
    }
  }, [
    commitShSession,
    handleShFailure,
    shDetIndex,
    shDisIndex,
    shOptionIndex,
    shPos,
    shQuote,
    shRefreshOrderInternal,
    shRefreshWashStatusInternal,
    shWashOpts,
  ])

  const shAfterOrderMutation = useCallback(
    async (session: S.ShehuitongSession, serial: string) => {
      await sleep(900)
      const detail = await shRefreshOrderInternal(session, serial)
      if (
        S.shehuitongOrderActive(detail.stateId) &&
        (S.isShehuitongWasher(shPos?.pos) || detail.sceneId === 3)
      ) {
        await shRefreshWashStatusInternal(session, serial).catch(() => null)
      }
      await S.refreshShehuitongPurse(session).catch(() => null)
      await commitShSession(session)
      return detail
    },
    [commitShSession, shPos, shRefreshOrderInternal, shRefreshWashStatusInternal],
  )

  const shControlOrder = useCallback(
    async (act: S.ShehuitongOrderAct) => {
      const session = shSessionRef.current
      const order = shOrderRef.current
      if (!session || !order) return
      setShBusy(`control-${act}`)
      setShError(null)
      try {
        await S.controlShehuitongOrder(session, order.serial, act)
        await shAfterOrderMutation(session, order.serial)
      } catch (err) {
        setShError(await handleShFailure(err, '设备控制失败，请稍后刷新订单重试。'))
      } finally {
        setShBusy(null)
      }
    },
    [handleShFailure, shAfterOrderMutation],
  )

  const shStartWash = useCallback(async () => {
    const session = shSessionRef.current
    const order = shOrderRef.current
    if (!session || !order) return
    setShBusy('start-wash')
    setShError(null)
    try {
      if (S.isShehuitongWasher(shPos?.pos) || order.sceneId === 3) {
        const serial = shWashStatus?.orderSerial || order.serial
        const posId = shWashStatus?.posId || order.posId || shPos?.pos.id || 0
        await S.startShehuitongWash(session, serial, posId)
      } else {
        await S.controlShehuitongOrder(session, order.serial, 2)
      }
      await shAfterOrderMutation(session, order.serial)
    } catch (err) {
      setShError(await handleShFailure(err, '开始清洗失败，请稍后刷新订单重试。'))
    } finally {
      setShBusy(null)
    }
  }, [handleShFailure, shAfterOrderMutation, shPos, shWashStatus])

  const shStopWash = useCallback(async () => {
    const session = shSessionRef.current
    const order = shOrderRef.current
    if (!session || !order) return
    setShBusy('stop-wash')
    setShError(null)
    try {
      if (S.isShehuitongWasher(shPos?.pos) || order.sceneId === 3) {
        const serial = shWashStatus?.orderSerial || order.serial
        const posId = shWashStatus?.posId || order.posId || shPos?.pos.id || 0
        await S.stopShehuitongWash(session, serial, posId)
      } else {
        await S.controlShehuitongOrder(session, order.serial, 4)
      }
      await shAfterOrderMutation(session, order.serial)
    } catch (err) {
      setShError(await handleShFailure(err, '停止清洗失败，请稍后刷新订单重试。'))
    } finally {
      setShBusy(null)
    }
  }, [handleShFailure, shAfterOrderMutation, shPos, shWashStatus])

  const shClearOrder = useCallback(() => {
    shOrderRef.current = null
    setShOrder(null)
    setShWashStatus(null)
    setShError(null)
  }, [])

  const activeShSerial =
    shOrder && S.shehuitongOrderActive(shOrder.stateId) ? shOrder.serial : null

  useEffect(() => {
    if (!hydrated || !shSession || !activeShSerial) return undefined
    const poll = async () => {
      const session = shSessionRef.current
      if (!session) return
      try {
        const detail = await S.fetchShehuitongOrder(session, activeShSerial)
        if (shOrderRef.current?.serial === detail.serial) {
          shOrderRef.current = detail
          setShOrder(detail)
        }
        if (
          S.shehuitongOrderActive(detail.stateId) &&
          (S.isShehuitongWasher(shPos?.pos) || detail.sceneId === 3)
        ) {
          const status = await S.fetchShehuitongOrderLineStatus(session, activeShSerial).catch(
            () => null,
          )
          if (status) setShWashStatus(status)
        } else if (!S.shehuitongOrderActive(detail.stateId)) {
          await S.refreshShehuitongPurse(session).catch(() => null)
          await commitShSession(session)
        }
      } catch (err) {
        if (err instanceof S.ShehuitongError && err.authInvalid) {
          void clearShState(err.message || '社慧通登录已过期，请重新登录。')
        }
      }
    }
    const timer = setInterval(() => {
      void poll()
    }, 5000)
    void poll()
    return () => clearInterval(timer)
  }, [activeShSerial, clearShState, commitShSession, hydrated, shPos, shSession])

  const commitSavedDevices = useCallback((next: SavedLaundryDevice[]) => {
    savedDevicesRef.current = next
    setSavedDevices(next)
  }, [])

  const setDeviceStatus = useCallback((id: string, status: SavedLaundryDeviceStatus) => {
    const next = { ...deviceStatusesRef.current, [id]: status }
    deviceStatusesRef.current = next
    setDeviceStatuses(next)
  }, [])

  const addUjingDevice = useCallback(
    async (rawQr: string, name?: string): Promise<SavedLaundryDevice> => {
      const session = ujingSessionRef.current
      if (!session) throw new U.UjingError('请先登录 U净账号。')
      const program = await U.scanUjingWasher(session, rawQr)
      const id = `ujing:${program.deviceId}`
      const autoName = ujingDeviceAutoName(program)
      const manualName = name?.trim()
      const existing = savedDevicesRef.current.find((item) => item.id === id)
      // 名称优先级：手动命名 > 已有且非自动名 > 门店·机号 > 「U净洗衣机 短ID」
      const resolvedName = manualName
        ? manualName
        : existing && existing.autoNamed === false
          ? existing.name
          : autoName || existing?.name || ujingFallbackName(program)
      const device: SavedLaundryDevice = {
        id,
        provider: 'ujing',
        name: resolvedName,
        autoNamed: manualName ? false : !autoName,
        rawQr: rawQr.trim(),
        addedAt: existing?.addedAt ?? Date.now(),
        deviceId: program.deviceId,
        deviceNo: program.deviceNo,
        location: program.storeName || program.deviceTypeName,
      }
      const next = existing
        ? savedDevicesRef.current.map((item) => (item.id === id ? device : item))
        : [...savedDevicesRef.current, device]
      commitSavedDevices(next)
      setDeviceStatus(id, {
        statusText: program.createOrderEnabled
          ? program.reason || '空闲可用'
          : program.reason || '暂不可用',
        tone: program.createOrderEnabled ? 'green' : 'amber',
        updatedAt: Date.now(),
      })
      return device
    },
    [commitSavedDevices, setDeviceStatus],
  )

  const addShehuitongDevice = useCallback(
    async (rawQr: string, name?: string): Promise<SavedLaundryDevice> => {
      const session = shSessionRef.current
      if (!session) throw new S.ShehuitongError('请先登录社慧通账号。')
      const { site, pos } = await S.scanShehuitongPos(session, rawQr)
      let siteId = site?.id ?? session.site?.id ?? pos.siteId
      if (
        site?.id &&
        (!session.site || session.site.id !== site.id || !session.purse)
      ) {
        const purseNum =
          session.user?.originSiteId === site.id ? session.user.originPurseNum : 0
        await S.selectShehuitongSitePurse(session, site.id, purseNum).catch(() => undefined)
      }
      if (!siteId) siteId = pos.siteId
      if (site) session.site = site
      await commitShSession(session)
      const id = `shehuitong:${siteId}:${pos.id}`
      const cleanName =
        name?.trim() || [site?.name, pos.name].filter(Boolean).join(' · ') || `社慧通设备 ${pos.id}`
      const existing = savedDevicesRef.current.find((item) => item.id === id)
      const device: SavedLaundryDevice = {
        id,
        provider: 'shehuitong',
        name: existing?.name && !name?.trim() ? existing.name : cleanName,
        rawQr: rawQr.trim(),
        addedAt: existing?.addedAt ?? Date.now(),
        siteId,
        posId: pos.id,
        quoteNum: pos.quoteNum,
        modeId: pos.modeId,
        location: [site?.name, pos.name].filter(Boolean).join(' · '),
      }
      const next = existing
        ? savedDevicesRef.current.map((item) => (item.id === id ? device : item))
        : [...savedDevicesRef.current, device]
      commitSavedDevices(next)
      setDeviceStatus(id, {
        statusText: pos.active ? '空闲可用' : pos.unactiveDesc || '暂停使用',
        tone: pos.active ? 'green' : 'amber',
        updatedAt: Date.now(),
      })
      return device
    },
    [commitSavedDevices, commitShSession, setDeviceStatus],
  )

  const renameSavedDevice = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim().slice(0, 30)
      if (!trimmed) return
      const next = savedDevicesRef.current.map((item) =>
        item.id === id ? { ...item, name: trimmed } : item,
      )
      commitSavedDevices(next)
    },
    [commitSavedDevices],
  )

  const removeSavedDevice = useCallback(
    async (id: string) => {
      commitSavedDevices(savedDevicesRef.current.filter((item) => item.id !== id))
      const nextStatuses = { ...deviceStatusesRef.current }
      delete nextStatuses[id]
      deviceStatusesRef.current = nextStatuses
      setDeviceStatuses(nextStatuses)
    },
    [commitSavedDevices],
  )

  const refreshSavedDevices = useCallback(async (force = false) => {
    const uSession = ujingSessionRef.current
    const sSession = shSessionRef.current
    const list = savedDevicesRef.current
    if (!list.length || refreshingDevicesRef.current) return
    // 节流：U净扫码接口有频控，非强制刷新至少间隔 45 秒
    if (!force && Date.now() - lastDeviceRefreshRef.current < DEVICE_REFRESH_GAP_MS) return
    lastDeviceRefreshRef.current = Date.now()
    refreshingDevicesRef.current = true
    try {
      for (const device of list) {
        const previous = deviceStatusesRef.current[device.id]
        try {
          if (device.provider === 'ujing' && uSession) {
            const program = await U.scanUjingWasher(uSession, device.rawQr)
            setDeviceStatus(device.id, {
              statusText: program.createOrderEnabled
                ? program.reason || '空闲可用'
                : program.reason || '暂不可用',
              tone: program.createOrderEnabled ? 'green' : 'amber',
              updatedAt: Date.now(),
            })
            // 之前没拿到设备名（只剩哈希串）的，补全成「门店 · N号机」
            if (device.autoNamed) {
              const autoName = ujingDeviceAutoName(program)
              if (autoName) {
                commitSavedDevices(
                  savedDevicesRef.current.map((item) =>
                    item.id === device.id
                      ? {
                          ...item,
                          name: autoName,
                          autoNamed: false,
                          deviceNo: program.deviceNo || item.deviceNo,
                          location: program.storeName || item.location,
                        }
                      : item,
                  ),
                )
              }
            }
          } else if (device.provider === 'shehuitong' && sSession) {
            const { pos } = await S.scanShehuitongPos(sSession, device.rawQr)
            setDeviceStatus(device.id, {
              statusText: pos.active ? '空闲可用' : pos.unactiveDesc || '暂停使用',
              tone: pos.active ? 'green' : 'amber',
              updatedAt: Date.now(),
            })
          }
        } catch (err) {
          // 会话过期这类问题交给上层提示；偶发失败时保留上一次已知状态，不要一直显示「状态未知」
          if (err instanceof U.UjingError && err.authInvalid && device.provider === 'ujing') {
            await clearUjingState(err.message || 'U净登录已过期，请重新登录。')
            return
          }
          if (!previous) {
            setDeviceStatus(device.id, {
              statusText: '状态未知',
              tone: 'grey',
              updatedAt: Date.now(),
            })
          }
        }
      }
    } finally {
      refreshingDevicesRef.current = false
    }
  }, [clearUjingState, commitSavedDevices, setDeviceStatus])

  const value = useMemo<LaundryContextValue>(
    () => ({
      hydrated,
      provider,
      setProvider,
      ujingSession,
      ujingProgram,
      ujingOrder,
      ujingBusy,
      ujingError,
      ujingSendCode,
      ujingLogin,
      ujingLogout,
      ujingScan,
      ujingCreateOrder,
      ujingRefreshOrder,
      ujingPayOrder,
      ujingStartOrder,
      ujingStopOrder,
      ujingCancelOrder,
      ujingClearOrder,
      clearUjingError,
      savedDevices,
      deviceStatuses,
      addUjingDevice,
      addShehuitongDevice,
      renameSavedDevice,
      removeSavedDevice,
      refreshSavedDevices,
      shSession,
      shPos,
      shQuote,
      shOptionIndex,
      setShOptionIndex,
      shWashOpts,
      shDetIndex,
      shDisIndex,
      setShDetIndex,
      setShDisIndex,
      shWashStatus,
      shOrder,
      shBusy,
      shError,
      shDiagnostics,
      shSendCode,
      shLogin,
      shLogout,
      shRefreshBalance,
      shSearchSites,
      shSelectSite,
      shScan,
      shStartOrder,
      shRefreshOrder,
      shControlOrder,
      shStartWash,
      shStopWash,
      shClearOrder,
      clearShError,
    }),
    [
      hydrated,
      provider,
      setProvider,
      ujingSession,
      ujingProgram,
      ujingOrder,
      ujingBusy,
      ujingError,
      ujingSendCode,
      ujingLogin,
      ujingLogout,
      ujingScan,
      ujingCreateOrder,
      ujingRefreshOrder,
      ujingPayOrder,
      ujingStartOrder,
      ujingStopOrder,
      ujingCancelOrder,
      ujingClearOrder,
      clearUjingError,
      savedDevices,
      deviceStatuses,
      addUjingDevice,
      addShehuitongDevice,
      renameSavedDevice,
      removeSavedDevice,
      refreshSavedDevices,
      shSession,
      shPos,
      shQuote,
      shOptionIndex,
      shWashOpts,
      shDetIndex,
      shDisIndex,
      shWashStatus,
      shOrder,
      shBusy,
      shError,
      shDiagnostics,
      shSendCode,
      shLogin,
      shLogout,
      shRefreshBalance,
      shSearchSites,
      shSelectSite,
      shScan,
      shStartOrder,
      shRefreshOrder,
      shControlOrder,
      shStartWash,
      shStopWash,
      shClearOrder,
      clearShError,
    ],
  )

  return <LaundryContext.Provider value={value}>{children}</LaundryContext.Provider>
}

export function useLaundry(): LaundryContextValue {
  const ctx = useContext(LaundryContext)
  if (!ctx) throw new Error('useLaundry must be used within LaundryProvider')
  return ctx
}

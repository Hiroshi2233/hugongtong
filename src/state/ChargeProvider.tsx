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
import * as W from '../services/washpayer'

const TOKEN_KEY = 'hgt.washpayer.token.v1'
const BINDS_KEY = 'hgt.washpayer.binds.v1'

export interface BoundCharger {
  logicalCode: string
  name: string
  address?: string
  groupName?: string
  boundAt: number
}

interface ChargeContextValue {
  hydrated: boolean
  token: string | null
  userInfo: W.WpUserInfo | null
  balance: string
  currentUse: W.WpUseOrder[]
  devices: W.WpDeviceItem[]
  bills: W.WpRecord[]
  records: W.WpRecord[]
  binds: Record<string, BoundCharger>
  loading: boolean
  error: string | null
  loginWithToken: (token: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  refreshCurrent: () => Promise<void>
  bindCharger: (qrText: string) => Promise<BoundCharger>
  unbindCharger: (logicalCode: string) => Promise<void>
  invalidateToken: (message?: string) => Promise<void>
}

function normalizeBalance(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(String(value).replace(/[^\d.-]/g, ''))
  if (!Number.isFinite(num)) return null
  return num.toFixed(2)
}

const ChargeContext = createContext<ChargeContextValue | null>(null)

export function ChargeProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [userInfo, setUserInfo] = useState<W.WpUserInfo | null>(null)
  const [balance, setBalance] = useState('0.00')
  const [currentUse, setCurrentUse] = useState<W.WpUseOrder[]>([])
  const [devices, setDevices] = useState<W.WpDeviceItem[]>([])
  const [bills, setBills] = useState<W.WpRecord[]>([])
  const [records, setRecords] = useState<W.WpRecord[]>([])
  const [binds, setBinds] = useState<Record<string, BoundCharger>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tokenRef = useRef<string | null>(null)

  useEffect(() => {
    tokenRef.current = token
  }, [token])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [storedToken, storedBinds] = await Promise.all([
        AsyncStorage.getItem(TOKEN_KEY),
        AsyncStorage.getItem(BINDS_KEY),
      ])
      if (cancelled) return
      const nextToken = storedToken
      if (storedBinds) {
        try {
          setBinds(JSON.parse(storedBinds) as Record<string, BoundCharger>)
        } catch {
          setBinds({})
        }
      }
      setToken(nextToken)
      tokenRef.current = nextToken
      setHydrated(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const invalidateToken = useCallback(async (message?: string) => {
    setToken(null)
    tokenRef.current = null
    setUserInfo(null)
    setCurrentUse([])
    setDevices([])
    setBills([])
    setRecords([])
    setError(message || '充电登录已过期，请重新导入登录令牌。')
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined)
  }, [])

  const refresh = useCallback(async () => {
    const current = tokenRef.current
    if (!current) return
    setLoading(true)
    setError(null)
    try {
      const results = await Promise.allSettled([
        W.wpUserInfo(current),
        W.wpBalance(current),
        W.wpCurrentUse(current, 1, 10),
        W.wpRecentlyDevice(current, 1, 50, 0),
        W.wpChargeRecords(current, 1, 40),
        W.wpTransactionRecords(current, 1, 50),
      ])
      const unauthorized = results.find(
        (item): item is PromiseRejectedResult =>
          item.status === 'rejected' &&
          item.reason instanceof W.WashpayerError &&
          item.reason.status === 401,
      )
      if (unauthorized) {
        await invalidateToken(unauthorized.reason.message)
        return
      }
      const [infoR, balanceR, useR, recentR, billR, recordsR] = results
      const info = infoR.status === 'fulfilled' ? infoR.value : null
      if (info) setUserInfo(info)
      const balanceText =
        normalizeBalance(info?.balance) ??
        (balanceR.status === 'fulfilled' ? normalizeBalance(balanceR.value.balance) : null)
      if (balanceText !== null) setBalance(balanceText)
      if (useR.status === 'fulfilled') setCurrentUse(useR.value.dataList)
      if (recentR.status === 'fulfilled') setDevices(recentR.value)
      // 钱包账单对应原网站充值记录；充电记录对应原网站消费记录。
      if (billR.status === 'fulfilled') setBills(billR.value)
      if (recordsR.status === 'fulfilled') setRecords(recordsR.value)
      if (results.every((item) => item.status === 'rejected')) {
        const first = results[0]
        if (first.status === 'rejected') {
          setError(first.reason instanceof Error ? first.reason.message : '充电服务请求失败')
        }
      }
    } catch (err) {
      if (err instanceof W.WashpayerError && err.status === 401) {
        await invalidateToken(err.message)
      } else {
        setError(err instanceof Error ? err.message : '充电服务请求失败')
      }
    } finally {
      setLoading(false)
    }
  }, [invalidateToken])

  useEffect(() => {
    if (!hydrated || !token) return
    void refresh()
  }, [hydrated, token, refresh])

  const refreshCurrent = useCallback(async () => {
    const current = tokenRef.current
    if (!current) return
    try {
      const use = await W.wpCurrentUse(current, 1, 10)
      setCurrentUse(use.dataList)
    } catch (err) {
      if (err instanceof W.WashpayerError && err.status === 401) {
        await invalidateToken(err.message)
      }
    }
  }, [invalidateToken])

  const loginWithToken = useCallback(async (input: string) => {
    const next = input.trim()
    if (!next) throw new W.WashpayerError('请粘贴登录令牌')
    setError(null)
    const info = await W.wpUserInfo(next)
    setToken(next)
    tokenRef.current = next
    setUserInfo(info)
    setBalance(normalizeBalance(info.balance) ?? '0.00')
    await AsyncStorage.setItem(TOKEN_KEY, next).catch(() => undefined)
  }, [])

  const logout = useCallback(async () => {
    setToken(null)
    tokenRef.current = null
    setUserInfo(null)
    setBalance('0.00')
    setCurrentUse([])
    setDevices([])
    setBills([])
    setRecords([])
    setError(null)
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined)
  }, [])

  const persistBinds = useCallback(async (next: Record<string, BoundCharger>) => {
    setBinds(next)
    await AsyncStorage.setItem(BINDS_KEY, JSON.stringify(next)).catch(() => undefined)
  }, [])

  const bindCharger = useCallback(
    async (qrText: string): Promise<BoundCharger> => {
      const current = tokenRef.current
      if (!current) throw new W.WashpayerError('请先登录充电账号。', 401)
      const logicalCode = W.parseWashpayerQr(qrText)
      if (!logicalCode) throw new W.WashpayerError('没有识别到充电设备编号，请扫描充电桩上的二维码。')
      if (binds[logicalCode]) throw new W.WashpayerError('这台设备已经绑定过了。')
      let equipment: Partial<W.WpEquipment> = {}
      try {
        equipment = await W.wpEquipmentPara(current, logicalCode)
      } catch {
        equipment = {}
      }
      let known = devices.find((item) => item.logicalCode === logicalCode)
      if (!known) {
        try {
          const recent = await W.wpRecentlyDevice(current, 1, 100, 0)
          known = recent.find((item) => item.logicalCode === logicalCode)
        } catch {
          known = undefined
        }
      }
      const devTypeName = equipment.devTypeName || known?.devTypeName
      const groupName = equipment.groupName || known?.groupName
      const address = equipment.address || known?.address
      const bound: BoundCharger = {
        logicalCode,
        name: devTypeName ? `${devTypeName} · ${logicalCode}` : `充电设备 · ${logicalCode}`,
        address,
        groupName,
        boundAt: Date.now(),
      }
      await persistBinds({ ...binds, [logicalCode]: bound })
      return bound
    },
    [binds, devices, persistBinds],
  )

  const unbindCharger = useCallback(
    async (logicalCode: string) => {
      const next = { ...binds }
      delete next[logicalCode]
      await persistBinds(next)
    },
    [binds, persistBinds],
  )

  const value = useMemo<ChargeContextValue>(
    () => ({
      hydrated,
      token,
      userInfo,
      balance,
      currentUse,
      devices,
      bills,
      records,
      binds,
      loading,
      error,
      loginWithToken,
      logout,
      refresh,
      refreshCurrent,
      bindCharger,
      unbindCharger,
      invalidateToken,
    }),
    [
      hydrated,
      token,
      userInfo,
      balance,
      currentUse,
      devices,
      bills,
      records,
      binds,
      loading,
      error,
      loginWithToken,
      logout,
      refresh,
      refreshCurrent,
      bindCharger,
      unbindCharger,
      invalidateToken,
    ],
  )

  return <ChargeContext.Provider value={value}>{children}</ChargeContext.Provider>
}

export function useCharge(): ChargeContextValue {
  const ctx = useContext(ChargeContext)
  if (!ctx) throw new Error('useCharge must be used within ChargeProvider')
  return ctx
}

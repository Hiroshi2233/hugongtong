import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { router, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ChevronDown,
  BatteryCharging,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  Clock,
  Copy,
  CreditCard,
  Gauge,
  KeyRound,
  Link2,
  MapPin,
  PlugZap,
  QrCode,
  ReceiptText,
  RefreshCw,
  Shirt,
  Square,
  Unlink,
  Wallet,
  WashingMachine,
  X,
  Zap,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import Svg, {
  Circle as SvgCircle,
  Defs,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import {
  SectionHeader,
  Segmented,
  Sheet,
  StatusPill,
} from '../../components/ui'
import { LaundryView } from '../../components/LaundryPanel'
import { FluidPopover, type FluidPopoverAnchor } from '../../components/FluidPopover'
import { GlassSurface } from '../../components/PaperUI'
import { PressableScale } from '../../components/PressableScale'
import { RechargeSheet } from '../../components/RechargeSheet'
import { appAlert } from '../../components/AppDialog'
import { WASHPAYER_AI_PROMPT } from '../../constants/washpayerGuide'
import { useTheme } from '../../state/ThemeProvider'
import { useCharge, type BoundCharger } from '../../state/ChargeProvider'
import { useLaundry } from '../../state/LaundryProvider'
import * as W from '../../services/washpayer'
import type { ThemeColors } from '../../theme'
import { friendlyError } from '../../utils/errors'
import { setScanHandler } from '../../utils/scanEvents'

function normalizeToken(raw: string): string {
  const trimmed = raw.trim().replace(/^["'`]+|["'`]+$/g, '')
  const match = /eyJ[A-Za-z0-9._-]{20,}/.exec(trimmed)
  return (match ? match[0] : trimmed).trim()
}

function cleanAmountText(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, '')
  const parts = cleaned.split('.')
  if (parts.length <= 1) return cleaned.slice(0, 6)
  return `${parts[0].slice(0, 6)}.${parts.slice(1).join('').slice(0, 2)}`
}

function cleanIntegerText(text: string): string {
  return text.replace(/\D/g, '').slice(0, 4)
}

function cleanDecimalText(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, '')
  const parts = cleaned.split('.')
  if (parts.length <= 1) return cleaned.slice(0, 4)
  return `${parts[0].slice(0, 4)}.${parts.slice(1).join('').slice(0, 2)}`
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string' && value.trim() === '-') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function firstNumber(...values: unknown[]): number | null {
  for (const value of values) {
    const num = toNumber(value)
    if (num !== null) return num
  }
  return null
}

function formatMetric(value: number | null, digits = 1): string {
  if (value === null) return '--'
  const fixed = value.toFixed(digits)
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}

function formatElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

function parseOrderDate(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value
  }
  if (typeof value !== 'string' || !value.trim()) return null
  const raw = value.trim()
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)
    ? raw.replace(' ', 'T')
    : raw
  const ms = new Date(normalized).getTime()
  return Number.isFinite(ms) ? ms : null
}

interface PowerPriceTier {
  minW: number
  maxW: number
  hourly: number
}

function parsePowerPriceTiers(text: string): PowerPriceTier[] {
  const tiers: PowerPriceTier[] = []
  for (const line of String(text || '').split(/[;\n；]+/)) {
    const range = /(\d+(?:\.\d+)?)\s*W?\s*[-~—–至]\s*(\d+(?:\.\d+)?)\s*W/i.exec(line)
    const fee = /(\d+(?:\.\d+)?)\s*元?\s*[\/／]\s*(?:小时|时|h)/i.exec(line)
    if (!range || !fee) continue
    const minW = Number(range[1])
    const maxW = Number(range[2])
    const hourly = Number(fee[1])
    if (
      Number.isFinite(minW) &&
      Number.isFinite(maxW) &&
      Number.isFinite(hourly) &&
      maxW > minW &&
      hourly > 0
    ) {
      tiers.push({ minW, maxW, hourly })
    }
  }
  return tiers.sort((a, b) => a.minW - b.minW)
}

function hourlyRateForPower(tiers: PowerPriceTier[], power: number | null): number | null {
  if (!tiers.length || power === null || power <= 0) return null
  const hit = tiers.find((tier) => power >= tier.minW && power <= tier.maxW)
  if (hit) return hit.hourly
  const above = tiers.find((tier) => power <= tier.maxW)
  if (above) return above.hourly
  return tiers[tiers.length - 1].hourly
}

function timeValueToMinutes(value: number, unit?: string): number {
  const text = String(unit || '分钟')
  if (text.includes('秒') || /^s/i.test(text)) return value / 60
  if (text.includes('小时') || /^h/i.test(text)) return value * 60
  return value
}

function formatRemainingTime(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes)) return '--'
  const mins = Math.max(0, Math.round(totalMinutes))
  if (mins < 1) return '<1 分钟'
  if (mins < 60) return `${mins} 分钟`
  const hours = Math.floor(mins / 60)
  const rest = mins % 60
  return rest > 0 ? `${hours} 小时 ${rest} 分` : `${hours} 小时`
}

function pickLatestPoint(points: W.WpPowerPoint[]): W.WpPowerPoint | null {
  if (!points.length) return null
  let latest = points[0]
  for (const point of points) {
    if ((point.time || '') >= (latest.time || '')) latest = point
  }
  return latest
}

function shortClock(value?: string): string {
  if (!value) return ''
  const match = /(\d{1,2}):(\d{2})/.exec(value)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : value
}

function formatTime(iso?: string): string {
  if (!iso) return ''
  return iso.length >= 16 ? iso.slice(5, 16) : iso
}

function viaLabel(via?: string): string {
  switch (via) {
    case 'recharge':
      return '充值'
    case 'consume':
      return '充电消费'
    case 'refund':
      return '退款'
    default:
      return via || '记录'
  }
}

const COMPLETED_HIDDEN_KEY = 'hgt.charge.completed.hidden.v1'
const PAGE_SIZE = 4

export type LifeTab = 'laundry' | 'charge'

function recordAmount(record: W.WpRecord): number {
  return firstNumber(record.actualAmount, record.amount, record.order_amount) ?? 0
}

function recordKey(record: W.WpRecord): string {
  return String(record.id ?? record.orderNo ?? record.createdTime ?? '')
}

function formatDurationText(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  const num = toNumber(value)
  if (num === null) return String(value)
  if (num <= 0) return ''
  return formatElapsed(num)
}

export function ChargeScreen({ embedded = false, mode: embeddedMode }: { embedded?: boolean; mode?: LifeTab } = {}) {
  const nav = useRouter()
  const {
    hydrated,
    token,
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
  } = useCharge()
  const { colors, mode, motion } = useTheme()
  const styles = useStyles()
  const laundry = useLaundry()
  const insets = useSafeAreaInsets()
  const [lifeTabState, setLifeTab] = useState<LifeTab>(embeddedMode ?? 'laundry')
  const lifeTab: LifeTab = embedded && embeddedMode ? embeddedMode : lifeTabState
  const [laundryRefreshKey, setLaundryRefreshKey] = useState(0)
  const [laundryProviderSheet, setLaundryProviderSheet] = useState(false)
  const [laundryProviderAnchor, setLaundryProviderAnchor] = useState<FluidPopoverAnchor | null>(null)
  const laundrySwitchRef = useRef<ComponentRef<typeof Pressable>>(null)

  const openLaundryProviderPopover = useCallback(() => {
    laundrySwitchRef.current?.measureInWindow((x, y, width, height) => {
      setLaundryProviderAnchor({ x, y, width, height })
      setLaundryProviderSheet(true)
    })
  }, [])
  const [target, setTarget] = useState<string | null>(null)
  const [tokenSheet, setTokenSheet] = useState(false)
  const [tokenInput, setTokenInput] = useState('')
  const [tokenBusy, setTokenBusy] = useState(false)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const [listTab, setListTab] = useState<'records' | 'bills'>('records')
  const [stoppingId, setStoppingId] = useState<string | null>(null)
  const [rechargeSheet, setRechargeSheet] = useState(false)
  const [stationsExpanded, setStationsExpanded] = useState(false)
  const [recordsExpanded, setRecordsExpanded] = useState(false)
  const [billsExpanded, setBillsExpanded] = useState(false)
  const [detailRecord, setDetailRecord] = useState<W.WpRecord | null>(null)
  const [detailVisible, setDetailVisible] = useState(false)
  const [completedRecord, setCompletedRecord] = useState<W.WpRecord | null>(null)
  const prevActiveRef = useRef<string[]>([])
  const lifeProgress = useSharedValue(0)
  const [balanceHeight, setBalanceHeight] = useState(112)
  const contentOpacity = useSharedValue(1)
  const contentOffset = useSharedValue(0)

  useEffect(() => {
    lifeProgress.value = withSpring(lifeTab === 'charge' ? 1 : 0, motion.springSoft)
    contentOpacity.value = 0.45
    contentOffset.value = 6
    contentOpacity.value = withTiming(1, { duration: motion.duration.base })
    contentOffset.value = withSpring(0, motion.spring)
  }, [contentOffset, contentOpacity, lifeProgress, lifeTab, motion])


  const balanceStyle = useAnimatedStyle(() => ({
    height: lifeProgress.value * balanceHeight,
    opacity: interpolate(lifeProgress.value, [0, 0.45, 1], [0, 0.7, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(lifeProgress.value, [0, 1], [-4, 0], Extrapolation.CLAMP) },
    ],
  }))

  const lifeContentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentOffset.value }],
  }))
  const params = useLocalSearchParams<{ openLogin?: string }>()

  const hideCompleted = useCallback(() => {
    if (!completedRecord) return
    const key = recordKey(completedRecord)
    setCompletedRecord(null)
    void AsyncStorage.setItem(COMPLETED_HIDDEN_KEY, key).catch(() => undefined)
  }, [completedRecord])

  useEffect(() => {
    if (!token) {
      prevActiveRef.current = []
      return
    }
    const ids = currentUse.map((order) => String(order.orderNo ?? order.id ?? ''))
    const prev = prevActiveRef.current
    const finished = prev.filter((id) => id && !ids.includes(id))
    prevActiveRef.current = ids
    if (!finished.length) return
    let cancelled = false
    ;(async () => {
      try {
        const list = await W.wpTransactionRecords(token, 1, 10)
        if (cancelled) return
        const hit =
          list.find((item) => finished.includes(String(item.orderNo ?? ''))) ?? list[0] ?? null
        if (!hit) return
        const key = recordKey(hit)
        const hidden = await AsyncStorage.getItem(COMPLETED_HIDDEN_KEY)
        if (!cancelled && hidden !== key) setCompletedRecord(hit)
        if (finished.includes(String(hit.orderNo ?? ''))) void refresh()
      } catch {
        void refresh()
      }
    })()
    return () => {
      cancelled = true
    }
  }, [currentUse, token, refresh])

  useEffect(() => {
    if (params.openLogin !== '1') return undefined
    const timer = setTimeout(() => {
      setTokenSheet(true)
      nav.setParams({ openLogin: '' })
    }, 0)
    return () => clearTimeout(timer)
  }, [nav, params.openLogin])

  useFocusEffect(
    useCallback(() => {
      if (!token) return undefined
      let timer: ReturnType<typeof setInterval> | null = null
      const startTimer = setTimeout(() => {
        void refresh()
        void refreshCurrent()
        timer = setInterval(() => {
          void refreshCurrent()
        }, 8000)
      }, 250)
      return () => {
        clearTimeout(startTimer)
        if (timer) clearInterval(timer)
      }
    }, [token, refresh, refreshCurrent]),
  )

  const scanToCharge = useCallback(() => {
    if (!token) {
      setTokenSheet(true)
      return
    }
    setScanHandler((text) => {
      const code = W.parseWashpayerQr(text)
      if (!code) {
        appAlert('无法识别', '请扫描充电桩机身上的设备二维码（含 logicalCode）。')
        return
      }
      setTarget(code)
    })
    router.push({
      pathname: '/scan',
      params: { title: '扫码充电', hint: '扫描充电桩上的设备二维码' },
    })
  }, [token])

  const scanToBind = useCallback(() => {
    if (!token) {
      setTokenSheet(true)
      return
    }
    setScanHandler((text) => {
      void (async () => {
        try {
          const bound = await bindCharger(text)
          appAlert('绑定成功', `${bound.name}${bound.address ? `\n${bound.address}` : ''}`)
        } catch (err) {
          appAlert('绑定失败', friendlyError(err, '请扫描充电桩上的设备二维码。'))
        }
      })()
    })
    router.push({
      pathname: '/scan',
      params: { title: '绑定充电设备', hint: '扫描充电桩二维码，绑定为常用设备' },
    })
  }, [bindCharger, token])

  const pasteTokenFromClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync()
      const cleaned = normalizeToken(text)
      if (!cleaned.startsWith('eyJ')) {
        setTokenError('剪贴板里没有找到以 eyJ 开头的登录令牌，请先复制 AI 返回的令牌。')
        return
      }
      setTokenInput(cleaned)
      setTokenError(null)
    } catch {
      setTokenError('读取剪贴板失败，请长按输入框手动粘贴。')
    }
  }

  const copyAiPrompt = async () => {
    await Clipboard.setStringAsync(WASHPAYER_AI_PROMPT).catch(() => undefined)
    appAlert('已复制指令', '打开电脑上的 AI 助手（如 Qoder 桌面版），新建对话并粘贴发送，按教程操作即可获取令牌。')
  }

  const submitToken = async () => {
    const cleaned = normalizeToken(tokenInput)
    if (!cleaned || tokenBusy) return
    setTokenBusy(true)
    setTokenError(null)
    try {
      await loginWithToken(cleaned)
      setTokenInput('')
      setTokenSheet(false)
      void refresh()
    } catch (err) {
      if (err instanceof W.WashpayerError && err.status === 401) {
        setTokenError('登录令牌已失效，请从已登录的微信/网页重新获取。')
      } else {
        setTokenError(friendlyError(err, '令牌验证失败，请检查后重试。'))
      }
    } finally {
      setTokenBusy(false)
    }
  }

  const stopOrder = (order: W.WpUseOrder) => {
    const logicalCode = String(
      order.logicalCode ?? order.deviceLogicalCode ?? order.devNo ?? '',
    )
    const orderNo = String(order.orderNo ?? order.outTradeNo ?? order.id ?? '')
    const chargeIndex =
      order.chargeIndex ??
      (typeof order.port === 'string' || typeof order.port === 'number' ? order.port : undefined) ??
      (typeof order.portName === 'string' ? order.portName : undefined)
    if (!token || !logicalCode) {
      appAlert('无法停止', '订单信息里缺少设备编号，请稍后刷新重试。')
      return
    }
    appAlert(
      '停止充电',
      `确定结束 ${String(order.groupName ?? order.devTypeName ?? '当前')} 的充电订单吗？停止后按实际用量结算。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '停止充电',
          style: 'destructive',
          onPress: () => {
            setStoppingId(orderNo || logicalCode)
            void W.wpStopCharge(token, { logicalCode, chargeIndex, orderNo })
              .then(() => {
                appAlert('已发送停止指令', '设备会在几秒内停止，稍后刷新查看订单状态。')
                void refreshCurrent()
                void refresh()
              })
              .catch((err) => {
                if (err instanceof W.WashpayerError && err.status === 401) {
                  void invalidateToken(err.message)
                } else {
                  appAlert('停止失败', friendlyError(err, '请稍后重试。'))
                }
              })
              .finally(() => setStoppingId(null))
          },
        },
      ],
    )
  }

  const bindList = Object.values(binds)
  const totalSpend = records.reduce((sum, record) => sum + recordAmount(record), 0)

  return (
    <View style={[styles.root, { backgroundColor: 'transparent' }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + (embedded ? 116 : 122) }}
        showsVerticalScrollIndicator={false}
      >
        {embedded ? (
          <View style={styles.embeddedHeroWrap}>
            <GlassSurface
              style={styles.embeddedOverview}
              contentStyle={styles.embeddedOverviewContent}
              intensity={26}
            >
              <View style={styles.embeddedTopRow}>
                <View style={styles.embeddedTitleGroup}>
                  <View
                    style={[
                      styles.embeddedOverviewIcon,
                      { backgroundColor: colors.indigoSoft, borderColor: colors.line },
                    ]}
                  >
                    {lifeTab === 'charge' ? (
                      <Wallet size={16} color={colors.indigo} />
                    ) : (
                      <WashingMachine size={16} color={colors.indigo} />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.embeddedTitle, { color: colors.text }]}>
                      {lifeTab === 'charge' ? '充电钱包' : '洗衣设备'}
                    </Text>
                    <Text
                      style={[styles.embeddedSub, { color: colors.muted }]}
                      numberOfLines={1}
                    >
                      {lifeTab === 'charge'
                        ? token
                          ? '余额与近一年充电消费'
                          : '登录后查看充电余额与记录'
                        : laundry.provider === 'ujing'
                          ? 'U净洗衣 · 扫码支付'
                          : '社慧通洗衣 · 钱包支付'}
                    </Text>
                  </View>
                </View>
                {lifeTab === 'laundry' ? (
                  <PressableScale
                    ref={laundrySwitchRef}
                    onPress={openLaundryProviderPopover}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.embeddedSwitch,
                      { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <ArrowLeftRight size={12} color={colors.indigo} />
                    <Text style={[styles.embeddedSwitchText, { color: colors.indigo }]}>
                      {laundry.provider === 'ujing' ? 'U净' : '社慧通'}
                    </Text>
                    <ChevronDown size={11} color={colors.indigo} />
                  </PressableScale>
                ) : null}
                {lifeTab === 'charge' && token ? (
                  <PressableScale
                    scaleTo={0.9}
                    onPress={() => setRechargeSheet(true)}
                    style={[
                      styles.embeddedSwitch,
                      { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                    ]}
                  >
                    <Wallet size={12} color={colors.indigo} />
                    <Text style={[styles.embeddedSwitchText, { color: colors.indigo }]}>
                      充值
                    </Text>
                  </PressableScale>
                ) : null}
                <PressableScale
                  scaleTo={0.88}
                  onPress={() => {
                    if (lifeTab === 'charge') {
                      void refresh()
                      void refreshCurrent()
                    } else {
                      setLaundryRefreshKey((value) => value + 1)
                    }
                  }}
                  style={[
                    styles.embeddedIconBtn,
                    { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                  ]}
                  accessibilityLabel="刷新"
                >
                  {loading && lifeTab === 'charge' ? (
                    <ActivityIndicator size="small" color={colors.indigo} />
                  ) : (
                    <RefreshCw size={15} color={colors.indigo} />
                  )}
                </PressableScale>
                {lifeTab === 'charge' ? (
                  <PressableScale
                    scaleTo={0.88}
                    onPress={scanToBind}
                    style={[
                      styles.embeddedIconBtn,
                      { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                    ]}
                    accessibilityLabel="绑定充电设备"
                  >
                    <Link2 size={15} color={colors.indigo} />
                  </PressableScale>
                ) : null}
              </View>

              {lifeTab === 'charge' && token ? (
                <View style={[styles.embeddedWalletRow, { borderTopColor: colors.line }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.embeddedStatLabel, { color: colors.muted }]}>
                      充电钱包余额
                    </Text>
                    <Text style={[styles.embeddedBalance, { color: colors.text }]}>
                      ¥{Number(balance || 0).toFixed(2)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.embeddedStatLabel, { color: colors.muted }]}>
                      近一年消费
                    </Text>
                    <Text style={[styles.embeddedSpend, { color: colors.text }]}>
                      ¥{totalSpend.toFixed(2)}
                    </Text>
                  </View>
                </View>
              ) : null}
            </GlassSurface>
          </View>
        ) : (
        <LinearGradient
          colors={colors.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, embedded ? styles.heroEmbedded : { marginTop: insets.top + 8, paddingTop: 15 }]}
        >
          <View style={styles.heroTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {!embedded ? (
                <View style={styles.heroTitleRow}>
                  <Text style={styles.heroTitle}>生活中心</Text>
                </View>
              ) : (
                <Text style={styles.heroEmbeddedLabel}>
                  {lifeTab === 'charge' ? '充电概览' : '洗衣概览'}
                </Text>
              )}
            </View>
            {lifeTab === 'laundry' ? (
              <PressableScale
                ref={laundrySwitchRef}
                onPress={openLaundryProviderPopover}
                style={styles.heroSwitchBtn}
                hitSlop={6}
              >
                <ArrowLeftRight size={12} color="#fff" />
                <Text style={styles.heroSwitchText}>
                  {laundry.provider === 'ujing' ? 'U净洗衣' : '社慧通洗衣'}
                </Text>
                <ChevronDown size={11} color="#fff" />
              </PressableScale>
            ) : null}
            <PressableScale
              onPress={() => {
                if (lifeTab === 'charge') {
                  void refresh()
                  void refreshCurrent()
                } else {
                  setLaundryRefreshKey((value) => value + 1)
                }
              }}
              style={styles.heroButton}
              hitSlop={6}
            >
              {loading && lifeTab === 'charge' ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <RefreshCw size={16} color="#fff" />
              )}
            </PressableScale>
            {lifeTab === 'charge' ? (
              <PressableScale onPress={scanToBind} style={styles.heroButton} hitSlop={6}>
                <Link2 size={16} color="#fff" />
              </PressableScale>
            ) : null}
          </View>

          <Animated.View
            pointerEvents={lifeTab === 'charge' ? 'auto' : 'none'}
            style={[styles.balanceClip, balanceStyle]}
          >
            <View
              style={styles.balanceMeasure}
              onLayout={(event) => {
                const next = Math.round(event.nativeEvent.layout.height + 15)
                setBalanceHeight((prev) => (prev === next ? prev : next))
              }}
            >
            <View style={styles.balanceBox}>
              <View style={styles.balanceHeadRow}>
                <Text style={styles.balanceBoxLabel}>充电钱包余额</Text>
                {token ? (
                  <PressableScale onPress={() => setRechargeSheet(true)} style={styles.rechargePill}>
                    <Wallet size={12} color="#fff" />
                    <Text style={styles.rechargePillText}>钱包充值</Text>
                  </PressableScale>
                ) : null}
              </View>
              <Text style={styles.balanceBoxValue}>
                {token ? `¥${Number(balance || 0).toFixed(2)}` : '未登录'}
              </Text>
              <View style={styles.spendRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.spendLabel}>总消费</Text>
                  <Text style={styles.spendValue}>
                    {token ? `¥${totalSpend.toFixed(2)}` : '--'}
                  </Text>
                </View>
                <Text style={styles.spendHint}>近一年充电消费合计</Text>
              </View>
            </View>
            </View>
          </Animated.View>
        </LinearGradient>
        )}

        <View style={styles.body}>
          {!embedded ? (
            <Segmented<LifeTab>
              options={[
                { value: 'laundry', label: '洗衣', icon: WashingMachine },
                { value: 'charge', label: '电动车充电', icon: Zap },
              ]}
              value={lifeTab}
              onChange={setLifeTab}
            />
          ) : null}
          <Animated.View style={lifeContentStyle}>
          {lifeTab === 'laundry' ? (
            <LaundryView refreshKey={laundryRefreshKey} />
          ) : (
            <>
          {!token ? (
            <GlassSurface
            style={styles.loginCard}
            contentStyle={styles.loginCardContent}
            intensity={24}
          >
              <View style={styles.loginIcon}>
                <KeyRound size={22} color={colors.green} />
              </View>
              <Text style={styles.loginTitle}>登录电动车充电</Text>
              <Text style={styles.loginText}>
                充电服务使用「湖工后勤生活服务」的登录令牌（约 30 天有效），登录一次后 App 直接调用接口，无需打开微信。
              </Text>
              <PressableScale onPress={() => setTokenSheet(true)} style={styles.loginBtn}>
                <KeyRound size={15} color={colors.onAccent} />
                <Text style={styles.loginBtnText}>登录 / 粘贴令牌</Text>
              </PressableScale>
              <PressableScale onPress={() => router.push('/washpayer-token-guide')} style={styles.guideLink}>
                <BookOpen size={14} color={colors.indigo} />
                <Text style={styles.guideLinkText}>不会获取令牌？查看小白图文教程</Text>
                <ChevronRight size={14} color={colors.indigo} />
              </PressableScale>
            </GlassSurface>
          ) : (
            <>
              <View style={styles.actionRow}>
                <PressableScale onPress={scanToCharge} style={styles.scanBtn}>
                  <View style={styles.scanBtnIcon}>
                    <QrCode size={22} color={colors.onAccent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.scanBtnTitle}>扫码充电</Text>
                    <Text style={styles.scanBtnSub}>扫描充电桩二维码，选端口与套餐</Text>
                  </View>
                  <ChevronRight size={18} color={colors.onAccent} />
                </PressableScale>
              </View>

              {completedRecord ? (
                <CompletedChargeCard
                  record={completedRecord}
                  onPress={() => { setDetailRecord(completedRecord); setDetailVisible(true) }}
                  onClose={hideCompleted}
                />
              ) : null}

              {error ? (
                <View style={styles.warnBox}>
                  <AlertTriangle size={14} color={colors.amber} />
                  <Text style={styles.warnText}>{error}</Text>
                </View>
              ) : null}

              <SectionHeader
                title="正在充电"
                action="刷新"
                onAction={() => void refreshCurrent()}
              />
              {currentUse.length ? (
                currentUse.map((order, index) => {
                  const id = String(order.orderNo ?? order.id ?? index)
                  return (
                    <ActiveChargeCard
                      key={id}
                      order={order}
                      token={token}
                      busy={stoppingId === id}
                      onStop={() => stopOrder(order)}
                    />
                  )
                })
              ) : (
                <View style={styles.emptyCard}>
                  <Zap size={18} color={colors.subtle} />
                  <Text style={styles.emptyText}>当前没有进行中的充电订单</Text>
                </View>
              )}

              {bindList.length ? (
                <View>
                  <SectionHeader title="我的绑定设备" />
                  <View style={styles.listCard}>
                    {bindList.map((bind, index) => (
                      <BoundRow
                        key={bind.logicalCode}
                        bind={bind}
                        last={index === bindList.length - 1}
                        onCharge={() => setTarget(bind.logicalCode)}
                        onUnbind={() =>
                          appAlert('解绑设备', `确定解绑「${bind.name}」吗？`, [
                            { text: '取消', style: 'cancel' },
                            {
                              text: '解绑',
                              style: 'destructive',
                              onPress: () => {
                                void unbindCharger(bind.logicalCode)
                              },
                            },
                          ])
                        }
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <SectionHeader
                title={`附近充电站（${devices.length}）`}
                action={stationsExpanded ? '收起' : '展开'}
                onAction={() => setStationsExpanded((v) => !v)}
              />
              {stationsExpanded ? (
                devices.length ? (
                  devices.map((device) => (
                  <PressableScale
                    key={device.logicalCode ?? device.devNo ?? device.groupName}
                    onPress={() => {
                      if (!device.logicalCode) {
                        appAlert('无法充电', '设备缺少 logicalCode，请直接扫码充电。')
                        return
                      }
                      setTarget(device.logicalCode)
                    }}
                    style={({ pressed }) => [
                      styles.stationCard,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <View style={styles.stationHead}>
                      <View style={styles.stationIcon}>
                        <MapPin size={17} color={colors.green} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.stationTitle} numberOfLines={1}>
                          {device.groupName || device.address || '充电站'}
                          {device.logicalCode ? ` · ${device.logicalCode}` : ''}
                        </Text>
                        <Text style={styles.stationSub} numberOfLines={1}>
                          {device.devTypeName || device.majorDeviceType || '充电桩'}
                          {device.address ? ` · ${device.address}` : ''}
                        </Text>
                      </View>
                      <StatusPill
                        label={device.online ? '在线' : '离线'}
                        tone={device.online ? 'green' : 'grey'}
                      />
                    </View>
                    <View style={styles.stationFooter}>
                      <Text style={styles.stationMeta}>
                        共 {device.allPorts ?? '--'} 个端口 · 空闲 {device.usePorts ?? '--'}
                      </Text>
                      <View style={styles.stationGo}>
                        <Text style={styles.stationGoText}>选择端口</Text>
                        <ChevronRight size={13} color={colors.green} />
                      </View>
                    </View>
                  </PressableScale>
                  ))
                ) : (
                  <View style={styles.emptyCard}>
                    <MapPin size={18} color={colors.subtle} />
                    <Text style={styles.emptyText}>暂无附近设备数据，点击右上角刷新重试</Text>
                  </View>
                )
              ) : null}

              <SectionHeader title="充值与充电记录" />
              <View style={styles.listSwitch}>
                {(
                  [
                    { key: 'records', label: '充电记录' },
                    { key: 'bills', label: '充值记录' },
                  ] as const
                ).map((item) => (
                  <PressableScale
                    key={item.key}
                    onPress={() => setListTab(item.key)}
                    style={[
                      styles.listSwitchItem,
                      listTab === item.key && styles.listSwitchItemActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.listSwitchText,
                        listTab === item.key && styles.listSwitchTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </PressableScale>
                ))}
              </View>

              {listTab === 'records' ? (
                records.length ? (
                  <>
                    <View style={styles.listCard}>
                      {(recordsExpanded ? records : records.slice(0, PAGE_SIZE)).map((record, index, visible) => (
                        <PressableScale
                          key={`${record.id ?? record.orderNo ?? index}`}
                          onPress={() => { setDetailRecord(record); setDetailVisible(true) }}
                          style={({ pressed }) => [
                            styles.recordRow,
                            index === visible.length - 1 && { borderBottomWidth: 0 },
                            pressed && { opacity: 0.72 },
                          ]}
                        >
                          <View style={styles.recordIcon}>
                            <ReceiptText size={15} color={colors.green} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.recordTitle} numberOfLines={1}>
                              {record.groupName || '充电消费'}
                              {record.devTypeName ? ` · ${record.devTypeName}` : ''}
                            </Text>
                            <Text style={styles.recordSub}>
                              {formatTime(record.createdTime)}
                              {record.duration
                                ? ` · 时长 ${formatDurationText(record.duration)}`
                                : ''}
                            </Text>
                          </View>
                          <Text style={styles.recordAmount}>
                            ¥{recordAmount(record).toFixed(2)}
                          </Text>
                          <ChevronRight size={14} color={colors.subtle} />
                        </PressableScale>
                      ))}
                    </View>
                    {records.length > PAGE_SIZE ? (
                      <PressableScale
                        onPress={() => setRecordsExpanded((v) => !v)}
                        style={styles.moreBtn}
                      >
                        <Text style={styles.moreBtnText}>
                          {recordsExpanded ? '收起' : `查看更多（共 ${records.length} 条）`}
                        </Text>
                      </PressableScale>
                    ) : null}
                  </>
                ) : (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>暂无充电记录</Text>
                  </View>
                )
              ) : bills.length ? (
                <>
                  <View style={styles.listCard}>
                    {(billsExpanded ? bills : bills.slice(0, PAGE_SIZE)).map((bill, index, visible) => (
                      <View
                        key={`${bill.id ?? bill.createdTime ?? index}-${index}`}
                        style={[
                          styles.recordRow,
                          index === visible.length - 1 && { borderBottomWidth: 0 },
                        ]}
                      >
                        <View style={styles.recordIcon}>
                          <Wallet size={15} color={colors.green} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.recordTitle} numberOfLines={1}>
                            充值{bill.groupName ? ` · ${bill.groupName}` : ''}
                          </Text>
                          <Text style={styles.recordSub}>
                            {formatTime(bill.createdTime)}
                            {bill.via ? ` · ${viaLabel(bill.via)}` : ''}
                          </Text>
                        </View>
                        <Text style={styles.recordAmount}>
                          ¥{recordAmount(bill).toFixed(2)}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {bills.length > PAGE_SIZE ? (
                    <PressableScale
                      onPress={() => setBillsExpanded((v) => !v)}
                      style={styles.moreBtn}
                    >
                      <Text style={styles.moreBtnText}>
                        {billsExpanded ? '收起' : `查看更多（共 ${bills.length} 条）`}
                      </Text>
                    </PressableScale>
                  ) : null}
                </>
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>暂无充值记录</Text>
                </View>
              )}

              <PressableScale
                onPress={() =>
                  appAlert('退出充电登录', '退出后将清除本机保存的充电令牌，绑定设备仍会保留。', [
                    { text: '取消', style: 'cancel' },
                    {
                      text: '退出',
                      style: 'destructive',
                      onPress: () => {
                        void logout()
                      },
                    },
                  ])
                }
                style={styles.logoutLink}
              >
                <Text style={styles.logoutLinkText}>退出充电登录 / 更换令牌</Text>
              </PressableScale>
            </>
          )}

          {!hydrated ? (
            <View style={styles.loadingBlock}>
              <ActivityIndicator size="small" color={colors.green} />
              <Text style={styles.loadingText}>正在读取充电账户…</Text>
            </View>
          ) : null}

          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>说明</Text>
            <Text style={styles.noteText}>
              · 充电由「湖工后勤生活服务」（washpayer）提供，App 直接使用登录令牌调用接口，不依赖微信小程序。{'\n'}
              · 启动充电会真实计费；支持校园卡支付（优先一卡通支付）和钱包余额支付；若「工商银行卡支付」提示 SA010031，请改用「一卡通支付」或钱包余额。{'\n'}
              · 自定义充值请在设备充电的「选择套餐」里选择自定义充值并输入金额；余额旁「钱包充值」只用于给充电钱包充值套餐。{'\n'}
              · 启动前可在设备详情里先刷新端口，确认空闲状态。
            </Text>
          </View>
            </>
          )}
          </Animated.View>
        </View>
      </ScrollView>

      {/* 令牌导入 */}
      <Sheet
        visible={tokenSheet}
        onClose={() => setTokenSheet(false)}
        title={token ? '更换充电令牌' : '导入充电登录令牌'}
        subtitle="令牌来自已在微信中登录过的「湖工后勤生活服务」"
        accentColor={colors.green}
      >
        <View style={styles.tokenLabelRow}>
          <Text style={[styles.sheetLabel, { marginBottom: 0 }]}>jwt-token</Text>
          <PressableScale onPress={() => void pasteTokenFromClipboard()} style={styles.pasteChip}>
            <ClipboardPaste size={13} color={colors.green} />
            <Text style={styles.pasteChipText}>一键读取剪贴板</Text>
          </PressableScale>
        </View>
        <TextInput
          value={tokenInput}
          onChangeText={setTokenInput}
          placeholder="粘贴以 eyJhbGciOi... 开头的登录令牌"
          placeholderTextColor={colors.subtle}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.tokenInput}
        />
        {tokenError ? <Text style={styles.sheetError}>{tokenError}</Text> : null}
        <PressableScale
          onPress={() => void submitToken()}
          disabled={!tokenInput.trim() || tokenBusy}
          style={[
            styles.loginBtn,
            { marginTop: 12 },
            (!tokenInput.trim() || tokenBusy) && { opacity: 0.45 },
          ]}
        >
          {tokenBusy ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Check size={15} color="#fff" />
          )}
          <Text style={styles.loginBtnText}>验证并保存</Text>
        </PressableScale>
        <View style={styles.tokenTools}>
          <PressableScale
            onPress={() => {
              setTokenSheet(false)
              router.push('/washpayer-token-guide')
            }}
            style={styles.toolButton}
          >
            <BookOpen size={14} color={colors.green} />
            <Text style={styles.toolButtonText}>查看小白图文教程</Text>
          </PressableScale>
          <PressableScale onPress={() => void copyAiPrompt()} style={styles.toolButton}>
            <Copy size={14} color={colors.green} />
            <Text style={styles.toolButtonText}>复制给 AI 的指令</Text>
          </PressableScale>
        </View>
        <Text style={styles.tokenHelp}>
          不会获取令牌？点「查看小白图文教程」按步骤操作：在电脑上让 AI 助手（如 Qoder）帮你抓取，最后复制 AI 返回的 eyJ 开头的令牌，回到这里点「一键读取剪贴板」即可。令牌有效期约 30 天，仅保存在本机。
        </Text>
      </Sheet>

      {/* 切换洗衣服务 · 按钮原地流体气泡 */}
      <FluidPopover
        visible={laundryProviderSheet}
        anchor={laundryProviderAnchor}
        options={[
          {
            id: 'ujing',
            title: 'U净洗衣',
            subtitle: '扫码洗衣机 · 选择档位 · 支付宝付款并自动启动',
            icon: <WashingMachine size={17} color={colors.indigo} />,
            iconBg: colors.indigoSoft,
            selected: laundry.provider === 'ujing',
          },
          {
            id: 'shehuitong',
            title: '社慧通洗衣',
            subtitle: '扫码设备 · 选择档位 · 钱包余额支付并启动',
            icon: <Shirt size={17} color={colors.sky} />,
            iconBg: colors.skySoft,
            selected: laundry.provider === 'shehuitong',
          },
        ]}
        onSelect={(id) => {
          void laundry.setProvider(id as 'ujing' | 'shehuitong')
          setLaundryProviderSheet(false)
        }}
        onClose={() => setLaundryProviderSheet(false)}
      />

      {/* 钱包充值 */}
      <RechargeSheet
        visible={rechargeSheet}
        token={token}
        balance={balance}
        onClose={() => setRechargeSheet(false)}
        onDone={() => {
          void refresh()
        }}
        onInvalidToken={invalidateToken}
      />

      {/* 设备充电面板 */}
      <ChargeDeviceSheet
        logicalCode={target}
        onClose={() => setTarget(null)}
        onStarted={() => {
          void refreshCurrent()
          void refresh()
        }}
      />

      {/* 充电记录详情 */}
      <ChargeRecordDetailSheet
        record={detailRecord}
        visible={detailVisible}
        token={token}
        onClose={() => setDetailVisible(false)}
      />
    </View>
  )
}

function CompletedChargeCard({
  record,
  onPress,
  onClose,
}: {
  record: W.WpRecord
  onPress: () => void
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <PressableScale
      onPress={onPress}
      style={({ pressed }) => [styles.completedCard, pressed && { opacity: 0.88 }]}
    >
      <View style={styles.completedIcon}>
        <CheckCircle2 size={20} color={colors.green} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.completedTitle}>充电已完成</Text>
        <Text style={styles.completedSub} numberOfLines={1}>
          {record.groupName || record.devTypeName || '充电订单'}
          {record.createdTime ? ` · ${formatTime(String(record.createdTime))}` : ''}
        </Text>
        <Text style={styles.completedAmount}>¥{recordAmount(record).toFixed(2)}</Text>
      </View>
      <PressableScale onPress={onClose} hitSlop={10} style={styles.completedClose}>
        <X size={15} color={colors.muted} />
      </PressableScale>
    </PressableScale>
  )
}

function detailText(detail: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = detail[key]
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      return String(value)
    }
  }
  return ''
}

function detailMoney(value: unknown): string {
  const num = toNumber(value)
  return num === null ? '' : `¥${num.toFixed(2)}`
}

function ChargeRecordDetailSheet({
  record,
  visible,
  token,
  onClose,
}: {
  record: W.WpRecord | null
  visible: boolean
  token: string | null
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null)
  const [points, setPoints] = useState<W.WpPowerPoint[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const activeRecord = record

  useEffect(() => {
    if (!record || !token) return undefined
    let cancelled = false
    const id = String(record.id ?? '')
    const ownerId = String(record.ownerId ?? '')
    const orderNo = String(record.orderNo ?? '')
    const timer = setTimeout(() => {
      setLoading(true)
      setError(null)
      setDetail(null)
      setPoints([])
      void (async () => {
        const [detailRes, graphRes] = await Promise.allSettled([
          id && ownerId
            ? W.wpConsumeRecord(token, ownerId, id, orderNo)
            : Promise.resolve({} as Record<string, unknown>),
          orderNo ? W.wpPowerGraph(token, orderNo) : Promise.resolve([] as W.WpPowerPoint[]),
        ])
        if (cancelled) return
        if (detailRes.status === 'fulfilled') setDetail(detailRes.value)
        if (graphRes.status === 'fulfilled') setPoints(graphRes.value)
        if (detailRes.status === 'rejected' && graphRes.status === 'rejected') {
          const reason = detailRes.reason
          setError(
            reason instanceof W.WashpayerError && reason.status === 401
              ? '登录已过期，请重新导入充电令牌。'
              : friendlyError(reason, '充电详情加载失败，请稍后重试。'),
          )
        }
        setLoading(false)
      })()
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [record, token])

  if (!activeRecord) return null

  const source: Record<string, unknown> = { ...activeRecord, ...(detail ?? {}) }
  const orderNo = detailText(source, 'orderNo')
  const statusText = detailText(source, 'orderStatus', 'status', 'statusInfo', 'reason')
  const amount =
    detailMoney(source.order_amount) ||
    detailMoney(source.actualAmount) ||
    detailMoney(source.amount) ||
    detailMoney(source.pay_amount)
  const durationText =
    formatDurationText(source.duration) || formatDurationText(source.usedTime) || ''
  const rows: { label: string; value: string }[] = [
    { label: '充电站', value: detailText(source, 'groupName', 'areaName') },
    { label: '设备类型', value: detailText(source, 'devTypeName', 'devType') },
    { label: '端口', value: detailText(source, 'portName', 'port', 'chargeIndex') },
    { label: '设备编号', value: detailText(source, 'logicalCode', 'devNo') },
    { label: '开始时间', value: detailText(source, 'createdTime', 'startTime') },
    { label: '完成时间', value: detailText(source, 'completionTime', 'finishedTime') },
    { label: '充电时长', value: durationText },
    { label: '充电电量', value: detailText(source, 'elec', 'usedElec', 'quantity') ? `${detailText(source, 'elec', 'usedElec', 'quantity')} 度` : '' },
    { label: '最大功率', value: detailText(source, 'maxOrderPower') ? `${detailText(source, 'maxOrderPower')} W` : '' },
    { label: '套餐', value: detailText(source, 'packageName') },
    { label: '订单状态', value: detailText(source, 'orderStatus', 'statusInfo') },
    { label: '订单号', value: orderNo },
  ].filter((row) => Boolean(row.value))

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="充电记录详情"
      subtitle={detailText(source, 'groupName') || '充电消费明细'}
      accentColor={colors.green}
    >
      <View style={styles.detailHero}>
        <Text style={styles.detailHeroLabel}>消费金额</Text>
        <Text style={styles.detailHeroValue}>{amount || '--'}</Text>
        {statusText ? <Text style={styles.detailHeroSub}>{statusText}</Text> : null}
      </View>
      {loading ? (
        <View style={styles.detailLoading}>
          <ActivityIndicator size="small" color={colors.green} />
          <Text style={styles.detailLoadingText}>正在加载充电详情…</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.sheetError}>{error}</Text> : null}
      {rows.length ? (
        <View style={styles.detailBox}>
          {rows.map((row, index) => (
            <View
              key={row.label}
              style={[styles.detailRow, index === rows.length - 1 && { borderBottomWidth: 0 }]}
            >
              <Text style={styles.detailLabel}>{row.label}</Text>
              <Text style={styles.detailValue} numberOfLines={2}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {points.length || orderNo ? (
        <View style={styles.chartCard}>
          <View style={styles.chartHead}>
            <View style={styles.chartTitleRow}>
              <Activity size={14} color={colors.green} />
              <Text style={styles.chartTitle}>功率走线</Text>
            </View>
          </View>
          <PowerChart points={points} loading={loading && points.length === 0} />
        </View>
      ) : null}
    </Sheet>
  )
}

function ActiveChargeCard({
  order,
  token,
  busy,
  onStop,
}: {
  order: W.WpUseOrder
  token: string | null
  busy: boolean
  onStop: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [now, setNow] = useState(() => Date.now())
  const [points, setPoints] = useState<W.WpPowerPoint[]>([])
  const [graphLoading, setGraphLoading] = useState(false)
  const [graphError, setGraphError] = useState<string | null>(null)
  const [priceTiers, setPriceTiers] = useState<PowerPriceTier[]>([])

  const orderNo = String(order.orderNo ?? order.id ?? '')
  const logicalCode = String(
    order.logicalCode ?? order.deviceLogicalCode ?? order.devNo ?? '',
  )
  const startRaw = order.startTime ?? order.createdTime
  const startMs = parseOrderDate(startRaw)
  const usedTimeMin = toNumber(order.usedTime)

  useEffect(() => {
    if (startMs === null) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [startMs])

  useEffect(() => {
    if (!token || !logicalCode || !startRaw) {
      return undefined
    }
    let cancelled = false
    const port = order.port ?? order.chargeIndex ?? order.portName ?? ''
    const finishedRaw = order.finishedTime
    const run = async (showLoading: boolean) => {
      if (showLoading) setGraphLoading(true)
      try {
        const list = await W.wpActivePowerGraph(token, {
          logicalCode,
          startTime: String(startRaw),
          finishedTime:
            typeof finishedRaw === 'string' || typeof finishedRaw === 'number'
              ? String(finishedRaw)
              : undefined,
          port: typeof port === 'string' || typeof port === 'number' ? port : '',
        })
        if (!cancelled) {
          setPoints(list)
          setGraphError(null)
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof W.WashpayerError && err.status === 401) {
            setGraphError(null)
          } else {
            setGraphError('功率曲线暂时无法获取')
          }
        }
      } finally {
        if (!cancelled && showLoading) setGraphLoading(false)
      }
    }
    void run(true)
    const timer = setInterval(() => void run(false), 30000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, logicalCode, orderNo, String(startRaw ?? ''), String(order.finishedTime ?? '')])

  useEffect(() => {
    if (!token || !logicalCode) return undefined
    let cancelled = false
    void W.wpAllPackage(token, logicalCode)
      .then((all) => {
        if (cancelled) return
        const text = all.priceDescription?.package || all.priceDescription?.tempPackage || ''
        setPriceTiers(parsePowerPriceTiers(text))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [token, logicalCode])

  const elapsedSeconds =
    startMs !== null
      ? Math.max(0, Math.floor((now - startMs) / 1000))
      : usedTimeMin !== null
        ? Math.floor(usedTimeMin * 60)
        : 0

  const latestPoint = pickLatestPoint(points)
  const power = firstNumber(order.power, latestPoint?.power2)
  const voltage = firstNumber(order.outputVoltage, order.voltage, latestPoint?.voltage2)
  const apiCurrent = firstNumber(order.outputElec, order.ampere, order.current)
  const current = power !== null && voltage !== null && voltage > 0 ? power / voltage : apiCurrent
  const apiElec = toNumber(order.elec)
  const computedElec =
    power !== null ? (Math.max(0, power) * Math.max(0, elapsedSeconds)) / 3600000 : null
  const elec = apiElec !== null && apiElec > 0 ? apiElec : computedElec
  const elecEstimated = !(apiElec !== null && apiElec > 0)
  const statusText = String(
    order.workStatName ??
      order.statusInfo ??
      (order.workStatus !== undefined ? `状态 ${String(order.workStatus)}` : '充电中'),
  )

  const latestConsumePoint = points.reduce<W.WpPowerPoint | null>((best, point) => {
    if (toNumber(point.consume) === null) return best
    if (!best || (point.time || '') >= (best.time || '')) return point
    return best
  }, null)
  const latestLeftPoint = points.reduce<W.WpPowerPoint | null>((best, point) => {
    if (toNumber(point.left_money) === null) return best
    if (!best || (point.time || '') >= (best.time || '')) return point
    return best
  }, null)
  const usedMoneyRaw = firstNumber(
    order.consumeMoney,
    order.consume,
    latestConsumePoint?.consume,
  )
  const totalMoneyRaw = firstNumber(
    order.chargedMoney,
    order.coins,
    order.payAmount,
    order.pay_amount,
    order.orderAmount,
    order.order_amount,
    order.money,
  )
  const totalMoney = totalMoneyRaw !== null && totalMoneyRaw > 0 ? totalMoneyRaw : null
  const apiLeftMoney = firstNumber(order.leftMoney, latestLeftPoint?.left_money)
  const usedMoney =
    usedMoneyRaw ??
    (totalMoney !== null && apiLeftMoney !== null
      ? Math.max(0, totalMoney - apiLeftMoney)
      : null)
  const remainingMoney =
    apiLeftMoney !== null
      ? Math.max(0, apiLeftMoney)
      : totalMoney !== null && usedMoney !== null
        ? Math.max(0, totalMoney - usedMoney)
        : null

  const elecPrice = toNumber(order.elecPrice)
  const servicePrice = firstNumber(order.servicePrice, order.sevicePrice)
  const unitPrice =
    elecPrice !== null || servicePrice !== null
      ? (elecPrice ?? 0) + (servicePrice ?? 0)
      : toNumber(order.totalPrice)
  const hourlyRate =
    hourlyRateForPower(priceTiers, power) ??
    (unitPrice !== null && unitPrice > 0 && power !== null && power > 0
      ? (power / 1000) * unitPrice
      : null)
  let remainingMinutes =
    remainingMoney !== null && hourlyRate !== null && hourlyRate > 0
      ? (remainingMoney / hourlyRate) * 60
      : null
  if (remainingMinutes === null && totalMoney !== null && hourlyRate !== null && hourlyRate > 0) {
    remainingMinutes = Math.max(0, (totalMoney / hourlyRate) * 60 - elapsedSeconds / 60)
  }
  if (remainingMinutes === null) {
    const leftTimeRaw = firstNumber(order.leftTime, order.remLeftTime, latestPoint?.leftTime)
    const needTime = toNumber(order.needTime)
    if (leftTimeRaw !== null) {
      remainingMinutes = timeValueToMinutes(leftTimeRaw, order.leftTimeUnit)
    } else if (needTime !== null) {
      remainingMinutes = Math.max(0, needTime - elapsedSeconds / 60)
    }
  }
  const needPay = toNumber(order.needPayMoney)

  return (
    <View style={styles.activeCard}>
      <View style={styles.activeHead}>
        <View style={styles.activeIcon}>
          <PlugZap size={19} color={colors.green} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.activeTitle} numberOfLines={1}>
            {String(order.groupName ?? '充电中')}
            {order.devTypeName ? ` · ${String(order.devTypeName)}` : ''}
          </Text>
          <Text style={styles.activeSub} numberOfLines={1}>
            端口 {String(order.portName ?? order.chargeIndex ?? '--')}
            {startRaw ? ` · 开始 ${formatTime(String(startRaw))}` : ''}
          </Text>
        </View>
        <StatusPill label="充电中" tone="green" />
      </View>

      <View style={styles.activeMetricsRow}>
        <View style={[styles.activeMetric, styles.activeMetricPrimary]}>
          <View style={styles.activeMetricLabelRow}>
            <Clock size={11} color={colors.green} />
            <Text style={[styles.activeMetricLabel, { color: colors.green }]}>已充时长</Text>
          </View>
          <Text style={styles.activeMetricValue} numberOfLines={1}>
            {formatElapsed(elapsedSeconds)}
          </Text>
          <Text style={styles.activeMetricUnit}>时:分:秒</Text>
        </View>
        <View style={styles.activeMetric}>
          <View style={styles.activeMetricLabelRow}>
            <Zap size={11} color={colors.amber} />
            <Text style={styles.activeMetricLabel}>当前功率</Text>
          </View>
          <Text style={styles.activeMetricValue} numberOfLines={1}>
            {formatMetric(power, 1)}
          </Text>
          <Text style={styles.activeMetricUnit}>瓦</Text>
        </View>
        <View style={styles.activeMetric}>
          <View style={styles.activeMetricLabelRow}>
            <BatteryCharging size={11} color={colors.indigo} />
            <Text style={styles.activeMetricLabel}>充电电量</Text>
          </View>
          <Text style={styles.activeMetricValue} numberOfLines={1}>
            {elecEstimated && elec !== null ? '≈' : ''}
            {formatMetric(elec, 2)}
          </Text>
          <Text style={styles.activeMetricUnit}>度</Text>
        </View>
      </View>

      <View style={styles.activeSummaryGrid}>
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>电压</Text>
          <Text style={styles.activeSummaryValue}>
            {voltage !== null ? `${formatMetric(voltage, 1)} V` : '--'}
          </Text>
        </View>
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>电流</Text>
          <Text style={styles.activeSummaryValue}>
            {current !== null ? `${formatMetric(current, 2)} A` : '--'}
          </Text>
        </View>
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>剩余金额</Text>
          <Text style={[styles.activeSummaryValue, { color: colors.green }]}>
            {remainingMoney !== null ? `¥${remainingMoney.toFixed(2)}` : '--'}
          </Text>
        </View>
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>已用金额</Text>
          <Text style={[styles.activeSummaryValue, { color: colors.amber }]}>
            {usedMoney !== null ? `¥${usedMoney.toFixed(2)}` : '--'}
          </Text>
        </View>
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>剩余时间</Text>
          <Text style={styles.activeSummaryValue} numberOfLines={1}>
            {remainingMinutes !== null ? formatRemainingTime(remainingMinutes) : '--'}
          </Text>
        </View>
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>设备状态</Text>
          <Text style={styles.activeSummaryValue} numberOfLines={1}>
            {statusText}
          </Text>
        </View>
        {needPay !== null && needPay > 0 ? (
          <View style={styles.activeSummaryItem}>
            <Text style={styles.activeSummaryLabel}>待付费</Text>
            <Text style={[styles.activeSummaryValue, { color: colors.amber }]}>
              ¥{needPay.toFixed(2)}
            </Text>
          </View>
        ) : null}
        <View style={styles.activeSummaryItem}>
          <Text style={styles.activeSummaryLabel}>订单号</Text>
          <Text style={styles.activeSummaryValue} numberOfLines={1}>
            {orderNo ? orderNo.slice(-12) : '--'}
          </Text>
        </View>
      </View>

      <View style={styles.chartCard}>
        <View style={styles.chartHead}>
          <View style={styles.chartTitleRow}>
            <Activity size={14} color={colors.green} />
            <Text style={styles.chartTitle}>功率走线</Text>
          </View>
          {graphLoading ? (
            <ActivityIndicator size="small" color={colors.green} />
          ) : (
            <View style={styles.chartLive}>
              <View style={styles.chartLiveDot} />
              <Text style={styles.chartLiveText}>30 秒自动刷新</Text>
            </View>
          )}
        </View>
        {graphError ? (
          <Text style={styles.chartStateText}>{graphError}</Text>
        ) : (
          <PowerChart points={points} loading={graphLoading && points.length === 0} />
        )}
        <Text style={styles.chartNote}>
          曲线断点表示该时间点设备未成功上报功率数据；功率单位：瓦（W）。
        </Text>
      </View>

      <View style={styles.activeRow}>
        <View style={styles.activeMeta}>
          <BatteryCharging size={14} color={colors.muted} />
          <Text style={styles.activeMetaText}>
            {orderNo ? `订单 ${orderNo.slice(-10)}` : '实时同步中'}
          </Text>
        </View>
        <PressableScale
          onPress={onStop}
          disabled={busy}
          style={[styles.stopBtn, busy && { opacity: 0.6 }]}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.red} />
          ) : (
            <Square size={12} color={colors.red} fill={colors.red} />
          )}
          <Text style={styles.stopBtnText}>停止充电</Text>
        </PressableScale>
      </View>
    </View>
  )
}

function nicePowerMax(maxValue: number): { top: number; step: number } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return { top: 30, step: 10 }
  const rawStep = maxValue / 3
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const candidates = [1, 2, 2.5, 5, 10]
  const niceStep = (candidates.find((m) => m * magnitude >= rawStep) ?? 10) * magnitude
  const top = Math.max(niceStep, Math.ceil(maxValue / niceStep) * niceStep)
  return { top, step: top / Math.max(1, Math.ceil(top / niceStep)) }
}

function PowerChart({
  points,
  loading,
}: {
  points: W.WpPowerPoint[]
  loading: boolean
}) {
  const { colors, mode } = useTheme()
  const [width, setWidth] = useState(0)
  const height = 166
  const padLeft = 36
  const padRight = 12
  const padTop = 14
  const padBottom = 24

  const data = useMemo(
    () =>
      points.map((point) => ({
        label: shortClock(point.time),
        value: toNumber(point.power2),
      })),
    [points],
  )
  const finiteValues = useMemo(
    () => data.map((item) => item.value).filter((value): value is number => value !== null),
    [data],
  )

  const chart = useMemo(() => {
    if (width <= 0 || data.length === 0 || finiteValues.length === 0) return null
    const maxValue = Math.max(...finiteValues)
    const { top, step } = nicePowerMax(maxValue)
    const plotW = Math.max(10, width - padLeft - padRight)
    const plotH = Math.max(10, height - padTop - padBottom)
    const bottom = padTop + plotH
    const xAt = (index: number) =>
      data.length <= 1 ? padLeft + plotW / 2 : padLeft + (index / (data.length - 1)) * plotW
    const yAt = (value: number) => bottom - (Math.max(0, value) / top) * plotH
    const ticks: number[] = []
    for (let v = 0; v <= top + 0.0001; v += step) ticks.push(Number(v.toFixed(4)))

    type PlotPoint = { x: number; y: number; value: number }
    const segments: PlotPoint[][] = []
    let current: PlotPoint[] = []
    data.forEach((item, index) => {
      if (item.value === null) {
        if (current.length) {
          segments.push(current)
          current = []
        }
        return
      }
      current.push({ x: xAt(index), y: yAt(item.value), value: item.value })
    })
    if (current.length) segments.push(current)

    const linePath = (pts: PlotPoint[]) => {
      if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
      if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`
      let d = `M ${pts[0].x} ${pts[0].y}`
      for (let i = 0; i < pts.length - 1; i += 1) {
        const p0 = pts[i - 1] ?? pts[i]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[i + 2] ?? p2
        const cp1x = p1.x + (p2.x - p0.x) / 6
        const cp1y = Math.max(padTop, Math.min(bottom, p1.y + (p2.y - p0.y) / 6))
        const cp2x = p2.x - (p3.x - p1.x) / 6
        const cp2y = Math.max(padTop, Math.min(bottom, p2.y - (p3.y - p1.y) / 6))
        d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
      }
      return d
    }

    const lastIndex = (() => {
      for (let i = data.length - 1; i >= 0; i -= 1) {
        if (data[i].value !== null) return i
      }
      return -1
    })()
    const lastPoint =
      lastIndex >= 0 && data[lastIndex].value !== null
        ? { x: xAt(lastIndex), y: yAt(data[lastIndex].value as number), value: data[lastIndex].value as number }
        : null
    const average = finiteValues.reduce((sum, value) => sum + value, 0) / finiteValues.length
    const xLabels = Array.from(
      new Set(
        data.length <= 2
          ? data.map((_, index) => index)
          : [0, Math.floor((data.length - 1) / 2), data.length - 1],
      ),
    )
    return {
      top,
      step,
      ticks,
      bottom,
      segments,
      linePath,
      lastPoint,
      average,
      max: maxValue,
      plotLeft: padLeft,
      plotRight: padLeft + plotW,
      xAt,
      xLabels,
    }
  }, [data, finiteValues, width])

  const gridColor = mode === 'dark' ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.14)'
  const axisColor = colors.subtle
  return (
    <View>
      {chart ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 2 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.subtle, fontSize: 8.5 }}>最大功率</Text>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800', marginTop: 1 }}>
              {formatMetric(chart.max, 1)} W
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.subtle, fontSize: 8.5 }}>平均功率</Text>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800', marginTop: 1 }}>
              {formatMetric(chart.average, 1)} W
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.subtle, fontSize: 8.5 }}>当前功率</Text>
            <Text style={{ color: colors.green, fontSize: 12, fontWeight: '800', marginTop: 1 }}>
              {formatMetric(chart.lastPoint?.value ?? null, 1)} W
            </Text>
          </View>
        </View>
      ) : null}
      <View
        style={{ height, marginTop: 2, width: '100%' }}
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <ActivityIndicator size="small" color={colors.green} />
            <Text style={{ color: colors.subtle, fontSize: 10 }}>正在读取功率曲线…</Text>
          </View>
        ) : !chart ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Gauge size={22} color={colors.subtle} />
            <Text style={{ color: colors.subtle, fontSize: 10 }}>
              {points.length ? '暂无有效功率采样点' : '暂无功率采样数据，设备上报后会自动显示'}
            </Text>
          </View>
        ) : (
          <Svg width={width} height={height}>
            <Defs>
              <SvgLinearGradient id="hgtPowerArea" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.green} stopOpacity={0.32} />
                <Stop offset="0.65" stopColor={colors.green} stopOpacity={0.1} />
                <Stop offset="1" stopColor={colors.green} stopOpacity={0.01} />
              </SvgLinearGradient>
            </Defs>
            {chart.xLabels.map((index) => {
              const x = chart.xAt(index)
              return (
                <Line
                  key={`vg-${index}`}
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={chart.bottom}
                  stroke={gridColor}
                  strokeWidth={1}
                  strokeDasharray={index === 0 || index === data.length - 1 ? undefined : '3 4'}
                />
              )
            })}
            {chart.ticks.map((tick) => {
              const y = chart.bottom - (tick / chart.top) * (chart.bottom - padTop)
              return (
                <G key={`hg-${tick}`}>
                  <Line
                    x1={padLeft}
                    y1={y}
                    x2={chart.plotRight}
                    y2={y}
                    stroke={tick === 0 ? (mode === 'dark' ? 'rgba(148,163,184,0.3)' : 'rgba(100,116,139,0.28)') : gridColor}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={padLeft - 6}
                    y={y + 3}
                    fontSize={8}
                    fill={axisColor}
                    textAnchor="end"
                  >
                    {formatMetric(tick, 0)}
                  </SvgText>
                </G>
              )
            })}
            {chart.segments.map((segment, index) => {
              if (segment.length < 2) return null
              const line = chart.linePath(segment)
              const area = `${line} L ${segment[segment.length - 1].x} ${chart.bottom} L ${segment[0].x} ${chart.bottom} Z`
              return (
                <G key={`seg-${index}`}>
                  <Path d={area} fill="url(#hgtPowerArea)" />
                  <Path
                    d={line}
                    fill="none"
                    stroke={colors.green}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </G>
              )
            })}
            {chart.segments.map((segment, index) =>
              segment.length === 1 ? (
                <SvgCircle
                  key={`dot-${index}`}
                  cx={segment[0].x}
                  cy={segment[0].y}
                  r={3.2}
                  fill={colors.green}
                />
              ) : null,
            )}
            {chart.lastPoint ? (
              <G>
                <SvgCircle
                  cx={chart.lastPoint.x}
                  cy={chart.lastPoint.y}
                  r={7}
                  fill={colors.green}
                  fillOpacity={0.16}
                />
                <SvgCircle
                  cx={chart.lastPoint.x}
                  cy={chart.lastPoint.y}
                  r={3.6}
                  fill={colors.green}
                  stroke={mode === 'dark' ? '#0b1220' : '#ffffff'}
                  strokeWidth={1.6}
                />
              </G>
            ) : null}
            {chart.xLabels.map((index) => {
              const x = Math.max(16, Math.min(width - 16, chart.xAt(index)))
              return (
                <SvgText
                  key={`xl-${index}`}
                  x={x}
                  y={height - 6}
                  fontSize={8}
                  fill={axisColor}
                  textAnchor="middle"
                >
                  {data[index]?.label || ''}
                </SvgText>
              )
            })}
          </Svg>
        )}
      </View>
    </View>
  )
}

function BoundRow({
  bind,
  last,
  onCharge,
  onUnbind,
}: {
  bind: BoundCharger
  last: boolean
  onCharge: () => void
  onUnbind: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={[styles.boundRow, last && { borderBottomWidth: 0 }]}>
      <View style={styles.recordIcon}>
        <Bookmark size={15} color={colors.green} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.recordTitle} numberOfLines={1}>
          {bind.name}
        </Text>
        <Text style={styles.recordSub} numberOfLines={1}>
          {[bind.groupName, bind.address].filter(Boolean).join(' · ') || bind.logicalCode}
        </Text>
      </View>
      <PressableScale onPress={onCharge} style={styles.boundChargeBtn}>
        <Zap size={12} color={colors.onAccent} />
        <Text style={styles.boundChargeText}>充电</Text>
      </PressableScale>
      <PressableScale onPress={onUnbind} style={styles.boundUnbindBtn} hitSlop={6}>
        <Unlink size={14} color={colors.red} />
      </PressableScale>
    </View>
  )
}

type PayMethod = 'campus' | 'wallet'

interface SheetDeviceMeta {
  devNo?: string
  groupId?: string
  groupName?: string
  address?: string
  devTypeName?: string
  devTypeCode?: string
}

function ChargeDeviceSheet({
  logicalCode,
  onClose,
  onStarted,
}: {
  logicalCode: string | null
  onClose: () => void
  onStarted: () => void
}) {
  const { token, userInfo, devices, invalidateToken } = useCharge()
  const { colors } = useTheme()
  const styles = useStyles()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [devType, setDevType] = useState<W.WpDevType | undefined>(undefined)
  const [online, setOnline] = useState(true)
  const [meta, setMeta] = useState<SheetDeviceMeta | null>(null)
  const [packages, setPackages] = useState<W.WpPackage[]>([])
  const [priceDesc, setPriceDesc] = useState<string>('')
  const [policyType, setPolicyType] = useState<string>('')
  const [packageIsTemp, setPackageIsTemp] = useState(false)
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null)
  const [customAmount, setCustomAmount] = useState('')
  const [selectedPort, setSelectedPort] = useState<string | null>(null)
  const [portChecking, setPortChecking] = useState<string | null>(null)
  const [portMessage, setPortMessage] = useState<string | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [openId, setOpenId] = useState('')
  const [starting, setStarting] = useState(false)
  const [payMethod, setPayMethod] = useState<PayMethod>('campus')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    if (!logicalCode || !token) return
    let cancelled = false
    void (async () => {
      setLoading(true)
      setError(null)
      setNotice(null)
      setPortMessage(null)
      setPortsDraft()
      try {
        const [portRes, pkgRes, balRes, preRes, recentRes, equipRes] =
          await Promise.allSettled([
            W.wpRefreshPortStatus(token, logicalCode),
            W.wpAllPackage(token, logicalCode),
            W.wpBalance(token, logicalCode),
            W.wpPreJudgment(token, logicalCode),
            devices.length
              ? Promise.resolve(devices)
              : W.wpRecentlyDevice(token, 1, 100, 0),
            W.wpEquipmentPara(token, logicalCode),
          ])
        if (cancelled) return

        for (const item of [portRes, pkgRes, balRes, preRes]) {
          if (item.status === 'rejected') {
            const reason = item.reason
            if (reason instanceof W.WashpayerError && reason.status === 401) {
              void invalidateToken(reason.message)
              onClose()
              return
            }
          }
        }

        if (portRes.status === 'fulfilled') {
          setDevType(portRes.value.devType)
          setOnline(portRes.value.online !== 0)
          const entries = W.portEntries(portRes.value.devType)
          const idle = entries.filter((p) => W.portStatusLabel(p.port.status).available)
          if (entries.length === 1 && idle.length === 1) {
            setSelectedPort(entries[0].index)
          }
        }
        if (balRes.status === 'fulfilled') {
          setBalance(Number(balRes.value.balance ?? 0))
        }
        if (pkgRes.status === 'fulfilled') {
          const list = W.selectablePackages(pkgRes.value)
          setPackages(list)
          const isCustom = (pkg: W.WpPackage) => pkg.id === 'customPackage' && !pkg.fromCustomPrice
          const def =
            list.find(
              (pkg) =>
                !isCustom(pkg) &&
                (Boolean(pkg.isDefault) ||
                  String(pkg.id) === String(pkgRes.value.defaultPackage)),
            ) ??
            list.find((pkg) => !isCustom(pkg)) ??
            list[0]
          setSelectedPkgId(String(def?.id ?? ''))
          const desc =
            pkgRes.value.priceDescription?.tempPackage ||
            pkgRes.value.priceDescription?.package ||
            ''
          setPriceDesc(desc.trim())
          setPolicyType(String(pkgRes.value.policyType || ''))
          setPackageIsTemp(
            pkgRes.value.defaultPackage === 'tempPackage' &&
              (pkgRes.value.tempPackage?.length ?? 0) > 0,
          )
        }
        if (preRes.status === 'fulfilled') {
          const pre = preRes.value
          if (pre.result === 1102 || pre.result === 1101) {
            setNotice(
              pre.description ||
                '你在该设备上还有未结束的订单，请先到“正在充电”里处理后再启动。',
            )
          }
        }
        if (equipRes.status === 'fulfilled') {
          const value = equipRes.value.openId
          if (typeof value === 'string' && value) setOpenId(value)
        }

        const allDevices =
          recentRes.status === 'fulfilled' ? recentRes.value : devices
        const found = allDevices.find((item) => item.logicalCode === logicalCode)
        setMeta(
          found
            ? {
                devNo: found.devNo,
                groupId: found.groupId,
                groupName: found.groupName,
                address: found.address,
                devTypeName: found.devTypeName,
                devTypeCode: found.devTypeCode,
              }
            : null,
        )

        if (portRes.status === 'rejected' && pkgRes.status === 'rejected') {
          const reason = portRes.reason
          setError(
            reason instanceof W.WashpayerError
              ? reason.message
              : '设备信息获取失败，请稍后重试。',
          )
        }
      } catch (err) {
        if (!cancelled) setError(friendlyError(err, '设备信息获取失败，请稍后重试。'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    function setPortsDraft() {
      setDevType(undefined)
      setOnline(true)
      setMeta(null)
      setPackages([])
      setPriceDesc('')
      setPolicyType('')
      setPackageIsTemp(false)
      setSelectedPkgId(null)
      setCustomAmount('')
      setSelectedPort(null)
      setBalance(null)
      setOpenId('')
      setPayMethod('campus')
    }

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logicalCode, token, reloadTick])

  const ports = useMemo(() => {
    const entries = W.portEntries(devType)
    return entries.sort((a, b) => Number(a.index) - Number(b.index))
  }, [devType])

  const name = String(meta?.devTypeName || devType?.alias || devType?.name || '充电设备')
  const groupName = meta?.groupName || ''
  const address = meta?.address || ''
  const selectedPkg = packages.find((pkg) => String(pkg.id) === (selectedPkgId ?? '')) ?? null
  const deviceCode = meta?.devTypeCode ?? devType?.code
  const usesCustomValue = W.customPackageUsesCustomValue(deviceCode, policyType)
  const selectedTypedCustom = Boolean(
    selectedPkg && selectedPkg.id === 'customPackage' && !selectedPkg.fromCustomPrice,
  )
  const customUnit = selectedTypedCustom
    ? W.customPackageUnit(selectedPkg, usesCustomValue)
    : ''
  const customKind: W.CustomPackageKind | null = selectedTypedCustom
    ? W.customPackageKind(customUnit)
    : null
  const customAmountNum = Number(customAmount)
  const customMinutes = customKind === 'hours' ? customAmountNum * 60 : customAmountNum
  const validCustomInput =
    customKind === 'money'
      ? Number.isFinite(customAmountNum) && customAmountNum > 0
      : Number.isFinite(customMinutes) && customMinutes >= 10 && customMinutes <= 720
  const fixedPrice = selectedPkg
    ? Number(selectedPkg.price ?? selectedPkg.payAmount ?? 0)
    : NaN
  const selectedPrice = selectedTypedCustom
    ? customKind === 'money' && validCustomInput
      ? customAmountNum
      : NaN
    : fixedPrice
  const validSelectedPrice = selectedTypedCustom
    ? validCustomInput
    : Number.isFinite(fixedPrice) && fixedPrice > 0
  const customDisplayValue = validCustomInput
    ? customKind === 'money'
      ? `¥${customAmountNum.toFixed(2)}`
      : `${formatMetric(customAmountNum, customKind === 'hours' ? 2 : 0)} ${customUnit}`
    : '自定义'
  const balanceEnough =
    balance !== null && Number.isFinite(selectedPrice) && selectedPrice > 0
      ? balance >= selectedPrice
      : null
  const walletAllowed = balanceEnough === true
  const effectivePayMethod: PayMethod =
    payMethod === 'wallet' && walletAllowed ? 'wallet' : 'campus'

  const selectPort = async (index: string, available: boolean) => {
    if (!available || !token || !logicalCode || portChecking) return
    setPortChecking(index)
    setPortMessage(null)
    try {
      const res = await W.wpPortCanUse(token, logicalCode, index)
      if (!res.canUse) {
        setPortMessage(res.desc || '该端口当前不可用，请换一个端口。')
        return
      }
      setSelectedPort(index)
    } catch (err) {
      if (err instanceof W.WashpayerError && err.status === 401) {
        void invalidateToken(err.message)
        onClose()
      } else {
        setPortMessage(friendlyError(err, '端口状态检查失败，请稍后重试。'))
      }
    } finally {
      setPortChecking(null)
    }
  }

  const start = () => {
    if (!token || !logicalCode) return
    if (!selectedPort) {
      setError('请先选择一个空闲端口。')
      return
    }
    if (!selectedPkg) {
      setError('请选择充电套餐。')
      return
    }
    if (!validSelectedPrice) {
      setError(
        selectedTypedCustom && customKind !== 'money'
          ? '请输入 10–720 分钟的自定义时长。'
          : '请输入大于 0 的充电金额。',
      )
      return
    }
    if (!meta?.devNo) {
      setError('没有找到这台设备的 devNo，请返回附近充电站列表重试，或稍后刷新。')
      return
    }
    if (!online) {
      setError('设备当前离线，暂时无法启动。')
      return
    }
    const priceNum = Number.isFinite(selectedPrice) ? selectedPrice : 0
    const portName =
      ports.find((p) => p.index === selectedPort)?.port.portName || selectedPort
    const customStart =
      selectedTypedCustom && customKind
        ? {
            usesCustomValue,
            kind: customKind,
            unit: customUnit,
            rawValue: customAmountNum,
            rawInput: customAmount.trim(),
            minutes: customMinutes,
          }
        : null
    const packageLabel = selectedTypedCustom
      ? customKind === 'money'
        ? `自定义金额  ¥${customAmountNum.toFixed(2)}`
        : `自定义时长  ${formatMetric(customAmountNum, customKind === 'hours' ? 2 : 0)} ${customUnit}`
      : `${selectedPkg.name ?? ''}  ¥${priceNum.toFixed(2)}`
    const payLine =
      effectivePayMethod === 'campus'
        ? `支付方式：校园卡支付（优先使用一卡通支付）
如工商银行卡提示 SA010031，请改选一卡通支付`
        : `支付方式：钱包余额（当前余额 ¥${balance?.toFixed(2) ?? '--'}）`
    const balanceLine =
      selectedTypedCustom && customKind !== 'money'
        ? `当前余额 ¥${balance?.toFixed(2) ?? '--'}（按实际充电计费${
            balance !== null && balance <= 0 ? '，可能需要在线支付' : ''
          }）`
        : balance !== null && balance < priceNum
          ? `当前余额 ¥${balance.toFixed(2)}，不足本单 ¥${priceNum.toFixed(2)}。`
          : `当前余额 ¥${balance?.toFixed(2) ?? '--'}`
    appAlert(
      effectivePayMethod === 'campus' ? '确认校园卡支付' : '确认支付并开始充电',
      `${groupName || logicalCode} · ${portName} 号端口\n${packageLabel}\n${payLine}\n${balanceLine}`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: effectivePayMethod === 'campus' ? '去校园卡支付' : '余额支付',
          onPress: () => {
            void runStart(selectedPkg, priceNum, portName, customStart, effectivePayMethod)
          },
        },
      ],
    )
  }

  const handleGatewayPay = (
    pay: W.WpPayGatewayResult,
    fallbackMessage: string,
  ): boolean => {
    if (pay.result === 3000) {
      appAlert('支付成功', '校园卡支付已完成，正在为你启动充电。')
      onStarted()
      onClose()
      return true
    }
    if (pay.payUrl) {
      const rawUrl = String(pay.payUrl).trim()
      const payUrl = /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : rawUrl.startsWith('//')
          ? `https:${rawUrl}`
          : rawUrl.startsWith('/')
            ? `https://www.washpayer.com${rawUrl}`
            : rawUrl
      if (/^https?:\/\//i.test(payUrl)) {
        onClose()
        router.push({
          pathname: '/webview',
          params: { url: payUrl, title: '聚合支付', paySession: '1' },
        })
      } else {
        void Linking.openURL(payUrl).catch(() => {
          setError('未能打开校园卡支付页面，请稍后重试。')
        })
      }
      return true
    }
    if (pay.checkoutCounterHTML) {
      onClose()
      router.push({
        pathname: '/webview',
        params: {
          html: String(pay.checkoutCounterHTML),
          baseUrl: 'https://www.washpayer.com/user/index.html',
          title: '聚合支付',
          paySession: '1',
        },
      })
      return true
    }
    if (pay.appId && pay.paySign) {
      setError('校园卡支付渠道返回了无法在 App 内打开的参数，请稍后重试。')
      return true
    }
    if (pay.outTradeNo) {
      setError(`支付订单 ${String(pay.outTradeNo)} 已创建，请在校园卡支付页面完成支付。`)
      return true
    }
    setError(pay.description ? `支付网关：${pay.description}` : fallbackMessage)
    return false
  }

  const runStart = async (
    pkg: W.WpPackage,
    priceNum: number,
    portName: string,
    customStart: {
      usesCustomValue: boolean
      kind: W.CustomPackageKind
      unit: string
      rawValue: number
      rawInput: string
      minutes: number
    } | null,
    method: PayMethod,
  ) => {
    if (!token || !logicalCode || !selectedPort || !meta?.devNo) return
    setStarting(true)
    setError(null)
    const isTypedCustom = pkg.id === 'customPackage' && !pkg.fromCustomPrice
    const isFromCustomPrice = Boolean(pkg.fromCustomPrice)
    const isCustom = isTypedCustom || isFromCustomPrice
    const packageId = isCustom
      ? String(pkg.backendPackageId || 'customPackage')
      : String(pkg.id ?? pkg.packageId ?? '')
    const customAttach: Record<string, unknown> = {}
    if (isFromCustomPrice) {
      customAttach.price = priceNum
    } else if (isTypedCustom && customStart) {
      if (customStart.kind === 'money') {
        if (customStart.usesCustomValue) customAttach.customValue = customStart.rawInput
        else customAttach.price = customStart.rawValue
      } else {
        const minutesValue =
          customStart.kind === 'hours' ? customStart.rawValue * 60 : customStart.rawValue
        const roundedMinutes = Math.round(minutesValue * 100) / 100
        if (customStart.usesCustomValue) customAttach.customValue = roundedMinutes
        else customAttach.price = roundedMinutes
      }
    }
    const baseAttachParas: Record<string, unknown> = {
      ...(pkg.mid ? { mid: pkg.mid } : {}),
      ...(pkg.liquidId ? { liquidId: pkg.liquidId } : {}),
      ...(packageIsTemp ? { isTempPackage: true } : {}),
      ...customAttach,
      ...(method === 'campus' ? { synjonesJump: '0' } : {}),
      webType: 'unknown',
    }
    const startKeySeed = openId || userInfo?.userId || ''
    const payload: W.WpStartPayload = {
      devNo: meta.devNo,
      packageId,
      attachParas: {
        ...baseAttachParas,
        chargeIndex: selectedPort,
        portName,
        startKey: W.makeStartKey(startKeySeed),
      },
    }
    const buildQuickPayData = (resultCode: number): Record<string, unknown> => ({
      logicalCode,
      type: 'quickPay',
      noChargeIndex: false,
      attachParas: {
        ...baseAttachParas,
        ...(resultCode === 998 ? { cash: true } : {}),
        ruleId: packageId,
        startKey: W.makeStartKey(startKeySeed),
        chargeIndex: selectedPort,
      },
    })
    try {
      const can = await W.wpPortCanUse(token, logicalCode, selectedPort)
      if (!can.canUse) {
        throw new W.WashpayerError(can.desc || '当前端口不可用，请重新选择端口。')
      }
      await W.wpCheckBeforeStart(token, payload)
      const res = await W.wpStartAction(token, payload)
      if (res.result === 1103) {
        appAlert(
          '已有充电订单',
          res.description || '该设备上已有订单，请到充电记录中查看。',
        )
        onStarted()
        onClose()
        return
      }
      if (res.result === 1) {
        appAlert(
          '已开始充电',
          res.description ||
            (res.payload.outTradeNo
              ? `订单号 ${String(res.payload.outTradeNo)}`
              : '设备已启动，请在设备旁确认。'),
        )
        onStarted()
        onClose()
        return
      }
      if ([998, 999, 1003, 3000].includes(res.result)) {
        if (method !== 'campus') {
          setError(
            res.description ||
              '钱包余额不足或本单需要在线支付，请改用「校园卡支付」。',
          )
          return
        }
        let payData: Record<string, unknown>
        if (res.result === 3000) {
          const orderId = res.payload.orderId
          if (!orderId) {
            setError(res.description || '订单创建异常，未获取到有效单号，请重试。')
            return
          }
          payData = {
            logicalCode,
            type: 'advance_order',
            consumeRecordId: orderId,
            noChargeIndex: false,
          }
        } else {
          payData = buildQuickPayData(res.result)
        }
        try {
          await W.wpSupportPayment(token, logicalCode, '')
          const pay = await W.wpPayGateway(token, payData)
          handleGatewayPay(
            pay,
            res.description ||
              '该设备需要先支付后才能启动；校园卡支付渠道未返回可打开的支付页，请稍后重试。',
          )
        } catch (payErr) {
          if (payErr instanceof W.WashpayerError && payErr.status === 401) {
            void invalidateToken(payErr.message)
            onClose()
            return
          }
          setError(`发起校园卡支付失败：${friendlyError(payErr, '请稍后重试。')}`)
        }
        return
      }
      if (res.result === 2000) {
        setError(res.description || '该设备需要先购买充电保障服务，暂不支持在这里直接启动。')
        return
      }
      if (res.result === 1001 || res.result === 1002) {
        setError(res.description || '账户余额不足或优惠券不可用，请先充值。')
        return
      }
      setError(
        res.description
          ? `下单失败：${res.description}`
          : `启动失败（返回码 ${res.result}）`,
      )
    } catch (err) {
      if (err instanceof W.WashpayerError && err.status === 401) {
        void invalidateToken(err.message)
        onClose()
        return
      }
      setError(friendlyError(err, '启动失败，请稍后重试。'))
    } finally {
      setStarting(false)
    }
  }

  return (
    <Sheet
      visible={Boolean(logicalCode)}
      onClose={() => {
        if (!starting) onClose()
      }}
      title="设备充电"
      subtitle={
        logicalCode
          ? `${groupName || name} · ${logicalCode}`
          : undefined
      }
      accentColor={colors.green}
    >
      {loading ? (
        <View style={styles.sheetLoading}>
          <ActivityIndicator size="small" color={colors.green} />
          <Text style={styles.loadingText}>正在读取设备端口、套餐与余额…</Text>
        </View>
      ) : (
        <>
          <View style={styles.deviceInfoBox}>
            <View style={styles.deviceInfoIcon}>
              <PlugZap size={19} color={colors.green} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.deviceInfoTitle} numberOfLines={1}>
                {name}
                {logicalCode ? ` · ${logicalCode}` : ''}
              </Text>
              <Text style={styles.deviceInfoSub} numberOfLines={1}>
                {[groupName, address].filter(Boolean).join(' · ') || '湖工后勤生活服务'}
              </Text>
            </View>
            <StatusPill label={online ? '在线' : '离线'} tone={online ? 'green' : 'red'} />
          </View>

          {notice ? (
            <View style={styles.warnBox}>
              <AlertTriangle size={14} color={colors.amber} />
              <Text style={styles.warnText}>{notice}</Text>
            </View>
          ) : null}
          {error ? (
            <View style={styles.warnBox}>
              <AlertTriangle size={14} color={colors.red} />
              <Text style={[styles.warnText, { color: colors.red }]}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.sheetSectionHead}>
            <Text style={styles.sheetSectionTitle}>选择端口</Text>
            <PressableScale
              onPress={() => setReloadTick((n) => n + 1)}
              style={styles.refreshChip}
            >
              <RefreshCw size={12} color={colors.green} />
              <Text style={styles.refreshChipText}>刷新端口</Text>
            </PressableScale>
          </View>
          {ports.length ? (
            <View style={styles.portGrid}>
              {ports.map(({ index, port }) => {
                const st = W.portStatusLabel(port.status)
                const active = selectedPort === index
                const checking = portChecking === index
                return (
                  <PressableScale
                    key={index}
                    onPress={() => void selectPort(index, st.available)}
                    disabled={!st.available || Boolean(portChecking) || starting}
                    style={[
                      styles.portChip,
                      active && styles.portChipActive,
                      !st.available && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={[styles.portName, active && { color: colors.onAccent }]}>
                      {port.portName || `${index} 号`}
                    </Text>
                    <Text
                      style={[
                        styles.portState,
                        active && { color: colors.onAccent, opacity: 0.85 },
                        st.tone === 'red' && { color: colors.red },
                        st.tone === 'amber' && { color: colors.amber },
                      ]}
                    >
                      {checking ? '检查中' : st.label}
                    </Text>
                  </PressableScale>
                )
              })}
            </View>
          ) : (
            <Text style={styles.sheetHintText}>暂无端口信息，请点击刷新端口重试。</Text>
          )}
          {portMessage ? <Text style={styles.sheetError}>{portMessage}</Text> : null}
          <Text style={styles.sheetHintText}>
            端口状态实时刷新；如需充电请先选一个空闲端口。
          </Text>

          <View style={styles.sheetSectionHead}>
            <Text style={styles.sheetSectionTitle}>选择套餐</Text>
            {balance !== null ? (
              <Text style={styles.sheetBalanceText}>
                余额 ¥{balance.toFixed(2)}
                {balanceEnough === false ? ' · 可能需要支付' : ''}
              </Text>
            ) : null}
          </View>
          {packages.length ? (
            <>
              {packages.map((pkg) => {
                const id = String(pkg.id ?? '')
                const active = selectedPkgId === id
                const isTypedCustom =
                  pkg.id === 'customPackage' && !pkg.fromCustomPrice
                const pkgUnit = W.customPackageUnit(pkg, usesCustomValue)
                const pkgKind = W.customPackageKind(pkgUnit)
                const price = Number(pkg.price ?? pkg.payAmount ?? 0)
                const shownPrice = isTypedCustom
                  ? active
                    ? customDisplayValue
                    : '自定义'
                  : `¥${price.toFixed(2)}`
                return (
                  <PressableScale
                    key={id}
                    onPress={() => {
                      setSelectedPkgId(id)
                    }}
                    style={[styles.pkgRow, active && styles.pkgRowActive]}
                  >
                    <View style={[styles.pkgRadio, active && styles.pkgRadioActive]}>
                      {active ? <Check size={11} color={colors.onAccent} /> : null}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.pkgName} numberOfLines={1}>
                        {isTypedCustom
                          ? pkgKind === 'money'
                            ? '自定义金额'
                            : pkg.name || '自定义时长'
                          : pkg.name || `${pkg.time ?? ''}分钟`}
                      </Text>
                      <Text style={styles.pkgSub} numberOfLines={1}>
                        {isTypedCustom
                          ? pkgKind === 'money'
                            ? '输入本次充电金额（元），不充值到钱包'
                            : '输入本次充电时长（10–720 分钟）'
                          : pkg.minFee
                            ? `最低消费 ¥${Number(pkg.minFee).toFixed(2)}`
                            : '充满自动结束，按实际时长计费'}
                      </Text>
                    </View>
                    <Text style={styles.pkgPrice}>{shownPrice}</Text>
                  </PressableScale>
                )
              })}
              {selectedTypedCustom && customKind ? (
                <View style={styles.customAmountBox}>
                  <Text style={styles.customAmountLabel}>
                    {customKind === 'money'
                      ? '自定义充电金额（元）'
                      : `自定义充电时长（${customUnit}）`}
                  </Text>
                  <View style={styles.customAmountInputWrap}>
                    {customKind === 'money' ? (
                      <Text style={styles.customAmountPrefix}>¥</Text>
                    ) : (
                      <Clock size={16} color={colors.green} style={{ marginRight: 7 }} />
                    )}
                    <TextInput
                      value={customAmount}
                      onChangeText={(text) =>
                        setCustomAmount(
                          customKind === 'money'
                            ? cleanAmountText(text)
                            : customKind === 'hours'
                              ? cleanDecimalText(text)
                              : cleanIntegerText(text),
                        )
                      }
                      placeholder={
                        customKind === 'money'
                          ? '请输入本次充电金额（元）'
                          : customKind === 'hours'
                            ? '请输入时长（10–720 分钟）'
                            : '请输入 10–720 分钟'
                      }
                      placeholderTextColor={colors.subtle}
                      keyboardType={
                        customKind === 'minutes' ? 'number-pad' : 'decimal-pad'
                      }
                      style={styles.customAmountInput}
                    />
                    {customKind !== 'money' ? (
                      <Text style={styles.customAmountSuffix}>{customUnit}</Text>
                    ) : null}
                  </View>
                  {customAmount.trim() && !validCustomInput ? (
                    <Text style={styles.sheetError}>
                      {customKind === 'money'
                        ? '请输入大于 0 的金额。'
                        : customKind === 'hours'
                          ? '请输入 10–720 分钟之间的时长（按小时换算）。'
                          : '请输入 10–720 分钟之间的时长。'}
                    </Text>
                  ) : null}
                  <Text style={styles.sheetHintText}>
                    {customKind === 'money'
                      ? '输入的是本次充电金额（元），不是充电时长；仅本次充电生效，不会充值到钱包。'
                      : customKind === 'hours'
                        ? '按小时输入，会自动换算为分钟（可选 10–720 分钟），仅本次充电生效。'
                        : '请输入 10–720 分钟的自定义时长，仅本次充电生效。'}
                  </Text>
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.sheetHintText}>该设备暂未配置可用套餐。</Text>
          )}
          {priceDesc ? (
            <View style={styles.priceDescBox}>
              <Text style={styles.priceDescText} numberOfLines={4}>
                {priceDesc}
              </Text>
            </View>
          ) : null}

          <View style={styles.sheetSectionHead}>
            <Text style={styles.sheetSectionTitle}>支付方式</Text>
            {balance !== null ? (
              <Text style={styles.sheetBalanceText}>钱包余额 ¥{balance.toFixed(2)}</Text>
            ) : null}
          </View>
          <View style={styles.payMethodList}>
            <PressableScale
              onPress={() => setPayMethod('campus')}
              disabled={starting}
              style={[
                styles.payMethodRow,
                effectivePayMethod === 'campus' && styles.payMethodRowActive,
              ]}
            >
              <View style={[styles.payMethodIcon, { backgroundColor: colors.indigoSoft }]}>
                <CreditCard size={16} color={colors.indigo} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.payMethodName}>校园卡支付</Text>
                <Text style={styles.payMethodSub} numberOfLines={1}>
                  优先使用一卡通支付
                </Text>
              </View>
              <View
                style={[
                  styles.pkgRadio,
                  effectivePayMethod === 'campus' && styles.pkgRadioActive,
                ]}
              >
                {effectivePayMethod === 'campus' ? <Check size={11} color={colors.onAccent} /> : null}
              </View>
            </PressableScale>
            <PressableScale
              onPress={() => {
                if (walletAllowed) setPayMethod('wallet')
              }}
              disabled={!walletAllowed || starting}
              style={[
                styles.payMethodRow,
                effectivePayMethod === 'wallet' && styles.payMethodRowActive,
                !walletAllowed && { opacity: 0.5 },
              ]}
            >
              <View style={[styles.payMethodIcon, { backgroundColor: colors.greenSoft }]}>
                <Wallet size={16} color={colors.green} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.payMethodName}>钱包余额</Text>
                <Text style={styles.payMethodSub} numberOfLines={1}>
                  {balance === null
                    ? '暂未查询到余额'
                    : walletAllowed
                      ? `当前余额 ¥${balance.toFixed(2)}，足够本次支付`
                      : `当前余额 ¥${balance.toFixed(2)}，不足本次支付`}
                </Text>
              </View>
              <View
                style={[
                  styles.pkgRadio,
                  effectivePayMethod === 'wallet' && styles.pkgRadioActive,
                ]}
              >
                {effectivePayMethod === 'wallet' ? <Check size={11} color={colors.onAccent} /> : null}
              </View>
            </PressableScale>
          </View>

          <PressableScale
            onPress={start}
            disabled={starting || !selectedPort || !selectedPkg || Boolean(notice)}
            style={[
              styles.startBtn,
              (starting || !selectedPort || !selectedPkg || Boolean(notice)) && { opacity: 0.45 },
            ]}
          >
            {starting ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Zap size={16} color={colors.onAccent} fill={colors.onAccent} />
            )}
            <Text style={styles.startBtnText}>
              {starting
                ? '正在启动…'
                : notice
                  ? '请先处理未结束的订单'
                  : !selectedPort
                    ? '请选择空闲端口'
                    : !selectedPkg
                      ? '请选择套餐'
                      : !validSelectedPrice
                        ? selectedTypedCustom && customKind !== 'money'
                          ? '请输入 10–720 分钟'
                          : '请输入充电金额'
                        : selectedTypedCustom
                          ? effectivePayMethod === 'campus'
                            ? `校园卡支付并启动 · ${customDisplayValue}`
                            : `余额支付并充电 · ${customDisplayValue}`
                          : effectivePayMethod === 'campus'
                            ? `校园卡支付并启动 · ¥${fixedPrice.toFixed(2)}`
                            : `余额支付并充电 · ¥${fixedPrice.toFixed(2)}`}
            </Text>
          </PressableScale>
          <Text style={styles.startNote}>
            校园卡支付会跳转到校园卡支付页，建议优先选择「一卡通支付」；若「工商银行卡支付」提示 SA010031（未设置回佣计算方式），请返回改用「一卡通支付」或「钱包余额」。钱包余额足够时可在本页直接启动。{'\n'}
            当前查询、启动与停止使用「湖工后勤生活服务」接口。
          </Text>
        </>
      )}
    </Sheet>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    heroEmbedded: { marginTop: 10, marginHorizontal: 0, paddingTop: 12, borderRadius: 20 },
    heroEmbeddedLabel: { color: '#fff', fontSize: 14, fontWeight: '800' },
    hero: {
      marginHorizontal: 12,
      paddingHorizontal: 16,
      paddingBottom: 18,
      borderRadius: 26,
      boxShadow: '0px 10px 18px rgba(0,0,0,0.24)',
    },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    heroTitle: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: 0.3 },
    heroScopePill: {
      paddingHorizontal: 7,
      height: 21,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.34)',
    },
    heroScopeText: { color: '#fff', fontSize: 9, fontWeight: '700' },
    heroSub: { marginTop: 4, color: 'rgba(255,255,255,0.82)', fontSize: 10 },
    heroButton: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    heroSwitchBtn: {
      height: 36,
      paddingHorizontal: 10,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.34)',
    },
    heroSwitchText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
    balanceClip: { overflow: 'hidden' },
    balanceMeasure: { position: 'absolute', left: 0, right: 0, top: 0 },
    balanceBox: {
      marginTop: 15,
      padding: 13,
      borderRadius: 18,
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    balanceHeadRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    balanceBoxLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 9.5 },
    rechargePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 26,
      paddingHorizontal: 10,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.22)',
    },
    rechargePillText: { color: '#fff', fontSize: 9.5, fontWeight: '800' },
    balanceBoxValue: { marginTop: 2, color: '#fff', fontSize: 28, fontWeight: '800' },
    spendRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginTop: 12,
      paddingTop: 11,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: 'rgba(255,255,255,0.24)',
    },
    spendLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 9.5 },
    spendValue: { marginTop: 2, color: '#fff', fontSize: 19, fontWeight: '800' },
    spendHint: { color: 'rgba(255,255,255,0.66)', fontSize: 8.5, marginBottom: 3 },
    heroStats: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
    heroStat: { flex: 1, alignItems: 'center' },
    heroStatLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 8.5 },
    heroStatValue: { marginTop: 2, color: '#fff', fontSize: 13, fontWeight: '800' },
    heroDivider: { width: StyleSheet.hairlineWidth, height: 20, backgroundColor: 'rgba(255,255,255,0.3)' },
    body: { marginTop: 10, paddingHorizontal: 14 },
    embeddedHeroWrap: { marginTop: 10, marginHorizontal: 14 },
    embeddedOverview: { borderRadius: 20 },
    embeddedOverviewContent: { paddingHorizontal: 13, paddingVertical: 11 },
    embeddedTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    embeddedTitleGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
    embeddedOverviewIcon: {
      width: 34,
      height: 34,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    embeddedTitle: { fontFamily: 'serif', fontSize: 16, lineHeight: 20, fontWeight: '700' },
    embeddedSub: { marginTop: 1, fontFamily: 'sans-serif', fontSize: 10.5 },
    embeddedSwitch: {
      height: 32,
      paddingHorizontal: 9,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      flexShrink: 0,
    },
    embeddedSwitchText: { fontFamily: 'sans-serif-medium', fontSize: 10.5, fontWeight: '700' },
    embeddedIconBtn: {
      width: 32,
      height: 32,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    embeddedWalletRow: {
      marginTop: 10,
      paddingTop: 9,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 12,
    },
    embeddedStatLabel: { fontFamily: 'sans-serif-medium', fontSize: 9.5, fontWeight: '600' },
    embeddedBalance: { marginTop: 2, fontFamily: 'sans-serif-medium', fontSize: 22, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
    embeddedSpend: { marginTop: 2, fontFamily: 'sans-serif-medium', fontSize: 14, lineHeight: 19, fontWeight: '700', fontVariant: ['tabular-nums'] },
    loginCard: { marginTop: 12, borderRadius: 22 },
    loginCardContent: { padding: 18, alignItems: 'center' },
    loginIcon: {
      width: 46,
      height: 46,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    loginTitle: { marginTop: 10, color: colors.text, fontFamily: 'serif', fontSize: 17, fontWeight: '700' },
    loginText: {
      marginTop: 6,
      color: colors.muted,
      fontFamily: 'sans-serif',
      fontSize: 11.5,
      lineHeight: 17,
      textAlign: 'center',
    },
    loginBtn: {
      marginTop: 14,
      height: 44,
      paddingHorizontal: 22,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
      boxShadow: '0px 6px 14px rgba(0,0,0,0.16)',
    },
    loginBtnText: { color: colors.onAccent, fontSize: 12.5, fontWeight: '800' },
    guideLink: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 10,
      backgroundColor: colors.indigoSoft,
    },
    guideLinkText: { color: colors.indigo, fontSize: 10.5, fontWeight: '700' },
    actionRow: { marginTop: 12 },
    scanBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      padding: 14,
      borderRadius: 19,
      backgroundColor: colors.indigo,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassHighlight,
      boxShadow: '0px 10px 22px rgba(0,0,0,0.18)',
    },
    scanBtnIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.onAccent + '26',
    },
    scanBtnTitle: { color: colors.onAccent, fontSize: 15, fontWeight: '800' },
    scanBtnSub: { marginTop: 2, color: colors.onAccent, opacity: 0.78, fontSize: 9.5 },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.amber + '22',
    },
    warnText: { flex: 1, color: colors.amber, fontSize: 10, lineHeight: 15 },
    activeCard: {
      marginBottom: 10,
      padding: 14,
      borderRadius: 19,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.green + '33',
    },
    activeMetricsRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
    },
    activeMetric: {
      flex: 1,
      minWidth: 0,
      padding: 10,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
    },
    activeMetricPrimary: {
      backgroundColor: colors.greenSoft,
    },
    activeMetricLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    activeMetricLabel: {
      color: colors.muted,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    activeMetricValue: {
      marginTop: 6,
      color: colors.text,
      fontSize: 17,
      fontFamily: 'sans-serif-medium',
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    activeMetricUnit: {
      marginTop: 1,
      color: colors.subtle,
      fontSize: 8.5,
      fontFamily: 'sans-serif-medium',
    },
    activeSummaryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 10,
    },
    activeSummaryItem: {
      width: '48%',
      flexGrow: 1,
      paddingVertical: 7,
      paddingHorizontal: 9,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
    },
    activeSummaryLabel: {
      color: colors.subtle,
      fontSize: 8.5,
      fontFamily: 'sans-serif-medium',
    },
    activeSummaryValue: {
      marginTop: 2,
      color: colors.text,
      fontSize: 11,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    chartCard: {
      marginTop: 12,
      padding: 11,
      borderRadius: 15,
      backgroundColor: colors.surfaceAlt,
    },
    chartHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    chartTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    chartTitle: {
      color: colors.text,
      fontSize: 11.5,
      fontFamily: 'serif',
      fontWeight: '800',
    },
    chartLive: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    chartLiveDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.green,
    },
    chartLiveText: {
      color: colors.subtle,
      fontSize: 8.5,
      fontFamily: 'sans-serif',
    },
    chartStateText: {
      marginTop: 16,
      marginBottom: 12,
      color: colors.subtle,
      fontSize: 10,
      fontFamily: 'sans-serif',
      textAlign: 'center',
    },
    chartNote: {
      marginTop: 6,
      color: colors.subtle,
      fontSize: 8.5,
      fontFamily: 'sans-serif-medium',
      lineHeight: 13,
    },
    activeHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    activeIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    activeTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    activeSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    activeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 11,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    activeMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 },
    activeMetaText: { color: colors.subtle, fontSize: 9 },
    stopBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 34,
      paddingHorizontal: 13,
      borderRadius: 11,
      backgroundColor: colors.redSoft,
    },
    stopBtnText: { color: colors.red, fontSize: 10.5, fontWeight: '800' },
    emptyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      padding: 16,
      borderRadius: 17,
      backgroundColor: colors.surface,
    },
    emptyText: { color: colors.subtle, fontSize: 10.5 },
    listCard: {
      borderRadius: 18,
      paddingHorizontal: 13,
      backgroundColor: colors.surface,
    },
    stationCard: {
      marginBottom: 9,
      padding: 13,
      borderRadius: 18,
      backgroundColor: colors.surface,
    },
    stationHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stationIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    stationTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    stationSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    stationFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingTop: 9,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    stationMeta: { color: colors.muted, fontSize: 10 },
    stationGo: { flexDirection: 'row', alignItems: 'center', gap: 1 },
    stationGoText: { color: colors.green, fontSize: 10.5, fontWeight: '800' },
    listSwitch: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 8,
    },
    listSwitchItem: {
      paddingHorizontal: 13,
      height: 30,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    listSwitchItemActive: { backgroundColor: colors.green },
    listSwitchText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
    listSwitchTextActive: { color: '#fff' },
    recordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    recordIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    recordTitle: { color: colors.text, fontSize: 11.5, fontWeight: '700' },
    recordSub: { marginTop: 2, color: colors.subtle, fontSize: 9 },
    recordAmount: { color: colors.text, fontSize: 12, fontWeight: '800' },
    recordBalance: { marginTop: 2, color: colors.subtle, fontSize: 8.5 },
    moreBtn: {
      alignSelf: 'center',
      marginTop: 9,
      paddingHorizontal: 16,
      height: 34,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    moreBtnText: { color: colors.green, fontSize: 10.5, fontWeight: '800' },
    completedCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      marginTop: 10,
      padding: 13,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.green + '33',
    },
    completedIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    completedTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    completedSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    completedAmount: { marginTop: 3, color: colors.green, fontSize: 14, fontWeight: '800' },
    completedClose: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    detailHero: {
      alignItems: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: colors.greenSoft,
    },
    detailHeroLabel: { color: colors.muted, fontSize: 10, fontWeight: '600' },
    detailHeroValue: { marginTop: 3, color: colors.green, fontSize: 26, fontWeight: '800' },
    detailHeroSub: { marginTop: 3, color: colors.muted, fontSize: 10 },
    detailLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 12,
    },
    detailLoadingText: { color: colors.subtle, fontSize: 10.5 },
    detailBox: {
      marginTop: 10,
      paddingHorizontal: 13,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
    },
    detailRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 14,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    detailLabel: { color: colors.muted, fontSize: 10.5 },
    detailValue: {
      flex: 1,
      textAlign: 'right',
      color: colors.text,
      fontSize: 10.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    boundRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    boundChargeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      height: 30,
      paddingHorizontal: 10,
      borderRadius: 10,
      backgroundColor: colors.indigo,
    },
    boundChargeText: { color: colors.onAccent, fontSize: 10, fontWeight: '800' },
    boundUnbindBtn: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.redSoft,
    },
    logoutLink: { marginTop: 14, alignItems: 'center', paddingVertical: 8 },
    logoutLinkText: { color: colors.muted, fontSize: 10.5, fontWeight: '600' },
    loadingBlock: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 18,
    },
    loadingText: { color: colors.muted, fontSize: 10.5 },
    noteCard: {
      marginTop: 14,
      padding: 13,
      borderRadius: 17,
      backgroundColor: colors.surface,
    },
    noteTitle: { color: colors.text, fontSize: 11, fontWeight: '800' },
    noteText: { marginTop: 5, color: colors.subtle, fontSize: 9, lineHeight: 15 },
    sheetLabel: {
      marginBottom: 6,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    tokenLabelRow: {
      marginBottom: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    pasteChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 28,
      paddingHorizontal: 9,
      borderRadius: 9,
      backgroundColor: colors.greenSoft,
    },
    pasteChipText: { color: colors.green, fontSize: 9.5, fontWeight: '700' },
    tokenTools: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 10,
    },
    toolButton: {
      flex: 1,
      height: 38,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      borderRadius: 12,
      backgroundColor: colors.greenSoft,
    },
    toolButtonText: { color: colors.green, fontSize: 10.5, fontWeight: '700' },
    tokenInput: {
      minHeight: 92,
      padding: 11,
      borderRadius: 13,
      color: colors.text,
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      textAlignVertical: 'top',
      backgroundColor: colors.surfaceAlt,
    },
    sheetError: { marginTop: 7, color: colors.red, fontSize: 9.5, lineHeight: 14 },
    tokenHelp: { marginTop: 10, marginBottom: 4, color: colors.subtle, fontSize: 8.5, lineHeight: 14 },
    sheetLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 32,
    },
    deviceInfoBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 11,
      borderRadius: 15,
      backgroundColor: colors.surfaceAlt,
    },
    deviceInfoIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    deviceInfoTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    deviceInfoSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    sheetSectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 14,
      marginBottom: 8,
    },
    sheetSectionTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
    sheetBalanceText: { color: colors.muted, fontSize: 9.5, fontWeight: '600' },
    refreshChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      height: 28,
      borderRadius: 9,
      backgroundColor: colors.greenSoft,
    },
    refreshChipText: { color: colors.green, fontSize: 9.5, fontWeight: '700' },
    portGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    portChip: {
      width: '18%',
      minWidth: 58,
      flexGrow: 1,
      paddingVertical: 9,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    portChipActive: {
      backgroundColor: colors.indigo,
      borderColor: colors.indigo,
    },
    portName: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    portState: { marginTop: 2, color: colors.muted, fontSize: 8.5, fontWeight: '600' },
    sheetHintText: { marginTop: 4, color: colors.subtle, fontSize: 9, lineHeight: 14 },
    pkgRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 11,
      marginBottom: 8,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    pkgRowActive: { borderColor: colors.green, backgroundColor: colors.greenSoft },
    pkgRadio: {
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
    pkgRadioActive: { backgroundColor: colors.indigo, borderColor: colors.indigo },
    pkgName: { color: colors.text, fontSize: 12, fontWeight: '800' },
    pkgSub: { marginTop: 2, color: colors.subtle, fontSize: 9 },
    pkgPrice: { color: colors.green, fontSize: 14, fontWeight: '800' },
    payMethodList: { gap: 8, marginBottom: 2 },
    payMethodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    payMethodRowActive: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
    payMethodIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    payMethodName: { color: colors.text, fontSize: 12, fontWeight: '800' },
    payMethodSub: { marginTop: 2, color: colors.subtle, fontSize: 9 },
    customAmountBox: {
      marginTop: 2,
      marginBottom: 8,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.line,
    },
    customAmountLabel: {
      color: colors.text,
      fontSize: 10.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
      marginBottom: 7,
    },
    customAmountInputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 46,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: colors.surface,
    },
    customAmountPrefix: {
      color: colors.text,
      fontSize: 17,
      fontFamily: 'sans-serif',
      fontWeight: '800',
      marginRight: 7,
    },
    customAmountSuffix: {
      color: colors.muted,
      fontSize: 12,
      fontFamily: 'sans-serif',
      fontWeight: '700',
      marginLeft: 6,
    },
    customAmountInput: {
      flex: 1,
      height: '100%',
      color: colors.text,
      fontSize: 16,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    priceDescBox: {
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.surfaceAlt,
      marginBottom: 4,
    },
    priceDescText: { color: colors.muted, fontSize: 9, lineHeight: 14 },
    startBtn: {
      marginTop: 12,
      height: 48,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.indigo,
      boxShadow: '0px 8px 18px rgba(0,0,0,0.18)',
    },
    startBtnText: { color: colors.onAccent, fontSize: 13.5, fontWeight: '800' },
    startNote: {
      marginTop: 9,
      marginBottom: 4,
      color: colors.subtle,
      fontSize: 8.5,
      fontFamily: 'sans-serif-medium',
      lineHeight: 14,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

export default memo(ChargeScreen)

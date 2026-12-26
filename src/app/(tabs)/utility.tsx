import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Droplets,
  GlassWater,
  Lightbulb,
  Link2,
  MoreVertical,
  Plus,
  Play,
  ReceiptText,
  RefreshCw,
  ScanLine,
  ShowerHead,
  Snowflake,
  Square,
  Timer,
  Unlink,
  Wallet,
  Zap,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import { Life798Panel } from '../../components/Life798Panel'
import { FluidPopover, type FluidPopoverAnchor } from '../../components/FluidPopover'
import { PressableScale } from '../../components/PressableScale'
import { GlassSurface, PaperTabs } from '../../components/PaperUI'
import {
  SectionHeader,
  Segmented,
  Sheet,
} from '../../components/ui'
import { useTheme } from '../../state/ThemeProvider'
import {
  SLOT_META,
  useUtility,
  type BoundDevice,
  type UtilitySlot,
} from '../../state/UtilityProvider'
import * as H from '../../services/hbeu'
import {
  fetchAllQzhqBills,
  type QzhqBill,
} from '../../services/qzhq'
import type { ThemeColors } from '../../theme'
import * as EM from '../../utils/elecMeters'
import { friendlyError } from '../../utils/errors'
import { setScanHandler } from '../../utils/scanEvents'

type UtilityTab = 'shower' | 'bath' | 'drink' | 'elec'
type BillKind = 'shower' | 'dispenser' | 'elec'

const SUPPLY_SLOTS = [
  { label: '早', time: '6:30–9:30', start: 6 * 60 + 30, end: 9 * 60 + 30 },
  { label: '午', time: '11:30–13:30', start: 11 * 60 + 30, end: 13 * 60 + 30 },
  { label: '晚', time: '17:00–23:00', start: 17 * 60, end: 23 * 60 },
]

function isSupplyNow(slot: (typeof SUPPLY_SLOTS)[number]): boolean {
  const now = new Date()
  const minutes = now.getHours() * 60 + now.getMinutes()
  return minutes >= slot.start && minutes <= slot.end
}

function isDispenserSupplyNow(): boolean {
  const hour = new Date().getHours()
  return hour >= 6 || hour === 0
}

function formatTime(iso?: string): string {
  if (!iso) return ''
  return iso.length >= 16 ? iso.slice(5, 16) : iso
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

function formatDateTime(iso?: string): string {
  if (!iso) return ''
  return iso.length >= 16 ? iso.slice(0, 16) : iso
}

function maskPhone(phone?: string): string {
  if (!phone) return ''
  return phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : phone
}

function openWeb(url: string, title: string) {
  router.push({ pathname: '/webview', params: { url, title } })
}

function SpinningRefresh({ size = 16, color = '#fff' }: { size?: number; color?: string }) {
  const [spin] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 850,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [spin])
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <RefreshCw size={size} color={color} />
    </Animated.View>
  )
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h} 小时 ${m} 分 ${s} 秒`
  if (m > 0) return `${m} 分 ${s} 秒`
  return `${s} 秒`
}

export function UtilityScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const {
    qzhq,
    hbeu,
    card,
    elec,
    room,
    bills,
    billsLoading,
    lastResult,
    clearLastResult,
    refreshAllStatuses,
    refreshBills,
    refreshCard,
    refreshElec,
    bindDevice,
    provider,
    setProvider,
    life798,
    life798Wallet,
    life798Stats,
    refreshLife798,
  } = useUtility()
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<UtilityTab>('shower')
  const [qzhqSheet, setQzhqSheet] = useState(false)
  const [providerSheet, setProviderSheet] = useState(false)
  const [providerAnchor, setProviderAnchor] = useState<FluidPopoverAnchor | null>(null)
  const providerBtnRef = useRef<ComponentRef<typeof Pressable>>(null)
  const [menuSlot, setMenuSlot] = useState<UtilitySlot | null>(null)
  const [menuVisible, setMenuVisible] = useState(false)
  const [billKind, setBillKind] = useState<BillKind>('shower')
  const [billSheetOpen, setBillSheetOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [, setPulse] = useState(0)

  const isLife798 = provider === 'life798'
  const effectiveTab: UtilityTab = isLife798
    ? tab === 'shower'
      ? 'bath'
      : tab
    : tab === 'bath'
      ? 'shower'
      : tab

  const todaySpendQzhq = useMemo(() => {
    const now = new Date()
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    return bills.reduce((sum, bill) => {
      const day = String(bill.dealDate ?? '').replace(/\//g, '-').slice(0, 10)
      if (day !== key) return sum
      return sum + Number(bill.xfMoney ?? bill.upMoney ?? 0)
    }, 0)
  }, [bills])

  const refreshAll = useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      const tasks: Promise<unknown>[] = []
      if (provider === 'life798') {
        tasks.push(refreshLife798())
      } else {
        tasks.push(refreshAllStatuses(), refreshBills())
      }
      if (hbeu) tasks.push(refreshCard(), refreshElec())
      await Promise.allSettled(tasks)
    } finally {
      setRefreshing(false)
    }
  }, [
    hbeu,
    provider,
    refreshAllStatuses,
    refreshBills,
    refreshCard,
    refreshElec,
    refreshLife798,
    refreshing,
  ])

  const openBills = useCallback((kind: BillKind) => {
    setBillKind(kind)
    setBillSheetOpen(true)
  }, [])

  const openProviderPopover = useCallback(() => {
    providerBtnRef.current?.measureInWindow((x, y, width, height) => {
      setProviderAnchor({ x, y, width, height })
      setProviderSheet(true)
    })
  }, [])

  const chooseProvider = useCallback(
    (next: 'qzhq' | 'life798') => {
      setProviderSheet(false)
      if (next === provider) return
      void setProvider(next)
      setTab((current) => {
        if (next === 'life798') return current === 'shower' ? 'bath' : current
        return current === 'bath' ? 'shower' : current
      })
    },
    [provider, setProvider],
  )

  // 页面聚焦时轮询设备状态；首轮刷新延后到切页动画结束，避免抢帧
  useFocusEffect(
    useCallback(() => {
      if (provider === 'life798') return undefined
      if (!qzhq) return undefined
      let timer: ReturnType<typeof setInterval> | null = null
      const startTimer = setTimeout(() => {
        void refreshAllStatuses()
        void refreshBills()
        setPulse((n) => n + 1)
        timer = setInterval(() => {
          void refreshAllStatuses()
        }, 7000)
      }, 250)
      return () => {
        clearTimeout(startTimer)
        if (timer) clearInterval(timer)
      }
    }, [provider, qzhq, refreshAllStatuses, refreshBills]),
  )

  // 慧生活798 的控水扣费实际走一卡通（798 自己的钱包常年 ¥0.00），
  // 所以登录了一卡通时顶部余额直接联动显示一卡通余额，没登录再退回 798 钱包。
  const cardReady = Boolean(hbeu && card)
  const balanceLabel = isLife798 ? (cardReady ? '一卡通余额' : '钱包余额') : '一卡通余额'
  const balanceValue = isLife798
    ? cardReady
      ? `¥${card!.balance.toFixed(2)}`
      : life798
        ? life798Wallet
          ? `¥${life798Wallet.balance.toFixed(2)}`
          : '--'
        : '未登录'
    : card
      ? `¥${card.balance.toFixed(2)}`
      : hbeu
        ? '--'
        : '未登录'
  const todaySpendValue = isLife798
    ? !life798
      ? '未登录'
      : life798Stats
        ? `¥${life798Stats.today.toFixed(2)}`
        : '--'
    : !qzhq
      ? '未登录'
      : billsLoading && !bills.length
        ? '--'
        : `¥${todaySpendQzhq.toFixed(2)}`
  const elecValue = elec
    ? `${elec.surplus.toFixed(1)} 度`
    : !hbeu
      ? '未登录'
      : room.room
        ? '--'
        : '未选房间'
  const scanToBind = useCallback(
    (slot: UtilitySlot) => {
      if (!qzhq) {
        setQzhqSheet(true)
        return
      }
      setScanHandler((text) => {
        void (async () => {
          try {
            const bound = await bindDevice(slot, text)
            void refreshAllStatuses()
            appAlert('绑定成功', `${bound.name}\n${bound.location}`)
          } catch (err) {
            appAlert('绑定失败', friendlyError(err, '请确认扫到的是趣智水表/饮水机二维码。'))
          }
        })()
      })
      router.push({
        pathname: '/scan',
        params: {
          title: `绑定${SLOT_META[slot].title}`,
          hint: '扫描水表 / 饮水机上的设备二维码',
        },
      })
    },
    [bindDevice, refreshAllStatuses, qzhq],
  )

  const chargeUrl = hbeu
    ? `https://hghxyx.hbeu.edu.cn/charge-app/?name=pays&id=429&token=${encodeURIComponent(hbeu.access_token)}`
    : 'https://hghxyx.hbeu.edu.cn/charge-app/?name=pays&id=429'
  const tabOptions: { value: UtilityTab; label: string }[] = isLife798
    ? [
        { value: 'bath', label: '洗浴' },
        { value: 'drink', label: '饮水' },
        { value: 'elec', label: '电费' },
      ]
    : [
        { value: 'shower', label: '宿舍用水' },
        { value: 'drink', label: '饮用水' },
        { value: 'elec', label: '电费' },
      ]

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
                    <Droplets size={16} color={colors.indigo} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.embeddedOverviewTitle, { color: colors.text }]}>
                      水电概览
                    </Text>
                    <Text style={[styles.embeddedOverviewSub, { color: colors.muted }]}>
                      {isLife798 ? '慧生活798' : '趣智热水'}
                    </Text>
                  </View>
                </View>
                <PressableScale
                  ref={providerBtnRef}
                  onPress={openProviderPopover}
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.embeddedSwitch,
                    { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <ArrowLeftRight size={12} color={colors.indigo} />
                  <Text style={[styles.embeddedSwitchText, { color: colors.indigo }]}>
                    {isLife798 ? '慧生活798' : '趣智热水'}
                  </Text>
                  <ChevronDown size={11} color={colors.indigo} />
                </PressableScale>
                <PressableScale
                  scaleTo={0.88}
                  onPress={() => void refreshAll()}
                  style={[
                    styles.embeddedIconBtn,
                    { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                  ]}
                  accessibilityLabel="刷新水电信息"
                >
                  {refreshing ? (
                    <SpinningRefresh size={15} color={colors.indigo} />
                  ) : (
                    <RefreshCw size={15} color={colors.indigo} />
                  )}
                </PressableScale>
              </View>

              <View style={[styles.embeddedStats, { borderTopColor: colors.line }]}>
                <View style={styles.embeddedStat}>
                  <Text style={[styles.embeddedStatLabel, { color: colors.muted }]}>
                    {balanceLabel}
                  </Text>
                  <Text
                    style={[styles.embeddedStatValue, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {balanceValue}
                  </Text>
                </View>
                <View style={[styles.embeddedDivider, { backgroundColor: colors.line }]} />
                <View style={styles.embeddedStat}>
                  <Text style={[styles.embeddedStatLabel, { color: colors.muted }]}>今日消费</Text>
                  <Text
                    style={[styles.embeddedStatValue, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {todaySpendValue}
                  </Text>
                </View>
                <View style={[styles.embeddedDivider, { backgroundColor: colors.line }]} />
                <View style={styles.embeddedStat}>
                  <Text style={[styles.embeddedStatLabel, { color: colors.muted }]}>宿舍电量</Text>
                  <Text
                    style={[styles.embeddedStatValue, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {elecValue}
                  </Text>
                </View>
              </View>
            </GlassSurface>
          </View>
        ) : (
        <LinearGradient
          colors={colors.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { marginTop: insets.top + 8, paddingTop: 15 }]}
        >
          <View style={styles.heroTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.heroTitleRow}>
                <Text style={styles.heroTitle}>水电中心</Text>
              </View>
            </View>
            <PressableScale
              ref={providerBtnRef}
              onPress={openProviderPopover}
              style={styles.providerSwitchBtn}
              hitSlop={6}
            >
              <ArrowLeftRight size={12} color="#fff" />
              <Text style={styles.providerSwitchText}>
                {isLife798 ? '慧生活798' : '趣智热水'}
              </Text>
              <ChevronDown size={11} color="#fff" />
            </PressableScale>
            <PressableScale
              onPress={() => void refreshAll()}
              style={styles.heroButton}
              hitSlop={6}
            >
              {refreshing ? (
                <SpinningRefresh size={16} color="#fff" />
              ) : (
                <RefreshCw size={16} color="#fff" />
              )}
            </PressableScale>
          </View>

          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>{balanceLabel}</Text>
              <Text style={styles.heroStatValue} numberOfLines={1}>
                {balanceValue}
              </Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>今日消费</Text>
              <Text style={styles.heroStatValue} numberOfLines={1}>
                {todaySpendValue}
              </Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>宿舍电量</Text>
              <Text style={styles.heroStatValue} numberOfLines={1}>
                {elecValue}
              </Text>
            </View>
          </View>
        </LinearGradient>
        )}

        <View style={[styles.body, embedded && { marginTop: 8 }]}>
          {embedded ? (
            <PaperTabs
              options={tabOptions}
              value={effectiveTab}
              onChange={setTab}
              style={{ marginBottom: 10 }}
            />
          ) : (
            <Segmented<UtilityTab>
              options={
                isLife798
                  ? [
                      { value: 'bath' as UtilityTab, label: '洗浴', icon: ShowerHead },
                      { value: 'drink' as UtilityTab, label: '饮水', icon: GlassWater },
                      { value: 'elec' as UtilityTab, label: '电费', icon: Zap },
                    ]
                  : [
                      { value: 'shower' as UtilityTab, label: '宿舍用水', icon: ShowerHead },
                      { value: 'drink' as UtilityTab, label: '饮用水', icon: GlassWater },
                      { value: 'elec' as UtilityTab, label: '电费', icon: Zap },
                    ]
              }
              value={effectiveTab}
              onChange={setTab}
            />
          )}

          {!isLife798 && effectiveTab === 'shower' ? (
            <WaterPanel
              slot="shower"
              onMenu={() => { setMenuSlot('shower'); setMenuVisible(true) }}
              onScan={() => scanToBind('shower')}
              onNeedLogin={() => setQzhqSheet(true)}
              onOpenBills={() => openBills('shower')}
            />
          ) : null}

          {!isLife798 && effectiveTab === 'drink' ? (
            <View>
              <View style={styles.drinkRow}>
                <WaterMiniCard
                  slot="left"
                  onMenu={() => { setMenuSlot('left'); setMenuVisible(true) }}
                  onScan={() => scanToBind('left')}
                  onNeedLogin={() => setQzhqSheet(true)}
                />
                <WaterMiniCard
                  slot="right"
                  onMenu={() => { setMenuSlot('right'); setMenuVisible(true) }}
                  onScan={() => scanToBind('right')}
                  onNeedLogin={() => setQzhqSheet(true)}
                />
              </View>
              <View style={styles.supplyNote}>
                <Timer size={13} color={colors.sky} />
                <Text style={styles.supplyNoteText}>
                  直饮水供应时间 06:00–24:00，预扣费 ¥1.00。饮水机二维码固定在机身上，扫一次即可绑定到 1 号或 2 号。{'\n'}
                  <Text style={{ color: isDispenserSupplyNow() ? colors.green : colors.amber, fontWeight: '700' }}>
                    {isDispenserSupplyNow() ? '当前处于供水时段' : '当前不在供水时段'}
                  </Text>
                </Text>
              </View>
              <TotalSpend kind="dispenser" />
              <WaterExtras
                filter="dispenser"
                onOpenBills={() => openBills('dispenser')}
              />
            </View>
          ) : null}

          {isLife798 && (effectiveTab === 'bath' || effectiveTab === 'drink') ? (
            <Life798Panel kind={effectiveTab} />
          ) : null}

          {effectiveTab === 'elec' ? (
            <ElecPanel
              chargeUrl={chargeUrl}
              onOpenCharge={() => {
                if (!hbeu) {
                  router.push({ pathname: '/hbeu-login', params: { next: 'onecard' } })
                  return
                }
                openWeb(chargeUrl, '电费缴纳')
              }}
              onLogin={() => router.push({ pathname: '/hbeu-login', params: { next: 'onecard' } })}
            />
          ) : null}

          {!isLife798 && effectiveTab === 'shower' ? (
            <View style={{ marginTop: 12 }}>
              <WaterExtras
                filter="shower"
                onOpenBills={() => openBills('shower')}
              />
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* 趣智登录 / 账号 */}
      <QzhqSheet visible={qzhqSheet} onClose={() => setQzhqSheet(false)} />

      {/* 切换用水服务 · 按钮原地流体气泡 */}
      <FluidPopover
        visible={providerSheet}
        anchor={providerAnchor}
        options={[
          {
            id: 'qzhq',
            title: '趣智热水',
            subtitle: '知行公寓 · 宿舍用水 / 饮用水 / 电费',
            icon: <ShowerHead size={17} color={colors.green} />,
            iconBg: colors.greenSoft,
            selected: provider === 'qzhq',
          },
          {
            id: 'life798',
            title: '慧生活798',
            subtitle: '洗浴 / 饮水设备 · 钱包与消费 · 电费全校通用',
            icon: <GlassWater size={17} color={colors.indigo} />,
            iconBg: colors.indigoSoft,
            selected: provider === 'life798',
          },
        ]}
        onSelect={(id) => chooseProvider(id as 'qzhq' | 'life798')}
        onClose={() => setProviderSheet(false)}
      />

      {/* 设备管理 */}
      <DeviceManageSheet
        slot={menuSlot}
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        onScan={(slot) => {
          setMenuVisible(false)
          scanToBind(slot)
        }}
      />

      {/* 全部账单 */}
      <AllBillsSheet
        visible={billSheetOpen}
        kind={billKind}
        onClose={() => setBillSheetOpen(false)}
      />

      {/* 本次用水结果 */}
      <Sheet
        visible={Boolean(lastResult)}
        onClose={() => {
          clearLastResult()
        }}
        title="本次结算"
        subtitle={lastResult ? `${SLOT_META[lastResult.slot].title} · 已关闭` : ''}
      >
        {lastResult ? (
          <View style={{ alignItems: 'center', paddingVertical: 12 }}>
            <View style={styles.resultIcon}>
              <CheckCircle2 size={30} color={colors.green} />
            </View>
            <Text style={styles.resultLabel}>本次消费</Text>
            <Text style={styles.resultAmount}>¥{lastResult.amount.toFixed(2)}</Text>
            <Text style={styles.resultSub}>
              使用时长 {formatDuration(lastResult.durationSeconds)}
            </Text>
            <Text style={styles.resultSub}>
              {lastResult.fishTime ? `开始时间 ${lastResult.fishTime}` : '已自动从一卡通扣费'}
            </Text>
            <Text style={styles.resultNote}>
              趣智为先用后付，费用会记录到一卡通消费账单中，可在「一卡通校园服务」核对。
            </Text>
            <PressableScale
              onPress={() => {
                clearLastResult()
              }}
              style={styles.resultButton}
            >
              <Text style={styles.resultButtonText}>完成</Text>
            </PressableScale>
          </View>
        ) : null}
      </Sheet>
    </View>
  )
}

function SupplyTimes() {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.supplyCard}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Timer size={14} color={colors.sky} />
        <Text style={styles.supplyTitle}>宿舍淋浴供水时段</Text>
      </View>
      <View style={styles.supplyChips}>
        {SUPPLY_SLOTS.map((slot) => {
          const active = isSupplyNow(slot)
          return (
            <View
              key={slot.label}
              style={[styles.supplyChip, active && { backgroundColor: colors.greenSoft }]}
            >
              <Text style={[styles.supplyChipLabel, active && { color: colors.green }]}>
                {slot.label}
              </Text>
              <Text style={[styles.supplyChipTime, active && { color: colors.green }]}>
                {slot.time}
              </Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}

function useSlotActions(slot: UtilitySlot, onNeedLogin: () => void) {
  const { qzhq, devices, active, startWater, stopWater } = useUtility()
  const [busy, setBusy] = useState(false)
  const meta = SLOT_META[slot]
  const act = active[slot]

  const start = () => {
    if (!qzhq) {
      onNeedLogin()
      return
    }
    const device = devices[slot]
    if (!device || busy) return
    setBusy(true)
    void startWater(slot)
      .catch((err) =>
        appAlert('开启失败', friendlyError(err, '设备暂不可用，请稍后再试。')),
      )
      .finally(() => setBusy(false))
  }

  const stop = () => {
    appAlert(`停止${meta.title}`, '停止后将结束订单并结算本次费用。', [
      { text: '取消', style: 'cancel' },
      {
        text: '停止',
        style: 'destructive',
        onPress: () => {
          setBusy(true)
          void stopWater(slot)
            .catch((err) =>
              appAlert('关闭失败', friendlyError(err, '请稍后重试或刷新设备状态。')),
            )
            .finally(() => setBusy(false))
        },
      },
    ])
  }

  return { busy, act, start, stop }
}

function WaterPanel({
  slot,
  onMenu,
  onScan,
  onNeedLogin,
  onOpenBills,
}: {
  slot: UtilitySlot
  onMenu: () => void
  onScan: () => void
  onNeedLogin: () => void
  onOpenBills: () => void
}) {
  const {
    qzhq,
    qzhqError,
    devices,
    statuses,
  } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const meta = SLOT_META[slot]
  const device = devices[slot]
  const status = statuses[slot]
  const { busy, act, start, stop } = useSlotActions(slot, onNeedLogin)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!act) return undefined
    const fire = () => setTick(Date.now())
    const first = setTimeout(fire, 0)
    const timer = setInterval(fire, 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [act])

  const pill = device
    ? devicePill(act?.phase, status?.state, status?.message)
    : { label: '未绑定', dot: '#B3AB9B' }
  const isWorking = act && act.phase !== 'stopping'
  const elapsed = act ? tick - act.startedAt : 0

  return (
    <View>
      <GlassSurface
        style={styles.deviceCard}
        contentStyle={styles.deviceCardContent}
        intensity={26}
      >
        <View style={styles.deviceTopRow}>
          <View style={styles.deviceIconWrap}>
            <ShowerHead size={22} color={colors.indigo} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.deviceTitle} numberOfLines={1}>
              {device?.name ?? meta.title}
            </Text>
            <Text style={styles.deviceSub} numberOfLines={1}>
              {device ? device.location : '还没有绑定热水表，点击下方按钮扫码绑定'}
            </Text>
          </View>
          {device ? (
            <PressableScale onPress={onMenu} style={styles.deviceMenuBtn} hitSlop={8}>
              <MoreVertical size={18} color={colors.muted} />
            </PressableScale>
          ) : null}
        </View>

        <View style={styles.devicePillRow}>
          <View style={styles.devicePill}>
            <View style={[styles.devicePillDot, { backgroundColor: pill.dot }]} />
            <Text style={styles.devicePillText}>{pill.label}</Text>
          </View>
          <Text style={styles.deviceRate}>预扣费 ¥{meta.rate.toFixed(2)}</Text>
          {device ? (
            <Text style={styles.deviceSn} numberOfLines={1}>
              SN {device.snCode.slice(-6)}
            </Text>
          ) : null}
        </View>

        {isWorking ? (
          <View style={styles.activeBox}>
            <Text style={styles.activeLabel}>
              {act.phase === 'starting' ? '正在开启设备…' : act.phase === 'stopping' ? '正在关闭并结算…' : '正在出水中'}
            </Text>
            <Text style={styles.activeTimer}>{formatClock(elapsed)}</Text>
            <Text style={styles.activeHint}>预扣费 ¥{meta.rate.toFixed(2)} · 停止后按实际用量从一卡通扣费</Text>
            <PressableScale
              onPress={stop}
              disabled={busy || act.phase === 'starting' || act.phase === 'stopping'}
              style={[
                styles.stopButton,
                (busy || act.phase === 'starting' || act.phase === 'stopping') && { opacity: 0.65 },
              ]}
            >
              {busy || act.phase === 'stopping' ? (
                <ActivityIndicator size="small" color={colors.red} />
              ) : (
                <Square size={15} color={colors.red} fill={colors.red} />
              )}
              <Text style={styles.stopButtonText}>
                {act.phase === 'stopping' ? '正在关闭…' : '停止用水'}
              </Text>
            </PressableScale>
          </View>
        ) : (
          <View style={styles.deviceActionRow}>
            <PressableScale
              onPress={
                !device
                  ? onScan
                  : !qzhq
                    ? onNeedLogin
                    : status?.state === 'busy'
                      ? () => undefined
                      : start
              }
              disabled={Boolean(device && qzhq && status?.state === 'busy') || busy || Boolean(act)}
              style={({ pressed }) => [
                styles.mainButton,
                (status?.state === 'busy' || busy || Boolean(act)) && { opacity: 0.7 },
                pressed && { opacity: 0.86 },
              ]}
            >
              {busy || act?.phase === 'starting' ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : device ? (
                <Play size={17} color={colors.onAccent} fill={colors.onAccent} />
              ) : (
                <ScanLine size={17} color={colors.onAccent} />
              )}
              <Text style={styles.mainButtonText}>
                {!device
                  ? '扫码绑定热水表'
                  : !qzhq
                    ? '登录后开始用水'
                    : status?.state === 'busy'
                      ? '他人使用中，请稍候'
                      : '开始用水'}
              </Text>
            </PressableScale>
          </View>
        )}

        {device && !isWorking && status?.message && status.state !== 'idle' ? (
          <Text style={styles.deviceNotice}>{status.message}</Text>
        ) : null}
      </GlassSurface>

      <SupplyTimes />

      {qzhqError ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={colors.amber} />
          <Text style={styles.warnText}>{qzhqError}</Text>
          <PressableScale onPress={onNeedLogin}>
            <Text style={styles.warnAction}>重新登录</Text>
          </PressableScale>
        </View>
      ) : null}

      {!qzhq ? (
        <PressableScale onPress={onNeedLogin} style={styles.loginStrip}>
          <Droplets size={15} color={colors.sky} />
          <Text style={styles.loginStripText}>未登录趣智后勤热水，点此用手机号验证码登录</Text>
          <ChevronRight size={15} color={colors.subtle} />
        </PressableScale>
      ) : null}

      <TotalSpend kind="shower" />
    </View>
  )
}

function WaterMiniCard({
  slot,
  onMenu,
  onScan,
  onNeedLogin,
}: {
  slot: UtilitySlot
  onMenu: () => void
  onScan: () => void
  onNeedLogin: () => void
}) {
  const { qzhq, devices, statuses } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const meta = SLOT_META[slot]
  const device = devices[slot]
  const status = statuses[slot]
  const { busy, act, start, stop } = useSlotActions(slot, onNeedLogin)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!act) return undefined
    const fire = () => setTick(Date.now())
    const first = setTimeout(fire, 0)
    const timer = setInterval(fire, 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [act])

  const pill = device
    ? devicePill(act?.phase, status?.state, status?.message)
    : { label: '未绑定', dot: 'rgba(255,255,255,0.65)' }
  const isWorking = act && act.phase !== 'stopping'
  const elapsed = act ? tick - act.startedAt : 0

  return (
    <GlassSurface style={styles.miniCard} contentStyle={styles.miniCardContent} intensity={22}>
      <View style={styles.miniHead}>
        <View style={styles.miniTitleRow}>
          <View style={styles.miniIcon}>
            <GlassWater size={17} color={colors.indigo} />
          </View>
          <Text style={styles.miniTitle} numberOfLines={1}>
            {device?.customName || meta.short}
          </Text>
          {device ? (
            <PressableScale onPress={onMenu} hitSlop={8}>
              <MoreVertical size={16} color={colors.muted} />
            </PressableScale>
          ) : null}
        </View>
        <View style={styles.miniPillRow}>
          <View style={styles.devicePill}>
            <View style={[styles.devicePillDot, { backgroundColor: pill.dot }]} />
            <Text style={styles.devicePillText}>{pill.label}</Text>
          </View>
        </View>
        <Text style={styles.miniDeviceName} numberOfLines={1}>
          {device
            ? device.customName
              ? `${meta.short} · ${device.room || device.name}`
              : device.room || device.name
            : '未绑定设备'}
        </Text>
        <Text style={styles.miniDeviceSub} numberOfLines={1}>
          {device ? device.location.split(' · ').slice(0, 2).join(' · ') : '扫码绑定这台饮水机'}
        </Text>
      </View>

      <View style={styles.miniBody}>
        {isWorking ? (
          <>
            <Text style={styles.miniTimer}>{formatClock(elapsed)}</Text>
            <Text style={styles.miniStateText}>
              {act.phase === 'starting' ? '正在开启…' : act.phase === 'stopping' ? '正在关闭…' : '接水中'}
            </Text>
            <PressableScale
              onPress={stop}
              disabled={busy || act.phase !== 'running'}
              style={[
                styles.miniStopBtn,
                (busy || act.phase !== 'running') && { opacity: 0.6 },
              ]}
            >
              {busy || act.phase === 'stopping' ? (
                <ActivityIndicator size="small" color={colors.red} />
              ) : (
                <Square size={12} color={colors.red} fill={colors.red} />
              )}
              <Text style={styles.miniStopText}>停止</Text>
            </PressableScale>
          </>
        ) : (
          <>
            <Text style={styles.miniRate}>
              预扣费 <Text style={{ color: colors.text, fontWeight: '800' }}>¥{meta.rate.toFixed(2)}</Text>
            </Text>
            <PressableScale
              onPress={
                !device
                  ? onScan
                  : !qzhq
                    ? onNeedLogin
                    : status?.state === 'busy'
                      ? () => undefined
                      : start
              }
              disabled={Boolean(device && qzhq && status?.state === 'busy') || busy || Boolean(act)}
              style={[
                styles.miniMainBtn,
                (status?.state === 'busy' || busy) && { opacity: 0.65 },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : !device ? (
                <ScanLine size={14} color={colors.onAccent} />
              ) : (
                <Play size={14} color={colors.onAccent} fill={colors.onAccent} />
              )}
              <Text style={styles.miniMainText}>
                {!device
                  ? '扫码绑定'
                  : !qzhq
                    ? '登录使用'
                    : status?.state === 'busy'
                      ? '他人使用中'
                      : '开始接水'}
              </Text>
            </PressableScale>
          </>
        )}
      </View>
    </GlassSurface>
  )
}

function devicePill(
  phase: 'starting' | 'running' | 'stopping' | undefined,
  state: 'idle' | 'busy' | 'mine' | 'offline' | 'unknown' | undefined,
  message?: string,
): { label: string; dot: string } {
  if (phase === 'starting') return { label: '正在开启', dot: '#C9974E' }
  if (phase === 'stopping') return { label: '正在关闭', dot: '#C9974E' }
  if (phase === 'running') return { label: '正在使用', dot: '#5D8E76' }
  if (state === 'idle') return { label: '空闲', dot: '#5D8E76' }
  if (state === 'busy') return { label: '他人使用中', dot: '#B88245' }
  if (state === 'mine') return { label: '使用中', dot: '#5D8E76' }
  if (state === 'offline') return { label: '离线 / 不可用', dot: '#B85C4F' }
  if (state === 'unknown') return { label: message ? '查询异常' : '查询中', dot: '#B3AB9B' }
  return { label: '查询中', dot: '#B3AB9B' }
}

function billText(bill: QzhqBill): string {
  return `${bill.consumeType ?? ''} ${bill.opName ?? ''} ${bill.description ?? ''}`
}

function isDispenserBill(bill: QzhqBill): boolean {
  return /开水|饮水|直饮/.test(billText(bill))
}

function isShowerBill(bill: QzhqBill): boolean {
  const text = billText(bill)
  if (/开水|饮水|直饮/.test(text) && !/热水|澡堂|淋浴/.test(text)) return false
  return /热水|澡堂|淋浴/.test(text)
}

function TotalSpend({ kind }: { kind: 'shower' | 'dispenser' | 'elec' }) {
  const { qzhq, hbeu, bills, orders } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const isElec = kind === 'elec'
  const filtered = isElec
    ? orders.filter((order) => Number(order.status) === 1)
    : bills.filter((bill) => (kind === 'shower' ? isShowerBill(bill) : isDispenserBill(bill)))
  const latestBill = isElec
    ? null
    : [...filtered].sort((a, b) => String((b as QzhqBill).dealDate || '').localeCompare(String((a as QzhqBill).dealDate || '')))[0] as
        | QzhqBill
        | undefined
  const total = filtered.reduce((sum, item) => {
    if (isElec) {
      const order = item as H.ChargeOrder
      return sum + Number(order.actulamt ?? order.tranamt ?? 0)
    }
    const bill = item as QzhqBill
    return sum + Number(bill.xfMoney ?? bill.upMoney ?? 0)
  }, 0)
  const latestAmount = latestBill ? Number(latestBill.xfMoney ?? latestBill.upMoney ?? 0) : 0
  const logged = isElec ? Boolean(hbeu) : Boolean(qzhq)
  const accent = isElec ? colors.amber : kind === 'shower' ? colors.green : colors.sky
  const title = isElec ? '当前项目总消费' : '当前项目最近消费'
  const value = isElec
    ? logged
      ? `¥${total.toFixed(2)}`
      : '--'
    : logged && latestBill
      ? `¥${latestAmount.toFixed(2)}`
      : '--'
  const sub = isElec
    ? logged
      ? `按已支付充值累计 · ${filtered.length} 笔`
      : '登录一卡通校园服务后统计'
    : logged
      ? latestBill
        ? `${formatDateTime(latestBill.dealDate)} · ${latestBill.opName || latestBill.areaName || '消费'}`
        : '暂无消费记录'
      : '登录趣智账号后查看'

  return (
    <View style={styles.totalCard}>
      <View style={[styles.totalIcon, { backgroundColor: accent + '1f' }]}>
        {isElec ? (
          <Zap size={19} color={accent} />
        ) : kind === 'shower' ? (
          <ShowerHead size={19} color={accent} />
        ) : (
          <GlassWater size={19} color={accent} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.totalLabel}>{title}</Text>
        <Text style={styles.totalValue}>{value}</Text>
        <Text style={styles.totalSub}>{sub}</Text>
      </View>
      <View style={[styles.totalBadge, { backgroundColor: accent + '14' }]}>
        <Text style={[styles.totalBadgeText, { color: accent }]}>
          {isElec ? '累计充值' : '最近消费'}
        </Text>
      </View>
    </View>
  )
}
function WaterExtras({
  filter,
  onOpenBills,
}: {
  filter: 'shower' | 'dispenser'
  onOpenBills?: () => void
}) {
  const { hbeu, bills } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const recent = bills.filter((b) => (filter === 'shower' ? isShowerBill(b) : isDispenserBill(b)))
  return (
    <View>
      {!hbeu ? (
        <PressableScale
          onPress={() => router.push({ pathname: '/hbeu-login', params: { next: 'onecard' } })}
          style={[styles.loginStrip, { marginTop: 12 }]}
        >
          <Wallet size={15} color={colors.indigo} />
          <Text style={styles.loginStripText}>
            登录一卡通校园服务可查看一卡通余额、消费记录与电费
          </Text>
          <ChevronRight size={15} color={colors.subtle} />
        </PressableScale>
      ) : null}
      {recent.length > 0 ? (
        <View>
          <SectionHeader
            title={filter === 'shower' ? '近期热水账单' : '近期饮水账单'}
            action="全部"
            onAction={onOpenBills}
          />
          <View style={styles.listCard}>
            {recent.slice(0, 4).map((bill, index) => (
              <View
                key={`${bill.dealDate}-${index}`}
                style={[styles.billRow, index === Math.min(recent.length, 4) - 1 && { borderBottomWidth: 0 }]}
              >
                <View style={[styles.billIcon, { backgroundColor: colors.skySoft }]}>
                  {filter === 'shower' ? (
                    <ReceiptText size={15} color={colors.sky} />
                  ) : (
                    <GlassWater size={15} color={colors.sky} />
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.billTitle} numberOfLines={1}>
                    {bill.opName || (filter === 'shower' ? '用水' : '饮水')} · {bill.areaName || bill.description || ''}
                  </Text>
                  <Text style={styles.billSub}>{formatTime(bill.dealDate)}</Text>
                </View>
                <Text style={styles.billAmount}>¥{Number(bill.xfMoney ?? bill.upMoney ?? 0).toFixed(2)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : filter === 'dispenser' ? (
        <View>
          <SectionHeader title="近期饮水账单" action="全部" onAction={onOpenBills} />
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>暂无饮水消费记录</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

function ElecMeterGlyph({
  kind,
  color,
  size = 13,
}: {
  kind: EM.ElecMeterKind
  color: string
  size?: number
}) {
  if (kind === 'ac') return <Snowflake size={size} color={color} />
  if (kind === 'light') return <Lightbulb size={size} color={color} />
  return <Zap size={size} color={color} />
}

function ElecPanel({
  chargeUrl,
  onOpenCharge,
  onLogin,
}: {
  chargeUrl: string
  onOpenCharge: () => void
  onLogin: () => void
}) {
  const {
    hbeu,
    elec,
    elecLoading,
    elecError,
    orders,
    room,
    chargeUser,
    refreshElec,
    elecMeters,
    activeElecId,
    elecDataById,
    elecErrorsById,
    selectElecMeter,
    removeElecMeter,
  } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [roomSheet, setRoomSheet] = useState(false)
  const [pickerMode, setPickerMode] = useState<'replace' | 'add'>('replace')
  const [showAllOrders, setShowAllOrders] = useState(false)
  const visibleOrders = showAllOrders ? orders : orders.slice(0, 4)
  const activeMeter = elecMeters.find((meter) => meter.id === activeElecId) ?? elecMeters[0] ?? null
  const openPicker = (mode: 'replace' | 'add') => {
    setPickerMode(mode)
    setRoomSheet(true)
  }
  const confirmRemoveMeter = (meter: EM.ElecMeter) => {
    appAlert(
      '删除电表',
      `确认删除「${meter.label} · ${meter.loudongName || meter.roomName}」吗？删除后可以重新添加。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            void removeElecMeter(meter.id)
          },
        },
      ],
    )
  }

  if (!hbeu) {
    return (
      <View>
        <View style={styles.elecLoginCard}>
          <View style={styles.elecLoginIcon}>
            <Zap size={26} color={colors.amber} />
          </View>
          <Text style={styles.elecLoginTitle}>登录后查看宿舍电费</Text>
          <Text style={styles.elecLoginText}>
            使用学校统一身份认证登录一卡通校园服务，即可查看剩余电量、总示数、用电情况与充值记录，并直接充值。
          </Text>
          {room.room ? (
            <View style={styles.elecRoomPreview}>
              <Building2 size={14} color={colors.muted} />
              <Text style={styles.elecRoomPreviewText}>
                {[room.xiaoquName, room.loudongName, room.roomName].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ) : null}
          <PressableScale onPress={onLogin} style={styles.elecLoginBtn}>
            <Text style={styles.elecLoginBtnText}>登录一卡通校园服务</Text>
          </PressableScale>
        </View>
        <TotalSpend kind="elec" />
      </View>
    )
  }

  if (!room.room) {
    return (
      <View>
        <View style={styles.elecLoginCard}>
          <View style={styles.elecLoginIcon}>
            <Building2 size={26} color={colors.amber} />
          </View>
          <Text style={styles.elecLoginTitle}>先选择电费房间</Text>
          <Text style={styles.elecLoginText}>
            选择所在校区、楼栋和房间后，即可查看剩余电量、用电情况与充值记录，并直接充值。
          </Text>
          <PressableScale onPress={() => openPicker(elecMeters.length ? 'replace' : 'add')} style={styles.elecLoginBtn}>
            <Text style={styles.elecLoginBtnText}>选择房间</Text>
          </PressableScale>
          <RoomPickerSheet
            visible={roomSheet}
            mode={pickerMode}
            onClose={() => setRoomSheet(false)}
          />
        </View>
        <TotalSpend kind="elec" />
      </View>
    )
  }

  const usedRatio = EM.calcElecUsedRatio(elec)
  const lowBalance = EM.isLowElec(elec)

  return (
    <View>
      {/* 多电表切换条：空调 + 照明等分表宿舍在这里切换；只有一块表时显示「添加第二块表」 */}
      {elecMeters.length ? (
        <View style={styles.meterBlock}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.meterStrip}
          >
            {elecMeters.map((meter) => {
              const reading = elecDataById[meter.id]
              const failed = Boolean(elecErrorsById[meter.id])
              const isActive = meter.id === (activeMeter?.id ?? '')
              const low = EM.isLowElec(reading)
              const tint = low ? colors.red : isActive ? colors.amber : colors.muted
              return (
                <PressableScale
                  key={meter.id}
                  scaleTo={0.96}
                  onPress={() => void selectElecMeter(meter.id)}
                  onLongPress={() => {
                    if (elecMeters.length > 1) confirmRemoveMeter(meter)
                  }}
                  style={[
                    styles.meterChip,
                    {
                      borderColor: isActive ? colors.amber : colors.line,
                      backgroundColor: isActive ? colors.amber + '14' : colors.surface,
                    },
                  ]}
                >
                  <View style={styles.meterChipTop}>
                    <ElecMeterGlyph kind={meter.kind} color={tint} />
                    <Text
                      style={[styles.meterChipLabel, { color: isActive ? colors.text : colors.muted }]}
                      numberOfLines={1}
                    >
                      {meter.label}
                    </Text>
                  </View>
                  <Text
                    style={[styles.meterChipValue, { color: low ? colors.red : colors.text }]}
                    numberOfLines={1}
                  >
                    {reading ? `${reading.surplus.toFixed(1)} 度` : failed ? '查询失败' : '--'}
                  </Text>
                  <Text style={styles.meterChipSub} numberOfLines={1}>
                    {meter.loudongName || meter.roomName}
                  </Text>
                </PressableScale>
              )
            })}
            {elecMeters.length < EM.MAX_ELEC_METERS ? (
              <PressableScale
                scaleTo={0.96}
                onPress={() => openPicker('add')}
                style={[styles.meterAddChip, { borderColor: colors.line }]}
              >
                <Plus size={15} color={colors.amber} />
                <Text style={styles.meterAddText}>
                  {elecMeters.length === 1 ? '添加第二块表' : '添加电表'}
                </Text>
                <Text style={styles.meterAddSub}>空调 / 照明</Text>
              </PressableScale>
            ) : null}
          </ScrollView>
          {elecMeters.length > 1 ? (
            <Text style={styles.meterHint}>点电表切换 · 长按删除</Text>
          ) : null}
        </View>
      ) : null}

      <GlassSurface
        style={styles.elecCard}
        contentStyle={styles.elecCardContent}
        intensity={26}
      >
        <View style={styles.elecHead}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.elecLabel}>
                {activeMeter ? `${activeMeter.label} · 剩余电量` : '剩余电量'}
              </Text>
              {lowBalance ? (
                <View style={styles.lowBadge}>
                  <Text style={styles.lowBadgeText}>电量偏低</Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
              <Text style={styles.elecValue}>
                {elec ? elec.surplus.toFixed(2) : elecLoading ? '--' : '--'}
              </Text>
              <Text style={styles.elecUnit}>度</Text>
            </View>
            <Text style={styles.elecRoom}>
              {[room.xiaoquName, room.loudongName, room.roomName].filter(Boolean).join(' · ')}
              {chargeUser?.name ? ` · ${String(chargeUser.name)}` : ''}
            </Text>
          </View>
          <PressableScale onPress={() => void refreshElec()} style={styles.elecRefresh} hitSlop={8}>
            {elecLoading ? (
              <ActivityIndicator size="small" color={colors.indigo} />
            ) : (
              <RefreshCw size={16} color={colors.indigo} />
            )}
          </PressableScale>
        </View>

        <View style={styles.elecProgressWrap}>
          <View style={styles.elecProgressTrack}>
            <View style={[styles.elecProgressBar, { width: `${Math.round(usedRatio * 100)}%` }]} />
          </View>
          <View style={styles.elecProgressLabels}>
            <Text style={styles.elecProgressText}>
              已用 {elec ? elec.usedAmp.toFixed(2) : '--'} 度
            </Text>
            <Text style={styles.elecProgressText}>
              总示数 {elec ? elec.totalAmp.toFixed(2) : '--'} 度
            </Text>
          </View>
        </View>

        <View style={styles.elecStatRow}>
          <View style={styles.elecStat}>
            <Text style={styles.elecStatLabel}>本次抄表</Text>
            <Text style={styles.elecStatValue}>
              {elec ? `${elec.surplus.toFixed(2)} 度` : '--'}
            </Text>
          </View>
          <View style={styles.elecStatDivider} />
          <View style={styles.elecStat}>
            <Text style={styles.elecStatLabel}>更新时间</Text>
            <Text style={styles.elecStatValue}>
              {elec
                ? new Date(elec.updatedAt).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '--'}
            </Text>
          </View>
          <View style={styles.elecStatDivider} />
          <View style={styles.elecStat}>
            <Text style={styles.elecStatLabel}>房间</Text>
            <Text style={styles.elecStatValue}>{room.roomName}</Text>
          </View>
        </View>
      </GlassSurface>

      {elecError ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={colors.amber} />
          <Text style={styles.warnText}>{elecError}</Text>
          <PressableScale onPress={() => void refreshElec()}>
            <Text style={styles.warnAction}>重试</Text>
          </PressableScale>
        </View>
      ) : null}

      <View style={styles.elecActions}>
        <PressableScale onPress={onOpenCharge} style={styles.elecPayBtn}>
          <Wallet size={16} color="#fff" />
          <Text style={styles.elecPayText}>去充值</Text>
        </PressableScale>
        <PressableScale onPress={() => openPicker('replace')} style={styles.elecRoomBtn}>
          <Building2 size={16} color={colors.amber} />
          <Text style={styles.elecRoomBtnText}>切换房间</Text>
        </PressableScale>
      </View>

      <View style={styles.elecPayNote}>
        <Text style={styles.elecPayNoteText}>
          充值将打开一卡通校园服务缴费大厅（已自动登录），支持一卡通支付；充值结果以页面显示为准。
        </Text>
      </View>

      <TotalSpend kind="elec" />

      <SectionHeader
        title="电费充值记录"
        action={orders.length > 4 ? (showAllOrders ? '收起' : '查看更多') : undefined}
        onAction={orders.length > 4 ? () => setShowAllOrders((v) => !v) : undefined}
      />
      {orders.length ? (
        <View style={styles.listCard}>
          {visibleOrders.map((order, index) => (
            <View
              key={`${order.orderid}-${index}`}
              style={[styles.billRow, index === visibleOrders.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={[styles.billIcon, { backgroundColor: colors.amber + '22' }]}>
                <Zap size={15} color="#d97706" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.billTitle} numberOfLines={1}>
                  电费充值 · {order.abstracts || room.roomName || '电费'}
                </Text>
                <Text style={styles.billSub}>
                  {formatTime(order.successdate || order.commitdate)}
                  {order.paycard ? ` · 卡号 ${order.paycard}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.billAmount}>
                  ¥{Number(order.actulamt ?? order.tranamt ?? 0).toFixed(2)}
                </Text>
                <Text
                  style={[
                    styles.orderStatus,
                    { color: order.status === 1 ? colors.green : colors.amber },
                  ]}
                >
                  {order.status === 1 ? '已支付' : '未完成'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>暂无电费充值记录</Text>
        </View>
      )}

      <RoomPickerSheet
        visible={roomSheet}
        mode={pickerMode}
        onClose={() => setRoomSheet(false)}
      />
    </View>
  )
}

function AllBillsSheet({
  visible,
  kind,
  onClose,
}: {
  visible: boolean
  kind: BillKind
  onClose: () => void
}) {
  const { qzhq, hbeu, bills, orders, elecLoading, room, refreshElec } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [allBills, setAllBills] = useState<QzhqBill[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isElec = kind === 'elec'
  const waterLabel = kind === 'shower' ? '热水' : '饮水'

  const loadWaterBills = useCallback(async () => {
    if (!qzhq) {
      setAllBills([])
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const list = await fetchAllQzhqBills(qzhq)
      setAllBills(list)
    } catch (err) {
      setError(friendlyError(err, '账单加载失败，请点击刷新重试。'))
      setAllBills(bills)
    } finally {
      setLoading(false)
    }
  }, [qzhq, bills])

  useEffect(() => {
    if (!visible || isElec) return undefined
    const timer = setTimeout(() => {
      void loadWaterBills()
    }, 0)
    return () => clearTimeout(timer)
  }, [visible, isElec, loadWaterBills])

  useEffect(() => {
    if (!visible || !isElec || !hbeu) return undefined
    const timer = setTimeout(() => {
      void refreshElec()
    }, 0)
    return () => clearTimeout(timer)
  }, [visible, isElec, hbeu, refreshElec])

  const waterBills = allBills.filter((bill) =>
    kind === 'shower' ? isShowerBill(bill) : isDispenserBill(bill),
  )
  const title = isElec ? '全部电费充值记录' : `全部${waterLabel}账单`
  const subtitle = isElec
    ? elecLoading && !orders.length
      ? '正在加载充值记录…'
      : `共 ${orders.length} 笔充值记录`
    : loading && !allBills.length
      ? '正在加载全部账单…'
      : `共 ${waterBills.length} 笔消费记录`

  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <View style={styles.billSheetBar}>
        <Text style={styles.billSheetCount}>
          {isElec
            ? orders.length
              ? `电费充值 · ${orders.length} 笔`
              : '电费充值记录'
            : qzhq
              ? `${waterLabel}消费 · ${waterBills.length} 笔`
              : '未登录趣智账号'}
        </Text>
        {isElec ? (
          <PressableScale
            onPress={() => void refreshElec()}
            disabled={elecLoading}
            style={[styles.billSheetRefresh, elecLoading && { opacity: 0.6 }]}
          >
            {elecLoading ? (
              <ActivityIndicator size="small" color={colors.indigo} />
            ) : (
              <RefreshCw size={12} color={colors.indigo} />
            )}
            <Text style={styles.billSheetRefreshText}>刷新</Text>
          </PressableScale>
        ) : (
          <PressableScale
            onPress={() => void loadWaterBills()}
            disabled={loading || !qzhq}
            style={[
              styles.billSheetRefresh,
              (loading || !qzhq) && { opacity: 0.6 },
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.indigo} />
            ) : (
              <RefreshCw size={12} color={colors.indigo} />
            )}
            <Text style={styles.billSheetRefreshText}>刷新</Text>
          </PressableScale>
        )}
      </View>

      {!isElec && error ? <Text style={styles.smallError}>{error}</Text> : null}

      {isElec ? (
        orders.length ? (
          <View style={styles.listCard}>
            {orders.map((order, index) => (
              <View
                key={`${order.orderid}-${index}`}
                style={[
                  styles.billRow,
                  index === orders.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={[styles.billIcon, { backgroundColor: colors.amber + '22' }]}>
                  <Zap size={15} color="#d97706" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.billTitle} numberOfLines={1}>
                    电费充值 · {order.abstracts || room.roomName || '电费'}
                  </Text>
                  <Text style={styles.billSub}>
                    {formatDateTime(order.successdate || order.commitdate)}
                    {order.paycard ? ` · 卡号 ${order.paycard}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.billAmount}>
                    ¥{Number(order.actulamt ?? order.tranamt ?? 0).toFixed(2)}
                  </Text>
                  <Text
                    style={[
                      styles.orderStatus,
                      { color: order.status === 1 ? colors.green : colors.amber },
                    ]}
                  >
                    {order.status === 1 ? '已支付' : '未完成'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : elecLoading ? (
          <View style={styles.billSheetLoading}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.billSheetLoadingText}>正在加载充值记录…</Text>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>暂无电费充值记录</Text>
          </View>
        )
      ) : loading && !allBills.length ? (
        <View style={styles.billSheetLoading}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.billSheetLoadingText}>正在加载全部账单…</Text>
        </View>
      ) : waterBills.length ? (
        <View style={styles.listCard}>
          {waterBills.map((bill, index) => (
            <View
              key={`${bill.dealDate}-${index}`}
              style={[
                styles.billRow,
                index === waterBills.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View
                style={[
                  styles.billIcon,
                  kind === 'dispenser' && { backgroundColor: colors.skySoft },
                ]}
              >
                {kind === 'shower' ? (
                  <ReceiptText size={15} color={colors.sky} />
                ) : (
                  <GlassWater size={15} color={colors.sky} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.billTitle} numberOfLines={1}>
                  {bill.opName || waterLabel} · {bill.areaName || bill.description || ''}
                </Text>
                <Text style={styles.billSub}>
                  {formatDateTime(bill.dealDate)}
                  {bill.description && bill.areaName ? ` · ${bill.description}` : ''}
                </Text>
              </View>
              <Text style={styles.billAmount}>
                ¥{Number(bill.xfMoney ?? bill.upMoney ?? 0).toFixed(2)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {!qzhq
              ? '请先登录趣智账号后查看账单'
              : error
                ? '账单加载失败，请点击刷新重试'
                : `暂无${waterLabel}消费记录`}
          </Text>
        </View>
      )}
    </Sheet>
  )
}

function RoomPickerSheet({
  visible,
  onClose,
  mode = 'replace',
}: {
  visible: boolean
  onClose: () => void
  mode?: 'replace' | 'add'
}) {
  const { hbeu, room, setRoom, refreshElec, addElecMeter, elecMeters } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [areas, setAreas] = useState<H.ChargeOption[]>([])
  const [buildings, setBuildings] = useState<H.ChargeOption[]>([])
  const [rooms, setRooms] = useState<H.ChargeOption[]>([])
  const [zonePick, setZonePick] = useState<H.ChargeOption | null>(null)
  const [buildingPick, setBuildingPick] = useState<H.ChargeOption | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadStep = useCallback(
    async (
      target: 0 | 1 | 2,
      zone?: H.ChargeOption | null,
      building?: H.ChargeOption | null,
    ) => {
      if (!hbeu) return
      setLoading(true)
      setError(null)
      try {
        if (target === 0) {
          const list = await H.fetchChargeAreas(hbeu)
          setAreas(list)
        } else if (target === 1 && zone) {
          const list = await H.fetchChargeBuildings(hbeu, zone.value)
          setBuildings(list)
        } else if (target === 2 && zone && building) {
          const list = await H.fetchChargeRooms(hbeu, zone.value, building.value)
          setRooms(list)
        }
        setStep(target)
      } catch (err) {
        setError(friendlyError(err, '房间列表获取失败，请稍后重试。'))
      } finally {
        setLoading(false)
      }
    },
    [hbeu],
  )

  useEffect(() => {
    if (!visible || !hbeu) return undefined
    const timer = setTimeout(() => {
      setZonePick(null)
      setBuildingPick(null)
      void loadStep(0)
    }, 0)
    return () => clearTimeout(timer)
  }, [visible, hbeu, loadStep])

  const chooseZone = (item: H.ChargeOption) => {
    setZonePick(item)
    setBuildingPick(null)
    void loadStep(1, item)
  }

  const chooseBuilding = (item: H.ChargeOption) => {
    setBuildingPick(item)
    void loadStep(2, zonePick, item)
  }

  const chooseRoom = async (item: H.ChargeOption) => {
    if (!zonePick || !buildingPick) return
    const nextRoom = {
      xiaoqu: zonePick.value,
      xiaoquName: zonePick.label,
      loudong: buildingPick.value,
      loudongName: buildingPick.label,
      room: item.value,
      roomName: item.label,
    }
    if (mode === 'add') {
      const status = await addElecMeter(nextRoom)
      if (status === 'limit') {
        appAlert(
          '电表数量已达上限',
          `最多同时保存 ${EM.MAX_ELEC_METERS} 块电表，请先长按删除一块再添加。`,
        )
        return
      }
      if (status === 'invalid') {
        setError('房间信息不完整，请重新选择。')
        return
      }
    } else {
      await setRoom(nextRoom)
    }
    onClose()
  }

  const currentList = step === 0 ? areas : step === 1 ? buildings : rooms
  const stepTitle = step === 0 ? '选择校区' : step === 1 ? '选择楼栋' : '选择房间'

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        mode === 'add'
          ? elecMeters.length === 0
            ? '选择电费房间'
            : '添加电表房间'
          : room.room
            ? '切换电费房间'
            : '选择电费房间'
      }
      subtitle={
        mode === 'add'
          ? elecMeters.length === 0
            ? '请选择校区、楼栋和房间'
            : '选择第二块电表（如空调表 / 照明表）所在的房间'
          : room.room
            ? `当前：${room.loudongName} ${room.roomName}`
            : '请选择校区、楼栋和房间'
      }
    >
      <View style={styles.roomStepRow}>
        <Text style={styles.roomStepTitle}>
          {stepTitle}
          {step === 1 && zonePick ? ` · ${zonePick.label}` : ''}
          {step === 2 && buildingPick ? ` · ${buildingPick.label}` : ''}
        </Text>
        {step > 0 ? (
          <PressableScale
            onPress={() => {
              setZonePick(null)
              setBuildingPick(null)
              void loadStep(0)
            }}
            style={styles.roomBack}
          >
            <ChevronLeft size={14} color={colors.indigo} />
            <Text style={styles.roomBackText}>重选</Text>
          </PressableScale>
        ) : null}
      </View>
      {error ? <Text style={styles.smallError}>{error}</Text> : null}
      {loading ? (
        <View style={styles.roomLoading}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.loadingText}>正在读取房间列表…</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
          {currentList.map((item) => (
            <PressableScale
              key={item.value}
              onPress={() =>
                step === 0
                  ? chooseZone(item)
                  : step === 1
                    ? chooseBuilding(item)
                    : void chooseRoom(item)
              }
              style={styles.roomOption}
            >
              <Text style={styles.roomOptionText}>{item.label}</Text>
            </PressableScale>
          ))}
          {!currentList.length && !loading ? (
            <Text style={styles.emptyText}>没有可选项</Text>
          ) : null}
        </View>
      )}
      <PressableScale
        onPress={() => {
          void refreshElec()
          onClose()
        }}
        style={styles.roomCurrentBtn}
      >
        <RefreshCw size={14} color={colors.indigo} />
        <Text style={styles.roomCurrentText}>使用当前房间并刷新</Text>
      </PressableScale>
    </Sheet>
  )
}

function QzhqSheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const { qzhq, qzhqError, sendCode, loginQzhq, logoutQzhq } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    if (!visible || !qzhq?.telPhone) return undefined
    const timer = setTimeout(() => setPhone(qzhq.telPhone), 0)
    return () => clearTimeout(timer)
  }, [visible, qzhq])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  const validPhone = /^1\d{10}$/.test(phone.trim())

  const onSend = async () => {
    if (!validPhone || sending || countdown > 0) return
    setSending(true)
    setError(null)
    setHint(null)
    try {
      await sendCode(phone.trim())
      setCountdown(60)
      setHint('验证码短信已发送，请注意查收（可能有延迟）。')
    } catch (err) {
      setError(friendlyError(err, '验证码发送失败，请稍后重试。'))
    } finally {
      setSending(false)
    }
  }

  const onLogin = async () => {
    if (!validPhone || code.trim().length < 4 || busy) return
    setBusy(true)
    setError(null)
    try {
      await loginQzhq(phone.trim(), code.trim())
      setCode('')
      close()
    } catch (err) {
      setError(friendlyError(err, '验证码错误或已过期，请重新获取。'))
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    setError(null)
    setHint(null)
    onClose()
  }

  if (qzhq) {
    return (
      <Sheet visible={visible} onClose={close} title="趣智后勤热水" subtitle="已登录，可控制热水表与饮水机">
        <View style={styles.accountBox}>
          <View style={styles.accountRow}>
            <Text style={styles.accountLabel}>手机号</Text>
            <Text style={styles.accountValue}>{maskPhone(qzhq.telPhone)}</Text>
          </View>
          <View style={styles.accountRow}>
            <Text style={styles.accountLabel}>姓名</Text>
            <Text style={styles.accountValue}>{qzhq.name || '--'}</Text>
          </View>
          <View style={styles.accountRow}>
            <Text style={styles.accountLabel}>学号</Text>
            <Text style={styles.accountValue}>{qzhq.studentNo || '--'}</Text>
          </View>
          <View style={[styles.accountRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.accountLabel}>项目</Text>
            <Text style={styles.accountValue}>知行公寓一期二期热水直饮水</Text>
          </View>
        </View>
        <PressableScale
          onPress={() =>
            appAlert('退出趣智登录', '退出后无法控制热水表与饮水机，设备绑定仍会保留。', [
              { text: '取消', style: 'cancel' },
              {
                text: '退出',
                style: 'destructive',
                onPress: () => {
                  void logoutQzhq().then(close)
                },
              },
            ])
          }
          style={styles.logoutBtn}
        >
          <Text style={styles.logoutBtnText}>退出趣智登录</Text>
        </PressableScale>
      </Sheet>
    )
  }

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="登录趣智后勤热水"
      subtitle="使用手机号验证码登录，无需微信"
    >
      <Text style={styles.inputLabel}>手机号</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={phone}
          onChangeText={setPhone}
          placeholder="请输入手机号"
          placeholderTextColor={colors.subtle}
          keyboardType="number-pad"
          maxLength={11}
          editable={!busy}
          style={styles.input}
        />
      </View>
      <Text style={styles.inputLabel}>验证码</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder="短信验证码"
          placeholderTextColor={colors.subtle}
          keyboardType="number-pad"
          maxLength={8}
          editable={!busy}
          onSubmitEditing={() => void onLogin()}
          style={styles.input}
        />
        <PressableScale
          onPress={() => void onSend()}
          disabled={!validPhone || sending || countdown > 0}
          style={[
            styles.codeBtn,
            (!validPhone || sending || countdown > 0) && { opacity: 0.5 },
          ]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <Text style={styles.codeBtnText}>
              {countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
            </Text>
          )}
        </PressableScale>
      </View>
      {hint ? <Text style={styles.hintText}>{hint}</Text> : null}
      {error || qzhqError ? (
        <Text style={[styles.smallError, { marginTop: 8 }]}>{error || qzhqError}</Text>
      ) : null}
      <PressableScale
        onPress={() => void onLogin()}
        disabled={!validPhone || code.trim().length < 4 || busy}
        style={[
          styles.loginBtn,
          (!validPhone || code.trim().length < 4 || busy) && { opacity: 0.45 },
        ]}
      >
        {busy ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Text style={styles.loginBtnText}>登录</Text>
        )}
      </PressableScale>
      <Text style={styles.loginNote}>
        登录后即可开启/停止宿舍热水与饮水机，计费与官方小程序一致（先用后付，自动从一卡通扣费）。登录态仅保存在本机。
      </Text>
    </Sheet>
  )
}

function DeviceManageSheet({
  slot,
  visible,
  onClose,
  onScan,
}: {
  slot: UtilitySlot | null
  visible: boolean
  onClose: () => void
  onScan: (slot: UtilitySlot) => void
}) {
  const { devices, unbindDevice, renameDevice } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [nameDraft, setNameDraft] = useState('')
  const [savingName, setSavingName] = useState(false)

  useEffect(() => {
    if (!slot || !visible) return undefined
    const timer = setTimeout(() => {
      setNameDraft(devices[slot]?.customName ?? '')
      setSavingName(false)
    }, 0)
    return () => clearTimeout(timer)
  }, [slot, visible, devices])

  if (!slot) return null
  const meta = SLOT_META[slot]
  const device: BoundDevice | null = devices[slot]
  const displayName = device?.customName || device?.name || meta.title

  const saveName = async () => {
    if (savingName) return
    setSavingName(true)
    try {
      await renameDevice(slot, nameDraft)
    } catch (err) {
      appAlert('保存失败', friendlyError(err, '请稍后重试。'))
    } finally {
      setSavingName(false)
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`${device?.customName || meta.title} · 设备管理`}
    >
      {device && meta.kind === 'dispenser' ? (
        <>
          <Text style={styles.inputLabel}>自定义名称</Text>
          <View style={styles.inputWrap}>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder={`给${meta.short}起个名字，例如：书桌旁`}
              placeholderTextColor={colors.subtle}
              maxLength={16}
              style={styles.input}
            />
            <PressableScale
              onPress={() => void saveName()}
              disabled={savingName}
              style={[styles.codeBtn, savingName && { opacity: 0.6 }]}
            >
              <Text style={styles.codeBtnText}>{savingName ? '保存中' : '保存名称'}</Text>
            </PressableScale>
          </View>
          <Text style={styles.hintText}>
            名称只保存在本机；留空保存则恢复默认的「{meta.short}」。
          </Text>
        </>
      ) : null}
      {device ? (
        <View style={styles.accountBox}>
          <View style={styles.accountRow}>
            <Text style={styles.accountLabel}>设备名称</Text>
            <Text style={styles.accountValue}>{device.name}</Text>
          </View>
          <View style={styles.accountRow}>
            <Text style={styles.accountLabel}>位置</Text>
            <Text style={styles.accountValue}>{device.location}</Text>
          </View>
          <View style={styles.accountRow}>
            <Text style={styles.accountLabel}>设备号</Text>
            <Text style={styles.accountValue}>{device.snCode}</Text>
          </View>
          <View style={[styles.accountRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.accountLabel}>MAC</Text>
            <Text style={styles.accountValue}>{device.mac}</Text>
          </View>
        </View>
      ) : (
        <Text style={styles.emptyText}>还没有绑定设备</Text>
      )}
      <PressableScale
        onPress={() => onScan(slot)}
        style={[styles.loginBtn, { backgroundColor: colors.indigo }]}
      >
        <Link2 size={15} color={colors.onAccent} />
        <Text style={styles.loginBtnText}>重新扫码绑定</Text>
      </PressableScale>
      {device ? (
        <PressableScale
          onPress={() =>
            appAlert(
              '解绑设备',
              `解绑后将不再显示「${displayName}」的状态，也不会影响设备本身。确定解绑吗？`,
              [
                { text: '取消', style: 'cancel' },
                {
                  text: '解绑',
                  style: 'destructive',
                  onPress: () => {
                    void unbindDevice(slot)
                      .then(onClose)
                      .catch((err) =>
                        appAlert('无法解绑', friendlyError(err, '请稍后重试。')),
                      )
                  },
                },
              ],
            )
          }
          style={styles.logoutBtn}
        >
          <Unlink size={14} color={colors.red} />
          <Text style={styles.logoutBtnText}>解绑这台设备</Text>
        </PressableScale>
      ) : null}
    </Sheet>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    hero: {
      marginHorizontal: 12,
      paddingHorizontal: 16,
      paddingBottom: 18,
      borderRadius: 26,
      boxShadow: '0px 10px 18px rgba(0,0,0,0.24)',
    },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    providerSwitchBtn: {
      height: 34,
      paddingHorizontal: 8,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(255,255,255,0.2)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.36)',
    },
    providerSwitchText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
    heroStats: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 14,
      paddingVertical: 10,
      paddingHorizontal: 6,
      borderRadius: 16,
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    heroStat: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
    heroStatLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 8.5 },
    heroStatValue: { marginTop: 3, color: '#fff', fontSize: 12.5, fontWeight: '800' },
    heroDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: 'rgba(255,255,255,0.3)' },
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
    embeddedOverviewTitle: { fontFamily: 'serif', fontSize: 16, lineHeight: 20, fontWeight: '700' },
    embeddedOverviewSub: { marginTop: 1, fontFamily: 'sans-serif', fontSize: 10.5 },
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
    embeddedStats: {
      marginTop: 10,
      paddingTop: 9,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: 'row',
      alignItems: 'center',
    },
    embeddedStat: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
    embeddedStatLabel: { fontFamily: 'sans-serif-medium', fontSize: 9.5, fontWeight: '600' },
    embeddedStatValue: { marginTop: 2, fontFamily: 'sans-serif-medium', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
    embeddedDivider: { width: StyleSheet.hairlineWidth, height: 22 },
    deviceCard: { marginTop: 14, borderRadius: 22 },
    deviceCardContent: { padding: 16 },
    deviceTopRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    deviceIconWrap: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    deviceTitle: { color: colors.text, fontFamily: 'serif', fontSize: 16, fontWeight: '700' },
    deviceSub: { marginTop: 3, color: colors.muted, fontFamily: 'sans-serif', fontSize: 11 },
    deviceMenuBtn: {
      width: 32,
      height: 32,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    devicePillRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
    devicePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    devicePillDot: { width: 6, height: 6, borderRadius: 3 },
    devicePillText: { color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 10, fontWeight: '700' },
    deviceRate: { color: colors.muted, fontFamily: 'sans-serif-medium', fontSize: 10, fontWeight: '600' },
    deviceSn: { marginLeft: 'auto', color: colors.subtle, fontFamily: 'sans-serif', fontSize: 9.5 },
    deviceActionRow: { marginTop: 14 },
    mainButton: {
      height: 46,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigo,
    },
    mainButtonText: { color: colors.onAccent, fontFamily: 'sans-serif-medium', fontSize: 13.5, fontWeight: '700' },
    deviceNotice: { marginTop: 9, color: colors.muted, fontFamily: 'sans-serif', fontSize: 10.5 },
    activeBox: { marginTop: 14, alignItems: 'center' },
    activeLabel: { color: colors.muted, fontFamily: 'sans-serif-medium', fontSize: 10.5, fontWeight: '700' },
    activeTimer: {
      marginTop: 4,
      color: colors.text,
      fontFamily: 'sans-serif-medium',
      fontSize: 34,
      fontWeight: '800',
      letterSpacing: 1,
      fontVariant: ['tabular-nums'],
    },
    activeHint: { color: colors.muted, fontFamily: 'sans-serif', fontSize: 10, marginTop: 2 },
    stopButton: {
      marginTop: 12,
      height: 46,
      width: '100%',
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.redSoft,
    },
    stopButtonText: { color: colors.red, fontSize: 13.5, fontWeight: '800' },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.amber + '22',
    },
    warnText: { flex: 1, color: colors.amber, fontSize: 10, lineHeight: 15 },
    warnAction: { color: colors.indigo, fontSize: 10.5, fontWeight: '800' },
    supplyCard: {
      marginTop: 12,
      padding: 13,
      borderRadius: 16,
      backgroundColor: colors.surface,
    },
    supplyTitle: { color: colors.text, fontSize: 11.5, fontWeight: '700' },
    supplyChips: { flexDirection: 'row', gap: 7, marginTop: 9 },
    supplyChip: {
      flex: 1,
      paddingVertical: 7,
      borderRadius: 11,
      alignItems: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    supplyChipLabel: { color: colors.muted, fontSize: 9, fontWeight: '700' },
    supplyChipTime: { marginTop: 2, color: colors.text, fontSize: 10, fontWeight: '700' },
    supplyNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 12,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.skySoft,
    },
    supplyNoteText: { flex: 1, color: colors.sky, fontSize: 9.5, lineHeight: 15 },
    balanceCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      marginTop: 12,
      padding: 13,
      borderRadius: 17,
      backgroundColor: colors.surface,
      boxShadow: '0px 6px 14px rgba(0,0,0,0.05)',
    },
    balanceIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    totalCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginTop: 12,
      padding: 14,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    totalIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    totalLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
    totalValue: { marginTop: 2, color: colors.text, fontSize: 21, fontWeight: '800' },
    totalSub: { marginTop: 2, color: colors.subtle, fontSize: 10.5 },
    totalBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
    totalBadgeText: { fontSize: 9.5, fontWeight: '700' },
    balanceLabel: { color: colors.muted, fontSize: 9.5 },
    balanceValue: { marginTop: 3, color: colors.text, fontSize: 15, fontWeight: '800' },
    balanceSub: { color: colors.subtle, fontSize: 9.5, fontWeight: '500' },
    balanceRefresh: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    balanceLoginBtn: {
      paddingHorizontal: 13,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    balanceLoginText: { color: colors.indigo, fontSize: 10.5, fontWeight: '800' },
    smallError: { marginTop: 6, color: colors.red, fontSize: 9.5 },
    loginStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.surface,
    },
    loginStripText: { flex: 1, color: colors.muted, fontSize: 10, lineHeight: 15 },
    quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
    quickItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.indigoSoft,
    },
    quickText: { color: colors.indigo, fontSize: 10, fontWeight: '700' },
    listCard: {
      borderRadius: 17,
      paddingHorizontal: 13,
      backgroundColor: colors.surface,
    },
    billRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    billIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.skySoft,
    },
    billTitle: { color: colors.text, fontSize: 11.5, fontWeight: '700' },
    billSub: { marginTop: 2, color: colors.subtle, fontSize: 9 },
    billAmount: { color: colors.text, fontSize: 12, fontWeight: '800' },
    orderStatus: { marginTop: 2, fontSize: 8.5, fontWeight: '700' },
    billSheetBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    billSheetCount: { color: colors.muted, fontSize: 10.5, fontWeight: '600' },
    billSheetRefresh: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      height: 30,
      borderRadius: 10,
      backgroundColor: colors.indigoSoft,
    },
    billSheetRefreshText: { color: colors.indigo, fontSize: 10, fontWeight: '700' },
    billSheetLoading: {
      paddingVertical: 26,
      alignItems: 'center',
      gap: 8,
      borderRadius: 17,
      backgroundColor: colors.surface,
    },
    billSheetLoadingText: { color: colors.muted, fontSize: 10.5 },
    emptyCard: {
      padding: 16,
      borderRadius: 17,
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    emptyText: { color: colors.subtle, fontSize: 10.5, textAlign: 'center' },
    // 饮水机双卡片
    drinkRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    miniCard: { flex: 1, borderRadius: 20 },
    miniCardContent: { flex: 1 },
    miniHead: { padding: 12 },
    miniTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    miniIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    miniTitle: { flex: 1, color: colors.text, fontFamily: 'serif', fontSize: 14, fontWeight: '700' },
    miniPillRow: { marginTop: 9 },
    miniDeviceName: { marginTop: 8, color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 11.5, fontWeight: '700' },
    miniDeviceSub: { marginTop: 2, color: colors.muted, fontFamily: 'sans-serif', fontSize: 9.5 },
    miniBody: { padding: 11 },
    miniRate: { color: colors.muted, fontSize: 9.5 },
    miniMainBtn: {
      marginTop: 9,
      height: 38,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.indigo,
    },
    miniMainText: { color: colors.onAccent, fontFamily: 'sans-serif-medium', fontSize: 11, fontWeight: '700' },
    miniTimer: {
      color: colors.text,
      fontSize: 22,
      fontFamily: 'sans-serif-medium',
      fontWeight: '800',
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
    miniStateText: { marginTop: 2, color: colors.muted, fontSize: 9, textAlign: 'center' },
    miniStopBtn: {
      marginTop: 8,
      height: 38,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.redSoft,
    },
    miniStopText: { color: colors.red, fontSize: 11, fontWeight: '800' },
    // 电费
    meterBlock: { marginTop: 12 },
    meterStrip: { gap: 8, paddingRight: 4, paddingBottom: 2 },
    meterChip: {
      minWidth: 104,
      maxWidth: 150,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: 16,
      borderWidth: 1,
    },
    meterChipTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    meterChipLabel: { fontFamily: 'sans-serif-medium', fontSize: 11, fontWeight: '700' },
    meterChipValue: {
      marginTop: 4,
      fontFamily: 'sans-serif-medium',
      fontSize: 16,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    meterChipSub: { marginTop: 1, color: colors.muted, fontFamily: 'sans-serif', fontSize: 9.5 },
    meterAddChip: {
      minWidth: 104,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: 16,
      borderWidth: 1,
      borderStyle: 'dashed',
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: 2,
    },
    meterAddText: {
      marginTop: 2,
      color: colors.amber,
      fontFamily: 'sans-serif-medium',
      fontSize: 11,
      fontWeight: '700',
    },
    meterAddSub: { color: colors.subtle, fontFamily: 'sans-serif', fontSize: 9 },
    meterHint: {
      marginTop: 5,
      color: colors.subtle,
      fontFamily: 'sans-serif',
      fontSize: 9.5,
    },
    lowBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 6,
      backgroundColor: colors.redSoft,
    },
    lowBadgeText: { color: colors.red, fontFamily: 'sans-serif-medium', fontSize: 9, fontWeight: '700' },
    elecCard: { marginTop: 14, borderRadius: 22 },
    elecCardContent: { padding: 16 },
    elecHead: { flexDirection: 'row', alignItems: 'flex-start' },
    elecLabel: { color: colors.muted, fontFamily: 'sans-serif-medium', fontSize: 10.5, fontWeight: '700' },
    elecValue: { marginTop: 3, color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
    elecUnit: { color: colors.muted, fontFamily: 'sans-serif-medium', fontSize: 13, fontWeight: '700' },
    elecRoom: { marginTop: 3, color: colors.muted, fontFamily: 'sans-serif', fontSize: 10.5 },
    elecRefresh: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    elecProgressWrap: { marginTop: 13 },
    elecProgressTrack: {
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    elecProgressBar: { height: '100%', borderRadius: 4, backgroundColor: colors.amber },
    elecProgressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
    elecProgressText: { color: colors.muted, fontFamily: 'sans-serif', fontSize: 9.5 },
    elecStatRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 12,
      paddingTop: 11,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    elecStat: { flex: 1, alignItems: 'center' },
    elecStatLabel: { color: colors.muted, fontFamily: 'sans-serif-medium', fontSize: 9, fontWeight: '600' },
    elecStatValue: { marginTop: 2, color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 11.5, fontWeight: '700' },
    elecStatDivider: { width: StyleSheet.hairlineWidth, height: 20, backgroundColor: colors.line },
    elecActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
    elecPayBtn: {
      flex: 1.4,
      height: 46,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.amber,
    },
    elecPayText: { color: '#fff', fontSize: 13, fontWeight: '800' },
    elecRoomBtn: {
      flex: 1,
      height: 46,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.amber + '22',
    },
    elecRoomBtnText: { color: colors.amber, fontSize: 12, fontWeight: '800' },
    elecPayNote: { marginTop: 8, paddingHorizontal: 4 },
    elecPayNoteText: { color: colors.subtle, fontSize: 9, lineHeight: 14 },
    elecLoginCard: {
      marginTop: 14,
      padding: 22,
      alignItems: 'center',
      borderRadius: 22,
      backgroundColor: colors.surface,
    },
    elecLoginIcon: {
      width: 56,
      height: 56,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.amber + '22',
    },
    elecLoginTitle: { marginTop: 12, color: colors.text, fontSize: 15, fontWeight: '800' },
    elecLoginText: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      lineHeight: 17,
      textAlign: 'center',
    },
    elecRoomPreview: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    elecRoomPreviewText: { color: colors.muted, fontSize: 10, fontWeight: '600' },
    elecLoginBtn: {
      marginTop: 16,
      height: 46,
      paddingHorizontal: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.amber,
    },
    elecLoginBtnText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
    resultIcon: {
      width: 58,
      height: 58,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    resultLabel: { marginTop: 10, color: colors.muted, fontSize: 10.5 },
    resultAmount: { marginTop: 2, color: colors.text, fontSize: 32, fontWeight: '800' },
    resultSub: { marginTop: 4, color: colors.subtle, fontSize: 10 },
    resultNote: {
      marginTop: 12,
      color: colors.muted,
      fontSize: 9.5,
      fontFamily: 'sans-serif-medium',
      lineHeight: 15,
      textAlign: 'center',
      paddingHorizontal: 8,
    },
    resultButton: {
      marginTop: 16,
      height: 44,
      paddingHorizontal: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
    },
    resultButtonText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
    // 房间选择
    roomStepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    roomStepTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    roomBack: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 9,
      height: 28,
      borderRadius: 9,
      backgroundColor: colors.indigoSoft,
    },
    roomBackText: { color: colors.indigo, fontSize: 10, fontWeight: '700' },
    roomOption: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
    },
    roomOptionText: { color: colors.text, fontSize: 11, fontWeight: '600' },
    roomLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 26,
    },
    loadingText: { color: colors.muted, fontSize: 10.5 },
    roomCurrentBtn: {
      marginTop: 10,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    roomCurrentText: { color: colors.indigo, fontSize: 12, fontWeight: '800' },
    // 登录弹窗
    accountBox: {
      borderRadius: 16,
      paddingHorizontal: 13,
      backgroundColor: colors.surfaceAlt,
    },
    accountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    accountLabel: { color: colors.muted, fontSize: 10.5 },
    accountValue: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 11, fontWeight: '700' },
    logoutBtn: {
      marginTop: 12,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.redSoft,
    },
    logoutBtnText: { color: colors.red, fontSize: 12, fontWeight: '700' },
    inputLabel: {
      marginTop: 4,
      marginBottom: 6,
      color: colors.muted,
      fontSize: 10.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 46,
      paddingHorizontal: 12,
      borderRadius: 13,
      backgroundColor: colors.surfaceAlt,
      marginBottom: 8,
    },
    input: { flex: 1, height: '100%', color: colors.text, fontSize: 13 },
    codeBtn: {
      paddingHorizontal: 11,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    codeBtnText: { color: colors.indigo, fontSize: 10.5, fontWeight: '800' },
    hintText: { color: colors.green, fontSize: 9.5, marginTop: 2 },
    loginBtn: {
      marginTop: 14,
      height: 46,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    loginBtnText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
    loginNote: {
      marginTop: 10,
      marginBottom: 4,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      lineHeight: 14,
    },
    manageOption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      padding: 12,
      marginBottom: 8,
      borderRadius: 15,
      backgroundColor: colors.surfaceAlt,
    },
    manageOptionIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.skySoft,
    },
    manageOptionTitle: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
    manageOptionSub: { marginTop: 2, color: colors.subtle, fontSize: 9.5 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

export default memo(UtilityScreen)

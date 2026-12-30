import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  BatteryCharging,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Clock,
  MoonStar,
  ShieldCheck,
  VolumeX,
  type LucideIcon,
} from 'lucide-react-native'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AnimatedSwitch } from '../components/AnimatedSwitch'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_LABEL_FONT } from '../theme/paper'
import { GUARD_LEADS, type GuardSettings } from '../utils/classGuardPlan'
import { isoDate } from '../utils/date'
import {
  getGuardState,
  guardSupported,
  loadGuardSettings,
  openGuardBatterySettings,
  openGuardDndSettings,
  openGuardNotificationSettings,
  requestGuardNotificationPermission,
  saveGuardSettings,
  syncGuard,
  type GuardState,
} from '../services/classGuard'

export default function ClassGuardScreen() {
  const { colors, mode } = useTheme()
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const { courses, schedule, semesterStart } = useApp()

  const [settings, setSettings] = useState<GuardSettings | null>(null)
  const [state, setState] = useState<GuardState | null>(null)
  const [pending, setPending] = useState<'silent' | 'remind' | null>(null)

  const today = isoDate(new Date())

  useEffect(() => {
    let alive = true
    void loadGuardSettings().then((loaded) => {
      if (alive) setSettings(loaded)
    })
    return () => {
      alive = false
    }
  }, [])

  // 从系统设置回来、或授权弹窗刚关掉，都能靠轮询立刻刷新权限状态
  useEffect(() => {
    let alive = true
    const pull = () => {
      void getGuardState().then((next) => {
        if (alive) setState(next)
      })
    }
    pull()
    const timer = setInterval(pull, 1200)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  const update = useCallback(
    (patch: Partial<GuardSettings>) => {
      setSettings((prev) => {
        if (!prev) return prev
        const next = { ...prev, ...patch }
        void (async () => {
          await saveGuardSettings(next)
          await syncGuard(next, courses, schedule, semesterStart)
          setState(await getGuardState())
        })()
        return next
      })
    },
    [courses, schedule, semesterStart],
  )

  // 去系统设置开了权限之后回来，自动把等着的那个开关打开
  useEffect(() => {
    if (!state || !settings) return
    if (pending === 'silent' && state.dnd) {
      const timer = setTimeout(() => {
        setPending(null)
        update({ silent: true })
        showToast('免打扰访问已开启，上课自动静音已打开')
      }, 0)
      return () => clearTimeout(timer)
    } else if (pending === 'remind' && state.notify) {
      const timer = setTimeout(() => {
        setPending(null)
        update({ remind: true })
        showToast('通知已开启，上课前提醒已打开')
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [pending, state, settings, update])

  const toggleSilent = (want: boolean) => {
    if (!want) {
      update({ silent: false })
      return
    }
    if (state && !state.dnd) {
      setPending('silent')
      void openGuardDndSettings()
      showToast('打开「湖工通」的免打扰访问，回来会自动开启')
      return
    }
    update({ silent: true })
  }

  const toggleRemind = (want: boolean) => {
    if (!want) {
      update({ remind: false })
      return
    }
    if (state && !state.notify) {
      setPending('remind')
      void requestGuardNotificationPermission().then((asked) => {
        if (!asked) void openGuardNotificationSettings()
      })
      showToast('允许通知后，回来会自动开启')
      return
    }
    update({ remind: true })
  }

  const onNotifyPress = () => {
    setPending(null)
    void requestGuardNotificationPermission().then((asked) => {
      if (!asked) void openGuardNotificationSettings()
    })
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.head}>
          <PressableScale onPress={() => router.back()} hitSlop={10} style={styles.backButton}>
            <ChevronLeft size={21} color={colors.text} />
          </PressableScale>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>更多</Text>
            <Text style={styles.subtitle}>上课静音 · 课前提醒</Text>
          </View>
        </View>

        {!guardSupported ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              当前安装包不包含上课静音组件，请重新安装完整版本。
            </Text>
          </View>
        ) : null}

        {settings ? (
          <>
            <Text style={styles.section}>上课时</Text>
            <View style={styles.card}>
              <GuardRow
                icon={VolumeX}
                tint={colors.indigo}
                label="上课自动静音"
                sub="到点切振动，下课恢复原来的铃声"
              >
                <AnimatedSwitch
                  value={settings.silent}
                  onValueChange={toggleSilent}
                  accessibilityLabel="上课自动静音"
                />
              </GuardRow>
              <View style={styles.divider} />
              <GuardRow
                icon={BellRing}
                tint={colors.amber}
                label="上课前提醒"
                sub="课前发一条通知，点开回到课表"
              >
                <AnimatedSwitch
                  value={settings.remind}
                  onValueChange={toggleRemind}
                  accessibilityLabel="上课前提醒"
                />
              </GuardRow>
              <View style={styles.divider} />
              <View style={styles.block}>
                <View style={styles.blockHead}>
                  <Clock size={13} color={colors.muted} />
                  <Text style={styles.blockLabel}>提前多久</Text>
                </View>
                <View style={styles.chips}>
                  {GUARD_LEADS.map((value) => {
                    const on = settings.leadMin === value
                    return (
                      <PressableScale
                        key={value}
                        scaleTo={0.93}
                        onPress={() => update({ leadMin: value })}
                        style={[styles.chip, on && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, on && styles.chipTextOn]}>
                          {value} 分钟
                        </Text>
                      </PressableScale>
                    )
                  })}
                </View>
              </View>
              <View style={styles.divider} />
              <View style={styles.block}>
                <View style={styles.blockHead}>
                  <BellRing size={13} color={colors.muted} />
                  <Text style={styles.blockLabel}>提醒哪几节</Text>
                </View>
                <View style={styles.chips}>
                  <PressableScale
                    scaleTo={0.93}
                    onPress={() => update({ firstOnly: false })}
                    style={[styles.chip, !settings.firstOnly && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, !settings.firstOnly && styles.chipTextOn]}>
                      每节
                    </Text>
                  </PressableScale>
                  <PressableScale
                    scaleTo={0.93}
                    onPress={() => update({ firstOnly: true })}
                    style={[styles.chip, settings.firstOnly && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, settings.firstOnly && styles.chipTextOn]}>
                      半天第一节
                    </Text>
                  </PressableScale>
                </View>
              </View>
              <View style={styles.divider} />
              <GuardRow
                icon={MoonStar}
                tint={colors.sky}
                label="今天暂停"
                sub="今天不静音也不提醒，明天照常"
              >
                <AnimatedSwitch
                  value={settings.pausedDate === today}
                  onValueChange={(want) => update({ pausedDate: want ? today : '' })}
                  accessibilityLabel="今天暂停"
                />
              </GuardRow>
            </View>

            <Text style={styles.section}>需要这 3 个权限</Text>
            <View style={styles.card}>
              <PermRow
                icon={ShieldCheck}
                label="免打扰访问"
                sub="用来切换铃声 / 振动模式"
                ok={Boolean(state?.dnd)}
                onPress={() => {
                  setPending(null)
                  void openGuardDndSettings()
                }}
              />
              <View style={styles.divider} />
              <PermRow
                icon={BellRing}
                label="通知"
                sub="用来发上课前的提醒"
                ok={Boolean(state?.notify)}
                onPress={onNotifyPress}
              />
              <View style={styles.divider} />
              <PermRow
                icon={BatteryCharging}
                label="电池优化白名单"
                sub="避免系统提前停掉后台守护"
                ok={Boolean(state?.battery)}
                onPress={() => {
                  void openGuardBatterySettings()
                }}
              />
            </View>

            <Text style={styles.legend}>
              说明：这些权限只在本机使用，课表和设置不会上传。上课静音只切换铃声模式，不碰媒体音量，闹钟照常响；上课前提醒的通知上可以点「今天没有这节课」临时跳过一节。
              {state?.running ? '\n守护服务正在运行。' : ''}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  )
}

function GuardRow({
  icon: Icon,
  tint,
  label,
  sub,
  children,
}: {
  icon: LucideIcon
  tint: string
  label: string
  sub?: string
  children?: ReactNode
}) {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      <View style={[styles.iconBox, { backgroundColor: `${tint}18`, borderColor: `${tint}24` }]}>
        <Icon size={16} color={tint} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      <View style={styles.rowValue}>{children}</View>
    </View>
  )
}

function PermRow({
  icon: Icon,
  label,
  sub,
  ok,
  onPress,
}: {
  icon: LucideIcon
  label: string
  sub: string
  ok: boolean
  onPress: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <PressableScale
      scaleTo={0.985}
      onPress={onPress}
      style={styles.permRow}
      accessibilityRole="button"
      accessibilityLabel={`${label}，${ok ? '已开启' : '去开启'}`}
    >
      <View
        style={[
          styles.iconBox,
          { backgroundColor: ok ? colors.greenSoft : `${colors.amber}18`, borderColor: 'transparent' },
        ]}
      >
        <Icon size={16} color={ok ? colors.green : colors.amber} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      {ok ? (
        <Text style={styles.okText}>已开启</Text>
      ) : (
        <View style={styles.actionWrap}>
          <Text style={styles.actionText}>去开启</Text>
          <ChevronRight size={13} color={colors.indigo} />
        </View>
      )}
    </PressableScale>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 16 },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      marginBottom: 13,
    },
    backButton: {
      width: 38,
      height: 38,
      marginLeft: -6,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    title: {
      color: colors.text,
      fontSize: 22,
      fontFamily: 'serif',
      fontWeight: '800',
    },
    subtitle: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'serif',
      lineHeight: 15,
    },
    notice: {
      padding: 12,
      borderRadius: 14,
      backgroundColor: colors.redSoft,
    },
    noticeText: {
      color: colors.red,
      fontSize: 11,
      fontFamily: PAPER_BODY_FONT,
      lineHeight: 16,
    },
    section: {
      marginTop: 14,
      marginBottom: 8,
      marginLeft: 6,
      color: colors.muted,
      fontSize: 10.5,
      fontFamily: PAPER_LABEL_FONT,
      letterSpacing: 1.2,
    },
    card: {
      paddingHorizontal: 14,
      paddingVertical: 2,
      borderRadius: 20,
      backgroundColor: colors.surface,
      boxShadow: '0px 10px 20px rgba(46,36,22,0.06)',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 13,
    },
    permRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 13,
    },
    iconBox: {
      width: 34,
      height: 34,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: { flex: 1, minWidth: 0 },
    rowLabel: {
      color: colors.text,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13.5,
      fontWeight: '600',
    },
    rowSub: {
      marginTop: 2,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 10.5,
      lineHeight: 15,
    },
    rowValue: { flexShrink: 0 },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.line,
      marginLeft: 44,
    },
    block: {
      paddingVertical: 13,
    },
    blockHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 9,
    },
    blockLabel: {
      color: colors.text,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13.5,
      fontWeight: '600',
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    chipOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
    chipText: {
      color: colors.muted,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 11.5,
    },
    chipTextOn: { color: colors.onAccent },
    okText: {
      color: colors.green,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 10.5,
    },
    actionWrap: { flexDirection: 'row', alignItems: 'center', gap: 1 },
    actionText: {
      color: colors.indigo,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 10.5,
    },
    legend: {
      marginTop: 12,
      paddingHorizontal: 8,
      color: colors.subtle,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 10,
      lineHeight: 16,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker'
import * as Clipboard from 'expo-clipboard'
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated'
import {
  CalendarDays,
  ChevronDown,
  FolderGit2,
  HeartHandshake,
  ChevronRight,
  ChevronUp,
  Clock3,
  CreditCard,
  Download,
  Droplets,
  FileText,
  GraduationCap,
  Library,
  LogOut,
  Mail,
  Megaphone,
  Repeat2,
  ShieldAlert,
  ShieldCheck,
  Shirt,
  Sun,
  Trash2,
  WashingMachine,
  UserRound,
  Zap,
} from 'lucide-react-native'
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import { GlassSurface } from '../../components/PaperUI'
import { TabBlurTarget } from '../../components/TabBlurTarget'
import { PressableScale } from '../../components/PressableScale'
import { Sheet } from '../../components/ui'
import { AnimatedSwitch } from '../../components/AnimatedSwitch'
import { useApp } from '../../state/AppProvider'
import { useCharge } from '../../state/ChargeProvider'
import { useLaundry } from '../../state/LaundryProvider'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import { currentAppVersion, IS_TEST_BUILD, type UpdateManifest } from '../../services/update'
import { hostOfUrl, jwxtDisplayName } from '../../services/jwxt'
import { readLibraryLogin, saveLibraryLogin } from '../../services/library'
import { clearAppCache, getAppCacheSize } from '../../services/cache'
import { requestWebViewCacheClear } from '../../services/webviewCache'
import { fetchDonationConfig, defaultDonationConfig, type DonationConfig } from '../../services/donation'
import {
  isAdminUnlocked,
  readGithubToken,
  verifyGithubAdminAccess,
} from '../../services/announcement'
import { isoDate, parseISODate, weekNumberFor } from '../../utils/date'
import { isActive } from '../../utils/course'
import { totalPeriods } from '../../utils/schedule'
import { splitUpdateNotes } from '../../utils/updateNotes'
import { APP_NAME, PROJECT_URL } from '../../config'
import type { ThemeColors } from '../../theme'

function formatTime(timestamp: number | null): string {
  if (!timestamp) return '尚未同步'
  const date = new Date(timestamp)
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(
    date.getHours(),
  ).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function formatSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function maskPhone(phone?: string): string {
  if (!phone) return ''
  return phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : phone
}

function ProfileScreen() {
  const {
    student,
    courses,
    schedule,
    semesterStart,
    semester,
    jwxtUrl,
    lastSyncAt,
    autoSync,
    setAutoSync,
    logout,
    setSemesterStart,
    update,
    ehallSyncing,
    ehallSyncError,
    syncEhallTimetable,
  } = useApp()
  const {
    qzhq,
    life798,
    hbeu,
    ehallLogged,
    card,
    logoutQzhq,
    logoutLife798,
    logoutHbeu,
    logoutEhall,
    setProvider: setUtilityProvider,
  } = useUtility()
  const {
    ujingSession,
    shSession,
    ujingLogout,
    shLogout,
    setProvider: setLaundryProvider,
  } = useLaundry()
  const {
    token: chargeToken,
    balance: chargeBalance,
    userInfo: chargeUser,
    logout: logoutCharge,
  } = useCharge()
  const { colors, mode, modeSetting, palette } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [showPicker, setShowPicker] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [libraryLogged, setLibraryLogged] = useState(false)
  const [cacheSize, setCacheSize] = useState<number | null>(null)
  const [clearingCache, setClearingCache] = useState(false)
  const [accountSheet, setAccountSheet] = useState<'hotwater' | 'laundry' | null>(null)
  const [donation, setDonation] = useState<DonationConfig>(() => defaultDonationConfig())
  const [adminLogin, setAdminLogin] = useState<string | null>(null)
  const version = currentAppVersion()
  // 隐藏手势：连点版本号 8 次后再长按 5 秒进入公告发布后台（管理员用）
  const versionTapRef = useRef(0)
  const versionTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const adminReadyRef = useRef(false)
  const adminLongPressedRef = useRef(false)

  useEffect(() => {
    return () => {
      if (versionTapTimerRef.current) clearTimeout(versionTapTimerRef.current)
    }
  }, [])

  const handleVersionTap = useCallback(() => {
    if (adminReadyRef.current) {
      adminReadyRef.current = false
      versionTapRef.current = 0
      return
    }
    if (versionTapTimerRef.current) clearTimeout(versionTapTimerRef.current)
    versionTapRef.current += 1
    if (versionTapRef.current >= 8) {
      versionTapRef.current = 0
      adminReadyRef.current = true
      adminLongPressedRef.current = false
      return
    }
    versionTapTimerRef.current = setTimeout(() => {
      versionTapRef.current = 0
    }, 1800)
  }, [])

  const handleVersionLongPress = useCallback(() => {
    if (!adminReadyRef.current) return
    adminReadyRef.current = false
    adminLongPressedRef.current = true
    versionTapRef.current = 0
    router.push('/announcement-admin')
  }, [])

  useFocusEffect(
    useCallback(() => {
      let active = true
      const startTimer = setTimeout(() => {
        void readLibraryLogin().then((logged) => {
          if (active) setLibraryLogged(logged)
        })
        void fetchDonationConfig().then((config) => {
          if (active) setDonation(config)
        })
        if (active) setCacheSize(getAppCacheSize())
        // 只有「验证过管理员密码 + 绑定有写权限的 GitHub 令牌」才在版本号下面显示公告后台入口
        void (async () => {
          try {
            const unlocked = await isAdminUnlocked()
            if (!unlocked) {
              if (active) setAdminLogin(null)
              return
            }
            const token = await readGithubToken()
            if (!token.trim()) {
              if (active) setAdminLogin(null)
              return
            }
            const access = await verifyGithubAdminAccess(token)
            if (active) setAdminLogin(access.login)
          } catch {
            if (active) setAdminLogin(null)
          }
        })()
      }, 250)
      return () => {
        active = false
        clearTimeout(startTimer)
      }
    }, []),
  )

  const currentWeek = Math.max(1, weekNumberFor(new Date(), semesterStart, schedule.weekStart))
  const periodsPerDay = totalPeriods(schedule)
  const weeklyCourses = courses.filter((course) =>
    course.sessions.some(
      (session) => session.start <= periodsPerDay && isActive(session.weeks, currentWeek),
    ),
  ).length

  const latest: UpdateManifest | null = update.info?.latest ?? null
  const available = Boolean(update.info?.available && latest)
  const updateNotes = latest ? splitUpdateNotes(latest.notes) : []

  const onDateChange = (event: DateTimePickerEvent, date?: Date) => {
    setShowPicker(false)
    if (event.type === 'set' && date) setSemesterStart(isoDate(date))
  }

  const manageHbeu = () => {
    if (!hbeu && !ehallLogged) {
      router.push('/hbeu-login')
      return
    }
    const detail = hbeu
      ? `统一身份认证（办事大厅）：已登录\n一卡通校园服务：${hbeu.name || '同学'}（${hbeu.sno || '--'}）`
      : '统一身份认证（办事大厅）：已登录\n一卡通校园服务：尚未同步登录态'
    appAlert('一卡通校园服务 · 统一身份认证', detail, [
      { text: '取消', style: 'cancel' },
      {
        text: hbeu ? '重新登录一卡通' : '登录一卡通',
        onPress: () => router.push({ pathname: '/hbeu-login', params: { next: 'onecard' } }),
      },
      {
        text: '退出登录',
        style: 'destructive',
        onPress: () => {
          void Promise.all([logoutHbeu(), logoutEhall()])
        },
      },
    ])
  }

  const manageCharge = () => {
    if (!chargeToken) {
      router.push({ pathname: '/(tabs)/life', params: { segment: 'charge' } })
      return
    }
    appAlert(
      '电动车充电',
      `已登录：${chargeUser?.nickname || '湖工后勤生活服务'}\n钱包余额 ¥${Number(chargeBalance || 0).toFixed(2)}`,
      [
        { text: '取消', style: 'cancel' },
        { text: '去生活页', onPress: () => router.push({ pathname: '/(tabs)/life', params: { segment: 'charge' } }) },
        {
          text: '退出登录',
          style: 'destructive',
          onPress: () => {
            void logoutCharge()
          },
        },
      ],
    )
  }

  const manageLibrary = () => {
    if (!libraryLogged) {
      router.push('/library-login')
      return
    }
    appAlert(
      '图书馆账号',
      '图书馆统一认证已登录，可直接使用电子证、借阅、检索、座位预约等应用。',
      [
        { text: '取消', style: 'cancel' },
        { text: '重新登录', onPress: () => router.push('/library-login') },
        {
          text: '退出登录',
          style: 'destructive',
          onPress: () => {
            void saveLibraryLogin(false).then(() => setLibraryLogged(false))
          },
        },
      ],
    )
  }

  const confirmLogout = () => {
    appAlert(
      '清除所有登录信息',
      '将清除本机保存的课表、设置以及一卡通校园服务、趣智、充电、图书馆的登录态和绑定设备。之后可在各功能页按需重新登录。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '清除',
          style: 'destructive',
          onPress: () => {
            void Promise.all([
              logout(),
              logoutQzhq(),
              logoutLife798(),
              ujingLogout(),
              shLogout(),
              logoutHbeu(),
              logoutEhall(),
              logoutCharge(),
              saveLibraryLogin(false),
            ]).then(() => router.replace('/timetable'))
          },
        },
      ],
    )
  }

  const install = () => {
    if (!latest) return
    void update.downloadAndInstall(latest).catch(() => undefined)
  }

  const clearCache = () => {
    if (clearingCache) return
    setClearingCache(true)
    try {
      const freed = clearAppCache()
      void requestWebViewCacheClear()
      const remaining = getAppCacheSize()
      setCacheSize(remaining)
      appAlert(
        '缓存已清理',
        freed > 0
          ? `已释放 ${formatSize(freed)} 空间${remaining > 0 ? `，当前缓存 ${formatSize(remaining)}` : ''}。网页缓存会在下次打开网页时同步清理。`
          : '当前没有可清理的缓存文件。网页缓存会在下次打开网页时自动清理。',
      )
    } catch {
      appAlert('清理失败', '请稍后重试。')
    } finally {
      setClearingCache(false)
    }
  }

  const hotwaterLogged = Boolean(qzhq || life798)
  const laundryLogged = Boolean(ujingSession || shSession)
  const accountCount =
    (hbeu || ehallLogged ? 1 : 0) +
    (chargeToken ? 1 : 0) +
    (hotwaterLogged ? 1 : 0) +
    (laundryLogged ? 1 : 0) +
    (libraryLogged ? 1 : 0)

  const modeLabel =
    mode === 'dark' ? '暗色' : '亮色'
  const themeLabel = palette.name + (modeSetting === 'system' ? ' · 跟随系统' : ` · ${modeLabel}`)

  const infoRows: [string, string][] = [
    ['姓名', student?.name || '未同步'],
    ['学号', student?.studentId || '未同步'],
    ...(student?.college ? [['学院', student.college] as [string, string]] : []),
    ...(student?.major ? [['专业', student.major] as [string, string]] : []),
    ...(student?.className ? [['班级', student.className] as [string, string]] : []),
    ...(student?.grade ? [['年级', student.grade] as [string, string]] : []),
    ['学期', `${semester} · 第 ${currentWeek} 周`],
    ['课程', `${courses.length} 门 · 本周 ${weeklyCourses} 节`],
    ['课表同步', formatTime(lastSyncAt)],
  ]

  const accounts = [
    {
      key: 'card',
      icon: CreditCard,
      label: '一卡通',
      sub: hbeu
        ? card
          ? `余额 ¥${card.balance.toFixed(2)}`
          : `已登录 · ${hbeu.name || '同学'}`
        : ehallLogged
          ? '办事大厅已登录'
          : '余额 · 账单 · 电费',
      status: hbeu || ehallLogged ? '管理' : '登录',
      logged: Boolean(hbeu || ehallLogged),
      color: colors.sky,
      bg: colors.skySoft,
      onPress: manageHbeu,
    },
    {
      key: 'charge',
      icon: Zap,
      label: '电动车充电',
      sub: chargeToken
        ? `余额 ¥${Number(chargeBalance || 0).toFixed(2)}`
        : '扫码充电 · 记录',
      status: chargeToken ? '管理' : '登录',
      logged: Boolean(chargeToken),
      color: colors.green,
      bg: colors.greenSoft,
      onPress: manageCharge,
    },
    {
      key: 'hotwater',
      icon: Droplets,
      label: '热水',
      sub: `趣智${qzhq ? '已登录' : '未登录'} · 慧生活798${life798 ? '已登录' : '未登录'}`,
      status: hotwaterLogged ? '管理' : '登录',
      logged: hotwaterLogged,
      color: colors.sky,
      bg: colors.skySoft,
      onPress: () => setAccountSheet('hotwater'),
    },
    {
      key: 'laundry',
      icon: Shirt,
      label: '洗衣账户',
      sub: `U净${ujingSession ? '已登录' : '未登录'} · 社慧通${shSession ? '已登录' : '未登录'}`,
      status: laundryLogged ? '管理' : '登录',
      logged: laundryLogged,
      color: colors.indigo,
      bg: colors.indigoSoft,
      onPress: () => setAccountSheet('laundry'),
    },
    {
      key: 'library',
      icon: Library,
      label: '图书馆',
      sub: libraryLogged ? '已登录 · 12 个应用' : '电子证 · 借阅 · 预约',
      status: libraryLogged ? '管理' : '登录',
      logged: libraryLogged,
      color: colors.indigo,
      bg: colors.indigoSoft,
      onPress: manageLibrary,
    },
  ]

  const menuRows = [
    {
      key: 'legal-terms',
      icon: FileText,
      label: '用户协议',
      sub: '服务规则与使用约定',
      color: colors.indigo,
      bg: colors.indigoSoft,
      onPress: () => router.push({ pathname: '/legal', params: { doc: 'terms' } }),
    },
    {
      key: 'legal-privacy',
      icon: ShieldCheck,
      label: '隐私政策',
      sub: '信息收集 · 本地存储 · 权限说明',
      color: colors.green,
      bg: colors.greenSoft,
      onPress: () => router.push({ pathname: '/legal', params: { doc: 'privacy' } }),
    },
    {
      key: 'legal-disclaimer',
      icon: ShieldAlert,
      label: '风险告知与免责声明',
      sub: '第三方服务 · 交易与设备控制风险',
      color: colors.amber,
      bg: colors.amber + '22',
      onPress: () => router.push({ pathname: '/legal', params: { doc: 'disclaimer' } }),
    },
  ]

  return (
    <View style={[styles.root, { backgroundColor: 'transparent' }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 108 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.profileHeader, { paddingTop: insets.top + 6 }]}>
          <View style={styles.profileHeaderTop}>
            <View style={[styles.profileAvatar, { backgroundColor: colors.indigo }]}>
              <Text style={[styles.profileAvatarText, { color: colors.onAccent }]}>
                {(student?.name ?? '湖').slice(0, 1)}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.profileName, { color: colors.text }]} numberOfLines={1}>
                {student?.name ?? '湖工访客'}
              </Text>
              <Text style={[styles.profileSub, { color: colors.muted }]} numberOfLines={1}>
                {student
                  ? [student.studentId, student.college].filter(Boolean).join(' · ')
                  : '登录后同步学籍与课表'}
              </Text>
            </View>
            <PressableScale onPress={() => router.push('/appearance')} hitSlop={6}>
              <GlassSurface
                blur={false}
                style={styles.profileGlassBtn}
                contentStyle={styles.profileGlassBtnContent}
                intensity={16}
              >
                <Sun size={18} color={colors.indigo} />
              </GlassSurface>
            </PressableScale>
          </View>
        </View>

        <View style={styles.body}>
          <Animated.View
            layout={LinearTransition.springify().damping(30).stiffness(220).mass(1)}
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <PressableScale
              onPress={() => setInfoOpen((open) => !open)}
              style={[
                styles.row,
                !infoOpen && styles.rowLast,
                { borderBottomColor: colors.line },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.indigoSoft }]}>
                <UserRound size={15} color={colors.indigo} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>个人基础信息</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {student
                    ? `${student.name} · ${student.studentId} · ${infoOpen ? '点击收起' : '点击展开'}`
                    : `暂无学籍信息 · ${infoOpen ? '点击收起' : '点击展开'}`}
                </Text>
              </View>
              {infoOpen ? (
                <ChevronUp size={16} color={colors.subtle} />
              ) : (
                <ChevronDown size={16} color={colors.subtle} />
              )}
            </PressableScale>
            {infoOpen ? (
              <Animated.View
                entering={FadeIn.duration(160)}
                exiting={FadeOut.duration(120)}
                style={{ paddingBottom: 4 }}
              >
                {infoRows.map(([label, value], index, rows) => (
                  <View
                    key={label}
                    style={[
                      styles.infoRow,
                      index === rows.length - 1 && styles.infoRowLast,
                      { borderBottomColor: colors.line },
                    ]}
                  >
                    <Text style={styles.infoLabel}>{label}</Text>
                    <Text style={styles.infoValue} numberOfLines={1}>
                      {value}
                    </Text>
                  </View>
                ))}
              </Animated.View>
            ) : null}
          </Animated.View>

          <View style={styles.groupHead}>
            <Text style={styles.groupTitle}>校园账户与服务</Text>
            <Text style={styles.groupMeta}>{accountCount}/5 已连接</Text>
          </View>
          <View
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            {accounts.map((item, index) => {
              const Icon = item.icon
              return (
                <PressableScale
                  key={item.key}
                  onPress={item.onPress}
                  style={[
                    styles.row,
                    index === accounts.length - 1 && styles.rowLast,
                    { borderBottomColor: colors.line },
                  ]}
                >
                  <View style={[styles.rowIcon, { backgroundColor: item.bg }]}>
                    <Icon size={15} color={item.color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowLabel}>{item.label}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {item.sub}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.accountStatusPill,
                      {
                        backgroundColor: item.logged ? colors.greenSoft : colors.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accountAction,
                        { color: item.logged ? colors.green : colors.muted },
                      ]}
                    >
                      {item.status}
                    </Text>
                  </View>
                  <ChevronRight size={15} color={colors.subtle} />
                </PressableScale>
              )
            })}
          </View>

          <Text style={styles.groupTitle}>课表与同步</Text>
          <View
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <PressableScale
              onPress={() => setShowPicker(true)}
              style={[styles.row, { borderBottomColor: colors.line },]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.indigoSoft }]}>
                <CalendarDays size={15} color={colors.indigo} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>学期开始日期</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {semester} · {semesterStart}
                </Text>
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>

            <PressableScale
              onPress={() => router.push('/schedule')}
              style={[styles.row, { borderBottomColor: colors.line },]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.skySoft }]}>
                <Clock3 size={15} color={colors.sky} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>作息时间</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  上午 {schedule.morningStart} · 下午 {schedule.afternoonStart} · 晚上 {schedule.eveningStart}
                </Text>
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>

            <View style={[styles.row, { borderBottomColor: colors.line }]}>
              <View style={[styles.rowIcon, { backgroundColor: colors.indigoSoft }]}>
                <GraduationCap size={15} color={colors.indigo} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>
                  {ehallLogged ? '教务系统' : jwxtDisplayName(jwxtUrl)}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {ehallSyncing
                    ? '正在同步课表…'
                    : ehallLogged
                      ? ehallSyncError || `${hostOfUrl(jwxtUrl)} · 上次同步 ${formatTime(lastSyncAt)}`
                      : '登录办事大厅后自动同步课表'}
                </Text>
              </View>
              <PressableScale
                onPress={() => {
                  if (!ehallLogged) {
                    router.push('/hbeu-login')
                    return
                  }
                  if (!ehallSyncing) syncEhallTimetable()
                }}
                style={[
                  styles.smallBtn,
                  { backgroundColor: colors.indigoSoft },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.indigo }]}>
                  {ehallSyncing ? '同步中' : ehallLogged ? '同步' : '去登录'}
                </Text>
              </PressableScale>
            </View>

            <View style={[styles.row, styles.rowLast]}>
              <View style={[styles.rowIcon, { backgroundColor: colors.greenSoft }]}>
                <Repeat2 size={15} color={colors.green} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>自动同步课表</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  启动时通过办事大厅登录态自动更新
                </Text>
              </View>
              <AnimatedSwitch
                value={autoSync}
                onValueChange={setAutoSync}
                accessibilityLabel="自动同步课表"
              />
            </View>
          </View>

          <Text style={styles.groupTitle}>外观与偏好</Text>
          <View
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <PressableScale
              onPress={() => router.push('/appearance')}
              style={[
                styles.row,
                styles.rowLast,
                { borderBottomColor: colors.line },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.indigoSoft }]}>
                <Sun size={15} color={colors.indigo} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>外观与主题</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {themeLabel}
                </Text>
              </View>
              <View style={styles.themeDots}>
                <View style={[styles.themeDot, { backgroundColor: colors.background, borderColor: colors.line }]} />
                <View style={[styles.themeDot, { backgroundColor: colors.indigo }]} />
                <View style={[styles.themeDot, { backgroundColor: colors.green }]} />
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>
          </View>

          <Text style={styles.groupTitle}>协议与隐私</Text>
          <View
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            {menuRows.map((item, index) => {
              const Icon = item.icon
              return (
                <PressableScale
                  key={item.key}
                  onPress={item.onPress}
                  style={[
                    styles.row,
                    index === menuRows.length - 1 && styles.rowLast,
                    { borderBottomColor: colors.line },
                  ]}
                >
                  <View style={[styles.rowIcon, { backgroundColor: item.bg }]}>
                    <Icon size={15} color={item.color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowLabel}>{item.label}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {item.sub}
                    </Text>
                  </View>
                  <ChevronRight size={15} color={colors.subtle} />
                </PressableScale>
              )
            })}
          </View>

          <Text style={styles.groupTitle}>数据与更新</Text>
          <View
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <View style={[styles.row, { borderBottomColor: colors.line }]}>
              <PressableScale
                onPress={handleVersionTap}
                onLongPress={handleVersionLongPress}
                delayLongPress={5000}
                style={styles.versionTapArea}
              >
                <View style={[styles.rowIcon, { backgroundColor: colors.amber + '22' }]}>
                  <Download size={15} color={colors.amber} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowLabel}>
                    {APP_NAME} v{version.name}（{version.code}）
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {update.checking
                      ? '正在检查更新…'
                      : available && latest
                        ? `发现新版本 v${latest.versionName}`
                        : update.error
                          ? '暂时无法检查更新'
                          : IS_TEST_BUILD
                            ? '已是最新测试版'
                            : '已是最新版本'}
                  </Text>
                </View>
              </PressableScale>
              <PressableScale
                onPress={() => void update.check()}
                disabled={update.checking || update.downloading}
                style={[
                  styles.smallBtn,
                  { backgroundColor: colors.amber + '22' },
                  (update.checking || update.downloading) && { opacity: 0.6 },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.amber }]}>检查更新</Text>
              </PressableScale>
            </View>

            {adminLogin ? (
              <PressableScale
                onPress={() => router.push('/announcement-admin')}
                style={[styles.row, { borderBottomColor: colors.line }]}
              >
                <View style={[styles.rowIcon, { backgroundColor: colors.indigoSoft }]}>
                  <Megaphone size={15} color={colors.indigo} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowLabel}>公告发布后台</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    已验证管理员 · {adminLogin} · 仅本机可见
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>
            ) : null}

            <PressableScale
              onPress={() => {
                void Linking.openURL(PROJECT_URL).catch(() => {
                  appAlert('无法打开链接', '请检查网络后重试，或手动访问 GitHub 搜索 Hiroshi2233/hugongtong。')
                })
              }}
              style={[
                styles.row,
                { borderBottomColor: colors.line },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.greenSoft }]}>
                <FolderGit2 size={15} color={colors.green} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>项目主页</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  GitHub 开源仓库 · Hiroshi2233/hugongtong
                </Text>
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>

            <PressableScale
              onPress={() => {
                void Clipboard.setStringAsync('hiroshi233@foxmail.com')
                  .then(() => appAlert('已复制', '作者邮箱 hiroshi233@foxmail.com 已复制到剪贴板。'))
                  .catch(() => appAlert('复制失败', '请稍后重试。'))
              }}
              style={[
                styles.row,
                { borderBottomColor: colors.line },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.amber + '22' }]}>
                <Mail size={15} color={colors.amber} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>联系方式</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  hiroshi233@foxmail.com · 点击复制
                </Text>
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>


            {available && latest ? (
              <View style={[styles.updateBox, { borderBottomColor: colors.line }]}>
                <Text style={styles.updateTitle}>
                  新版本 {latest.versionName}
                  {latest.size ? ` · ${formatSize(latest.size)}` : ''}
                </Text>
                {updateNotes.map((item, index) => (
                  <Text key={`${index}-${item}`} style={styles.updateNote}>
                    · {item}
                  </Text>
                ))}
                {update.downloading ? (
                  <View style={styles.downloadBox}>
                    <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
                      <View
                        style={[
                          styles.progressBar,
                          { width: `${update.progress}%`, backgroundColor: colors.indigo },
                        ]}
                      />
                    </View>
                    <Text style={styles.progressText}>正在下载 {update.progress}%</Text>
                  </View>
                ) : (
                  <PressableScale
                    onPress={install}
                    style={[
                      styles.updateBtn,
                      { backgroundColor: colors.indigo },
                    ]}
                  >
                    <Download size={14} color={colors.onAccent} />
                    <Text style={[styles.updateBtnText, { color: colors.onAccent }]}>
                      下载并安装更新
                    </Text>
                  </PressableScale>
                )}
              </View>
            ) : null}

            <PressableScale
              onPress={clearCache}
              disabled={clearingCache}
              style={[
                styles.row,
                { borderBottomColor: colors.line }
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.skySoft }]}>
                <Trash2 size={15} color={colors.sky} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowLabel}>清理缓存</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {cacheSize == null
                    ? '每半个月自动清理安装包、网页与临时缓存'
                    : cacheSize > 0
                      ? `当前缓存 ${formatSize(cacheSize)} · 每半个月自动清理`
                      : '暂无缓存 · 每半个月自动清理'}
                </Text>
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>

            <PressableScale
              onPress={confirmLogout}
              style={[
                styles.row,
                styles.rowLast,
                { borderBottomColor: colors.line },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.redSoft }]}>
                <LogOut size={15} color={colors.red} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowLabel, { color: colors.red }]}>清除所有登录信息</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  清除本机保存的登录态、课表与绑定设备
                </Text>
              </View>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>
          </View>

          {!donation.hidden ? (
            <View
              style={[
                styles.listCard,
                { marginTop: 10, backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <PressableScale
                onPress={() => {
                  if (!donation.url) {
                    appAlert('暂未配置链接', '管理员尚未配置捐助链接。')
                    return
                  }
                  void Linking.openURL(donation.url).catch(() => {
                    appAlert('无法打开链接', '请检查网络后重试。')
                  })
                }}
                style={[
                  styles.row,
                  styles.rowLast,
                  { borderBottomColor: colors.line },
                ]}
              >
                <View style={[styles.rowIcon, { backgroundColor: colors.amber + '22' }]}>
                  <HeartHandshake size={15} color={colors.amber} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowLabel}>{donation.text || '捐助开发者'}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    支持开发者继续维护与更新
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>
            </View>
          ) : null}

          {showPicker ? (
            <DateTimePicker
              value={parseISODate(semesterStart)}
              mode="date"
              display="default"
              onChange={onDateChange}
            />
          ) : null}

          <View style={styles.footer}>
            <UserRound size={12} color={colors.subtle} />
            <Text style={styles.footerText}>
              {APP_NAME} · 个人非官方工具 · 数据仅保存在本机
            </Text>
          </View>
        </View>
      </ScrollView>

      <Sheet
        visible={accountSheet !== null}
        onClose={() => setAccountSheet(null)}
        title={accountSheet === 'hotwater' ? '热水账户' : '洗衣账户'}
        subtitle={
          accountSheet === 'hotwater'
            ? '包含趣智热水与慧生活798，可分别登录、进入或退出'
            : '包含 U净洗衣与社慧通洗衣，可分别登录、进入或退出'
        }
      >
        <AccountRow
          icon={Droplets}
          color={colors.sky}
          bg={colors.skySoft}
          title="趣智热水"
          subtitle={qzhq ? `已登录 ${maskPhone(qzhq.telPhone)}` : '未登录 · 宿舍热水 / 直饮水'}
          logged={Boolean(qzhq)}
          show={accountSheet === 'hotwater'}
          onOpen={() => {
            setAccountSheet(null)
            void setUtilityProvider('qzhq')
            router.push({ pathname: '/(tabs)/life', params: { segment: 'water' } })
          }}
          onLogout={() => {
            appAlert('退出趣智热水', '退出后将无法控制热水表与饮水机，设备绑定仍会保留。', [
              { text: '取消', style: 'cancel' },
              {
                text: '退出登录',
                style: 'destructive',
                onPress: () => {
                  void logoutQzhq()
                  setAccountSheet(null)
                },
              },
            ])
          }}
        />
        <AccountRow
          icon={Droplets}
          color={colors.indigo}
          bg={colors.indigoSoft}
          title="慧生活798"
          subtitle={life798 ? `已登录 ${maskPhone(life798.phone)}` : '未登录 · 洗浴 / 饮水'}
          logged={Boolean(life798)}
          show={accountSheet === 'hotwater'}
          onOpen={() => {
            setAccountSheet(null)
            void setUtilityProvider('life798')
            router.push({ pathname: '/(tabs)/life', params: { segment: 'water' } })
          }}
          onLogout={() => {
            appAlert('退出慧生活798', '退出后钱包余额、设备状态与消费记录将不再显示，可随时重新登录。', [
              { text: '取消', style: 'cancel' },
              {
                text: '退出登录',
                style: 'destructive',
                onPress: () => {
                  void logoutLife798()
                  setAccountSheet(null)
                },
              },
            ])
          }}
        />
        <AccountRow
          icon={WashingMachine}
          color={colors.indigo}
          bg={colors.indigoSoft}
          title="U净洗衣"
          subtitle={ujingSession ? `已登录 ${maskPhone(ujingSession.mobile)}` : '未登录 · 支付宝付款'}
          logged={Boolean(ujingSession)}
          show={accountSheet === 'laundry'}
          onOpen={() => {
            setAccountSheet(null)
            void setLaundryProvider('ujing')
            router.push({ pathname: '/(tabs)/life', params: { segment: 'charge' } })
          }}
          onLogout={() => {
            appAlert('退出 U净登录', '退出后将清除本机保存的 U净登录态与未完成订单记录。', [
              { text: '取消', style: 'cancel' },
              {
                text: '退出登录',
                style: 'destructive',
                onPress: () => {
                  void ujingLogout()
                  setAccountSheet(null)
                },
              },
            ])
          }}
        />
        <AccountRow
          icon={Shirt}
          color={colors.sky}
          bg={colors.skySoft}
          title="社慧通洗衣"
          subtitle={shSession ? `已登录 ${maskPhone(shSession.phone)}` : '未登录 · 钱包余额支付'}
          logged={Boolean(shSession)}
          show={accountSheet === 'laundry'}
          onOpen={() => {
            setAccountSheet(null)
            void setLaundryProvider('shehuitong')
            router.push({ pathname: '/(tabs)/life', params: { segment: 'charge' } })
          }}
          onLogout={() => {
            appAlert('退出社慧通登录', '退出后将清除本机保存的社慧通 Cookie 与当前订单记录。', [
              { text: '取消', style: 'cancel' },
              {
                text: '退出登录',
                style: 'destructive',
                onPress: () => {
                  void shLogout()
                  setAccountSheet(null)
                },
              },
            ])
          }}
        />
      </Sheet>
    </View>
  )
}

function AccountRow({
  icon: Icon,
  color,
  bg,
  title,
  subtitle,
  logged,
  show,
  onOpen,
  onLogout,
}: {
  icon: typeof Droplets
  color: string
  bg: string
  title: string
  subtitle: string
  logged: boolean
  show: boolean
  onOpen: () => void
  onLogout: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  if (!show) return null
  return (
    <View style={[styles.accountSheetRow, { borderColor: colors.line, backgroundColor: colors.surfaceAlt }]}>
      <View style={[styles.rowIcon, { backgroundColor: bg }]}>
        <Icon size={15} color={color} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowLabel}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <PressableScale
        onPress={onOpen}
        style={[styles.accountSheetBtn, { backgroundColor: colors.indigoSoft }]}
      >
        <Text style={[styles.accountSheetBtnText, { color: colors.indigo }]}>
          {logged ? '进入' : '去登录'}
        </Text>
      </PressableScale>
      {logged ? (
        <PressableScale
          onPress={onLogout}
          style={[styles.accountSheetBtn, { backgroundColor: colors.redSoft }]}
        >
          <Text style={[styles.accountSheetBtnText, { color: colors.red }]}>退出</Text>
        </PressableScale>
      ) : null}
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    profileHeader: { paddingHorizontal: 16 },
    profileHeaderTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 14 },
    profileAvatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
    profileAvatarText: { fontFamily: 'serif', fontSize: 21, fontWeight: '800' },
    profileName: { fontFamily: 'serif', fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4 },
    profileSub: { marginTop: 3, fontSize: 11, lineHeight: 15, fontWeight: '500' },
    profileGlassBtn: { width: 42, height: 42, borderRadius: 21 },
    profileGlassBtnContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    hero: {
      marginHorizontal: 12,
      paddingHorizontal: 16,
      paddingBottom: 20,
      borderRadius: 26,
      boxShadow: '0px 10px 18px rgba(0,0,0,0.24)',
      overflow: 'hidden',
      position: 'relative',
    },
    heroBlob: {
      position: 'absolute',
      width: 190,
      height: 190,
      borderRadius: 95,
      right: -70,
      top: -75,
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.2)',
    },
    avatarText: { color: '#fff', fontSize: 20, fontWeight: '800' },
    name: { color: '#fff', fontSize: 18, fontWeight: '800' },
    heroBtn: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    body: { paddingHorizontal: 14, marginTop: 12 },
    groupHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 16,
      marginBottom: 8,
      marginHorizontal: 3,
    },
    groupTitle: {
      marginTop: 16,
      marginBottom: 8,
      marginLeft: 3,
      color: colors.text,
      fontFamily: 'serif',
      fontSize: 18,
      lineHeight: 23,
      fontWeight: '700',
    },
    groupMeta: { color: colors.muted, fontFamily: 'sans-serif-medium', fontSize: 11, fontWeight: '600' },
    accountGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
    accountCard: {
      width: '48.6%',
      borderRadius: 19,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 12,
      boxShadow: '0px 5px 12px rgba(0,0,0,0.05)',
    },
    accountTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    accountIcon: {
      width: 28,
      height: 28,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountLabel: { flex: 1, color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 12.5, fontWeight: '700' },
    accountSub: { marginTop: 7, color: colors.muted, fontFamily: 'sans-serif', fontSize: 10 },
    accountActionRow: { flexDirection: 'row', alignItems: 'center', gap: 1, marginTop: 5 },
    accountAction: { fontFamily: 'sans-serif-medium', fontSize: 10, fontWeight: '700' },
    accountStatusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
    accountSheetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 15,
      borderWidth: 1,
      marginTop: 8,
    },
    accountSheetBtn: {
      paddingHorizontal: 9,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountSheetBtnText: { fontFamily: 'sans-serif-medium', fontSize: 10.5, fontWeight: '700' },
    listCard: {
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 13,
      boxShadow: '0px 4px 10px rgba(0,0,0,0.04)',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    rowLast: { borderBottomWidth: 0 },
    rowIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    versionTapArea: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    rowLabel: { color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 13, fontWeight: '700' },
    rowSub: { marginTop: 2, color: colors.muted, fontFamily: 'sans-serif', fontSize: 10.5, lineHeight: 15 },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    infoRowLast: { borderBottomWidth: 0 },
    infoLabel: { color: colors.muted, fontFamily: 'sans-serif', fontSize: 11.5 },
    infoValue: { flex: 1, textAlign: 'right', color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 12, fontWeight: '600' },
    smallBtn: {
      paddingHorizontal: 10,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallBtnText: { fontFamily: 'sans-serif-medium', fontSize: 10.5, fontWeight: '700' },
    themeDots: { flexDirection: 'row', gap: 4, marginRight: 5 },
    themeDot: { width: 12, height: 12, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
    updateBox: {
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    updateTitle: { color: colors.text, fontFamily: 'sans-serif-medium', fontSize: 13, fontWeight: '700' },
    updateNote: { marginTop: 4, color: colors.muted, fontFamily: 'sans-serif', fontSize: 10.5, lineHeight: 15 },
    downloadBox: { marginTop: 9 },
    progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
    progressBar: { height: '100%', borderRadius: 3 },
    progressText: { marginTop: 5, color: colors.muted, fontFamily: 'sans-serif', fontSize: 10.5 },
    updateBtn: {
      marginTop: 9,
      height: 36,
      borderRadius: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    updateBtnText: { fontFamily: 'sans-serif-medium', fontSize: 11.5, fontWeight: '700' },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 18,
    },
    footerText: { color: colors.subtle, fontFamily: 'sans-serif', fontSize: 10.5 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

const ProfileScreenMemo = memo(ProfileScreen)

export default function ProfileTabScreen() {
  return (
    <TabBlurTarget name="profile">
      <ProfileScreenMemo />
    </TabBlurTarget>
  )
}

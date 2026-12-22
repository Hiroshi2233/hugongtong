import { useCallback, useMemo, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker'
import { LinearGradient } from 'expo-linear-gradient'
import {
  CalendarDays,
  ChevronDown,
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
  Repeat2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
  Zap,
} from 'lucide-react-native'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import { useApp } from '../../state/AppProvider'
import { useCharge } from '../../state/ChargeProvider'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import { currentAppVersion, type UpdateManifest } from '../../services/update'
import { hostOfUrl, jwxtDisplayName } from '../../services/jwxt'
import { readLibraryLogin, saveLibraryLogin } from '../../services/library'
import { clearAppCache, getAppCacheSize } from '../../services/cache'
import { requestWebViewCacheClear } from '../../services/webviewCache'
import { isoDate, parseISODate, weekNumberFor } from '../../utils/date'
import { isActive } from '../../utils/course'
import { totalPeriods } from '../../utils/schedule'
import { splitUpdateNotes } from '../../utils/updateNotes'
import { APP_NAME } from '../../config'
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

export default function ProfileScreen() {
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
    hbeu,
    ehallLogged,
    card,
    logoutQzhq,
    logoutHbeu,
    logoutEhall,
  } = useUtility()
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
  const version = currentAppVersion()

  useFocusEffect(
    useCallback(() => {
      let active = true
      void readLibraryLogin().then((logged) => {
        if (active) setLibraryLogged(logged)
      })
      const cacheTimer = setTimeout(() => {
        if (active) setCacheSize(getAppCacheSize())
      }, 60)
      return () => {
        active = false
        clearTimeout(cacheTimer)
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

  const manageQzhq = () => {
    if (!qzhq) {
      router.push('/(tabs)/utility')
      return
    }
    appAlert(
      '趣智后勤热水',
      `已登录：${maskPhone(qzhq.telPhone)}${qzhq.name ? `（${qzhq.name}）` : ''}`,
      [
        { text: '取消', style: 'cancel' },
        { text: '去水电页', onPress: () => router.push('/(tabs)/utility') },
        {
          text: '退出登录',
          style: 'destructive',
          onPress: () => {
            void logoutQzhq()
          },
        },
      ],
    )
  }

  const manageCharge = () => {
    if (!chargeToken) {
      router.push('/(tabs)/charge')
      return
    }
    appAlert(
      '电动车充电',
      `已登录：${chargeUser?.nickname || '湖工后勤生活服务'}\n钱包余额 ¥${Number(chargeBalance || 0).toFixed(2)}`,
      [
        { text: '取消', style: 'cancel' },
        { text: '去充电页', onPress: () => router.push('/(tabs)/charge') },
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
              logoutHbeu(),
              logoutEhall(),
              logoutCharge(),
              saveLibraryLogin(false),
            ]).then(() => router.replace('/(tabs)/timetable'))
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

  const accountCount =
    (hbeu || ehallLogged ? 1 : 0) +
    (qzhq ? 1 : 0) +
    (chargeToken ? 1 : 0) +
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
      key: 'qzhq',
      icon: Droplets,
      label: '趣智热水',
      sub: qzhq ? `已登录 · ${maskPhone(qzhq.telPhone)}` : '宿舍热水 · 直饮水',
      status: qzhq ? '管理' : '登录',
      logged: Boolean(qzhq),
      color: colors.sky,
      bg: colors.skySoft,
      onPress: manageQzhq,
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
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={colors.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + 18 }]}
        >
          <View style={styles.heroBlob} />
          <View style={styles.heroTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(student?.name ?? '湖').slice(0, 1)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name}>{student?.name ?? '湖工访客'}</Text>
            </View>
            <Pressable
              onPress={() => router.push('/appearance')}
              style={({ pressed }) => [styles.heroBtn, pressed && { opacity: 0.75 }]}
            >
              <Sun size={17} color="#fff" />
            </Pressable>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View
            style={[
              styles.listCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <Pressable
              onPress={() => setInfoOpen((open) => !open)}
              style={({ pressed }) => [
                styles.row,
                !infoOpen && styles.rowLast,
                { borderBottomColor: colors.line },
                pressed && { opacity: 0.7 },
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
            </Pressable>
            {infoOpen ? (
              <View style={{ paddingBottom: 4 }}>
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
              </View>
            ) : null}
          </View>

          <View style={styles.groupHead}>
            <Text style={styles.groupTitle}>校园账户与服务</Text>
            <Text style={styles.groupMeta}>{accountCount}/4 已连接</Text>
          </View>
          <View style={styles.accountGrid}>
            {accounts.map((item) => {
              const Icon = item.icon
              return (
                <Pressable
                  key={item.key}
                  onPress={item.onPress}
                  style={({ pressed }) => [
                    styles.accountCard,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                    pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <View style={styles.accountTop}>
                    <View style={[styles.accountIcon, { backgroundColor: item.bg }]}>
                      <Icon size={15} color={item.color} />
                    </View>
                    <Text style={styles.accountLabel} numberOfLines={1}>
                      {item.label}
                    </Text>
                  </View>
                  <Text style={styles.accountSub} numberOfLines={1}>
                    {item.sub}
                  </Text>
                  <View style={styles.accountActionRow}>
                    <Text
                      style={[
                        styles.accountAction,
                        { color: item.logged ? item.color : colors.muted },
                      ]}
                    >
                      {item.status}
                    </Text>
                    <ChevronRight
                      size={11}
                      color={item.logged ? item.color : colors.subtle}
                    />
                  </View>
                </Pressable>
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
            <Pressable
              onPress={() => setShowPicker(true)}
              style={({ pressed }) => [styles.row, { borderBottomColor: colors.line }, pressed && { opacity: 0.7 }]}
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
            </Pressable>

            <Pressable
              onPress={() => router.push('/schedule')}
              style={({ pressed }) => [styles.row, { borderBottomColor: colors.line }, pressed && { opacity: 0.7 }]}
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
            </Pressable>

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
              <Pressable
                onPress={() => {
                  if (!ehallLogged) {
                    router.push('/hbeu-login')
                    return
                  }
                  if (!ehallSyncing) syncEhallTimetable()
                }}
                style={({ pressed }) => [
                  styles.smallBtn,
                  { backgroundColor: colors.indigoSoft },
                  pressed && { opacity: 0.65 },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.indigo }]}>
                  {ehallSyncing ? '同步中' : ehallLogged ? '同步' : '去登录'}
                </Text>
              </Pressable>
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
              <Switch
                value={autoSync}
                onValueChange={setAutoSync}
                trackColor={{ false: colors.line, true: colors.indigo }}
                thumbColor={colors.onAccent}
                ios_backgroundColor={colors.line}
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
            <Pressable
              onPress={() => router.push('/appearance')}
              style={({ pressed }) => [
                styles.row,
                styles.rowLast,
                { borderBottomColor: colors.line },
                pressed && { opacity: 0.7 },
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
            </Pressable>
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
                <Pressable
                  key={item.key}
                  onPress={item.onPress}
                  style={({ pressed }) => [
                    styles.row,
                    index === menuRows.length - 1 && styles.rowLast,
                    { borderBottomColor: colors.line },
                    pressed && { opacity: 0.7 },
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
                </Pressable>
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
                        : '已是最新版本'}
                </Text>
              </View>
              <Pressable
                onPress={() => void update.check()}
                disabled={update.checking || update.downloading}
                style={({ pressed }) => [
                  styles.smallBtn,
                  { backgroundColor: colors.amber + '22' },
                  (update.checking || update.downloading || pressed) && { opacity: 0.6 },
                ]}
              >
                <Text style={[styles.smallBtnText, { color: colors.amber }]}>检查更新</Text>
              </Pressable>
            </View>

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
                  <Pressable
                    onPress={install}
                    style={({ pressed }) => [
                      styles.updateBtn,
                      { backgroundColor: colors.indigo },
                      pressed && { opacity: 0.82 },
                    ]}
                  >
                    <Download size={14} color={colors.onAccent} />
                    <Text style={[styles.updateBtnText, { color: colors.onAccent }]}>
                      下载并安装更新
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : null}

            <Pressable
              onPress={clearCache}
              disabled={clearingCache}
              style={({ pressed }) => [
                styles.row,
                { borderBottomColor: colors.line },
                (pressed || clearingCache) && { opacity: 0.6 },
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
            </Pressable>

            <Pressable
              onPress={confirmLogout}
              style={({ pressed }) => [
                styles.row,
                styles.rowLast,
                { borderBottomColor: colors.line },
                pressed && { opacity: 0.7 },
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
            </Pressable>
          </View>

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
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    hero: {
      paddingHorizontal: 16,
      paddingBottom: 42,
      borderBottomLeftRadius: 30,
      borderBottomRightRadius: 30,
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
    body: { paddingHorizontal: 14, marginTop: -24 },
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
      color: colors.muted,
      fontSize: 10.5,
      fontWeight: '800',
    },
    groupMeta: { color: colors.muted, fontSize: 9, fontWeight: '700' },
    accountGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
    accountCard: {
      width: '48.6%',
      borderRadius: 19,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 12,
      shadowColor: colors.shadow,
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 5 },
      elevation: 2,
    },
    accountTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    accountIcon: {
      width: 28,
      height: 28,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountLabel: { flex: 1, color: colors.text, fontSize: 11, fontWeight: '800' },
    accountSub: { marginTop: 8, color: colors.muted, fontSize: 8.5 },
    accountActionRow: { flexDirection: 'row', alignItems: 'center', gap: 1, marginTop: 5 },
    accountAction: { fontSize: 8.5, fontWeight: '800' },
    listCard: {
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 13,
      shadowColor: colors.shadow,
      shadowOpacity: 0.04,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 1,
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
    rowLabel: { color: colors.text, fontSize: 11, fontWeight: '800' },
    rowSub: { marginTop: 2, color: colors.muted, fontSize: 8.5, lineHeight: 13 },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    infoRowLast: { borderBottomWidth: 0 },
    infoLabel: { color: colors.muted, fontSize: 10 },
    infoValue: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 10, fontWeight: '600' },
    smallBtn: {
      paddingHorizontal: 10,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallBtnText: { fontSize: 9, fontWeight: '800' },
    themeDots: { flexDirection: 'row', gap: 4, marginRight: 5 },
    themeDot: { width: 12, height: 12, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
    updateBox: {
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    updateTitle: { color: colors.text, fontSize: 10.5, fontWeight: '800' },
    updateNote: { marginTop: 4, color: colors.muted, fontSize: 8.5, lineHeight: 14 },
    downloadBox: { marginTop: 9 },
    progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
    progressBar: { height: '100%', borderRadius: 3 },
    progressText: { marginTop: 5, color: colors.muted, fontSize: 8.5 },
    updateBtn: {
      marginTop: 9,
      height: 36,
      borderRadius: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    updateBtnText: { fontSize: 10, fontWeight: '800' },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 18,
    },
    footerText: { color: colors.subtle, fontSize: 8.5 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

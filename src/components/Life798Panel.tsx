import { useEffect, useMemo, useState } from 'react'
import { PressableScale } from './PressableScale'
import { router } from 'expo-router'
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {
  AlertTriangle,
  Check,
  GlassWater,
  Play,
  Plus,
  RefreshCw,
  ScanLine,
  ShowerHead,
  Square,
  Trash2,
} from 'lucide-react-native'
import { appAlert } from './AppDialog'
import { SectionHeader, Sheet } from './ui'
import { useTheme } from '../state/ThemeProvider'
import { useUtility, type UtilityProviderId } from '../state/UtilityProvider'
import {
  captchaDataUri,
  parseLife798DeviceId,
  type Life798Device,
  type Life798WaterKind,
} from '../services/life798'
import type { ThemeColors } from '../theme'
import { friendlyError } from '../utils/errors'
import { setScanHandler } from '../utils/scanEvents'


function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

function formatBillTime(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}月${pad(d.getDate())}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function kindLabel(kind: Life798WaterKind): string {
  return kind === 'bath' ? '洗浴' : '饮水'
}

export function ProviderSwitchSheet({
  visible,
  current,
  onSelect,
  onClose,
}: {
  visible: boolean
  current: UtilityProviderId
  onSelect: (next: UtilityProviderId) => void
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="切换用水服务"
      subtitle="选择要查看和控制的用水服务，电费全校通用，可随时切换"
    >
      <PressableScale
        onPress={() => onSelect('qzhq')}
        style={[styles.option, current === 'qzhq' && styles.optionActive]}
      >
        <View style={[styles.optionIcon, { backgroundColor: colors.greenSoft }]}>
          <ShowerHead size={19} color={colors.green} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.optionTitle}>趣智后勤热水</Text>
          <Text style={styles.optionSub}>知行公寓 · 宿舍用水 / 饮用水 / 电费</Text>
        </View>
        {current === 'qzhq' ? (
          <View style={[styles.optionCheck, { backgroundColor: colors.green }]}>
            <Check size={12} color="#fff" />
          </View>
        ) : null}
      </PressableScale>
      <PressableScale
        onPress={() => onSelect('life798')}
        style={[styles.option, current === 'life798' && styles.optionActive]}
      >
        <View style={[styles.optionIcon, { backgroundColor: colors.indigoSoft }]}>
          <GlassWater size={19} color={colors.indigo} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.optionTitle}>慧生活798</Text>
          <Text style={styles.optionSub}>
            洗浴 / 饮水设备 · 钱包与消费{'\n'}
            <Text style={{ color: colors.green, fontWeight: '800' }}>
              电费全校通用，与原来完全一致
            </Text>
          </Text>
        </View>
        {current === 'life798' ? (
          <View style={[styles.optionCheck, { backgroundColor: colors.green }]}>
            <Check size={12} color="#fff" />
          </View>
        ) : null}
      </PressableScale>
      <Text style={styles.sheetNote}>
        会记住上次选择；慧生活798 需单独登录，登录态仅保存在本机；电费共用同一套一卡通账号与电费房间。
      </Text>
    </Sheet>
  )
}

export function Life798Panel({ kind }: { kind: Life798WaterKind }) {
  const { colors } = useTheme()
  const styles = useStyles()
  const {
    life798,
    life798Devices,
    life798Statuses,
    life798Bills,
    life798Stats,
    life798Active,
    life798Loading,
    life798Error,
    refreshLife798,
    startLife798,
    stopLife798,
  } = useUtility()
  const [loginOpen, setLoginOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [tick, setTick] = useState(() => Date.now())

  useEffect(() => {
    if (!life798Active) return undefined
    const timer = setInterval(() => setTick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [life798Active])

  const devices = useMemo(
    () => life798Devices.filter((item) => item.kind === kind || item.kind === 'unknown'),
    [life798Devices, kind],
  )
  const recentBills = useMemo(
    () => life798Bills.filter((bill) => bill.kind === kind).slice(0, 5),
    [life798Bills, kind],
  )
  const label = kindLabel(kind)

  const askStart = (device: Life798Device) => {
    const controlKind: Life798WaterKind =
      device.kind === 'unknown' ? kind : device.kind
    const actionLabel = kindLabel(controlKind)
    appAlert(`开始${actionLabel}`, `将启动「${device.name}」并开始计费，请确认设备已就绪。`, [
      { text: '取消', style: 'cancel' },
      {
        text: `开始${actionLabel}`,
        onPress: () => {
          if (busyId) return
          setBusyId(device.id)
          void startLife798(device.id, controlKind)
            .catch((err) =>
              appAlert('开启失败', friendlyError(err, '设备暂不可用，请稍后重试。')),
            )
            .finally(() => setBusyId(null))
        },
      },
    ])
  }

  const askStop = (device: Life798Device) => {
    const controlKind: Life798WaterKind =
      life798Active?.kind ?? (device.kind === 'unknown' ? kind : device.kind)
    const actionLabel = kindLabel(controlKind)
    appAlert(`停止${actionLabel}`, '停止后将结束本次用水并结算费用，确认已经用完并停止吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '停止',
        style: 'destructive',
        onPress: () => {
          if (busyId) return
          setBusyId(device.id)
          void stopLife798(device.id, controlKind)
            .catch((err) =>
              appAlert('停止失败', friendlyError(err, '请稍后重试或刷新设备状态。')),
            )
            .finally(() => setBusyId(null))
        },
      },
    ])
  }

  if (!life798) {
    return (
      <View>
        {life798Error ? (
          <View style={styles.warnBox}>
            <AlertTriangle size={14} color={colors.amber} />
            <Text style={styles.warnText}>{life798Error}</Text>
          </View>
        ) : null}
        <View style={styles.loginCard}>
          <View style={[styles.loginIcon, { backgroundColor: colors.skySoft }]}>
            <GlassWater size={27} color={colors.sky} />
          </View>
          <Text style={styles.loginTitle}>登录慧生活798</Text>
          <Text style={styles.loginText}>
            使用手机号 + 图形验证码 + 短信验证码登录，即可查看钱包余额、洗浴/饮水设备与消费记录。
          </Text>
          <PressableScale onPress={() => setLoginOpen(true)} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>登录慧生活798</Text>
          </PressableScale>
          <Text style={styles.loginFootnote}>第三方非官方接入 · 登录态仅保存在本机</Text>
        </View>
        <Life798LoginSheet visible={loginOpen} onClose={() => setLoginOpen(false)} />
      </View>
    )
  }

  return (
    <View>
      {life798Error ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={colors.amber} />
          <Text style={styles.warnText}>{life798Error}</Text>
          <PressableScale onPress={() => void refreshLife798()} hitSlop={6}>
            <Text style={styles.warnAction}>重试</Text>
          </PressableScale>
        </View>
      ) : null}

      {life798Loading && !devices.length && !recentBills.length ? (
        <View style={styles.loadingCard}>
          <ActivityIndicator size="small" color={colors.sky} />
          <Text style={styles.loadingText}>正在读取慧生活798数据…</Text>
        </View>
      ) : devices.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.skySoft }]}>
            {kind === 'bath' ? (
              <ShowerHead size={24} color={colors.sky} />
            ) : (
              <GlassWater size={24} color={colors.sky} />
            )}
          </View>
          <Text style={styles.emptyTitle}>暂无{label}设备</Text>
          <Text style={styles.emptyText}>
            请刷新设备列表，或添加设备编号 / 扫码添加已收藏设备。
          </Text>
          <View style={styles.emptyActions}>
            <PressableScale
              onPress={() => void refreshLife798()}
              style={[styles.softBtn, life798Loading && { opacity: 0.6 }]}
              disabled={life798Loading}
            >
              {life798Loading ? (
                <ActivityIndicator size="small" color={colors.indigo} />
              ) : (
                <RefreshCw size={13} color={colors.indigo} />
              )}
              <Text style={styles.softBtnText}>刷新</Text>
            </PressableScale>
            <PressableScale onPress={() => setManageOpen(true)} style={styles.primarySmallBtn}>
              <Plus size={13} color={colors.onAccent} />
              <Text style={styles.primarySmallBtnText}>添加设备</Text>
            </PressableScale>
          </View>
        </View>
      ) : (
        devices.map((device) => (
          <Life798DeviceCard
            key={device.id}
            device={device}
            tabKind={kind}
            active={life798Active}
            status={life798Statuses[device.id]}
            busy={busyId === device.id}
            tick={tick}
            onStart={() => askStart(device)}
            onStop={() => askStop(device)}
            onManage={() => setManageOpen(true)}
          />
        ))
      )}

      <View style={styles.localStatsCard}>
        <View style={styles.localStatsHead}>
          <Text style={styles.localStatsTitle}>本地消费统计</Text>
          <Text style={styles.localStatsHint}>基于已获取账单</Text>
        </View>
        <Text style={[styles.localStatsHint, { marginBottom: 8 }]}>
          798 控水扣费走一卡通，余额以页面顶部「一卡通余额」为准
        </Text>
        <View style={styles.statsRow}>
          <StatItem label="今日" value={life798Stats ? `¥${life798Stats.today.toFixed(2)}` : '--'} accent />
          <StatItem label="本月" value={life798Stats ? `¥${life798Stats.month.toFixed(2)}` : '--'} />
          <StatItem label="今年" value={life798Stats ? `¥${life798Stats.year.toFixed(2)}` : '--'} />
        </View>
      </View>

      <SectionHeader title={`最近${label}消费`} />
      {recentBills.length ? (
        <View style={styles.listCard}>
          {recentBills.map((bill, index) => (
            <View
              key={bill.id}
              style={[
                styles.billRow,
                index === recentBills.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={[styles.billIcon, { backgroundColor: colors.skySoft }]}>
                {bill.kind === 'bath' ? (
                  <ShowerHead size={15} color={colors.sky} />
                ) : (
                  <GlassWater size={15} color={colors.sky} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.billTitle} numberOfLines={1}>
                  {bill.title}
                </Text>
                <Text style={styles.billSub}>
                  {formatBillTime(bill.timeMs)} · {kindLabel(bill.kind)}
                </Text>
              </View>
              <Text style={styles.billAmount}>-¥{bill.amount.toFixed(2)}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.emptySmall}>
          <Text style={styles.emptyText}>暂无{label}消费记录</Text>
        </View>
      )}

      <View style={styles.remindBox}>
        <AlertTriangle size={14} color={colors.amber} />
        <Text style={styles.remindText}>
          操作提醒：开始/停止会真实出水并计费，需二次确认；积分任务与自动充值不接入。
        </Text>
      </View>

      <Life798ManageSheet visible={manageOpen} onClose={() => setManageOpen(false)} />
    </View>
  )
}

function Life798DeviceCard({
  device,
  tabKind,
  active,
  status,
  busy,
  tick,
  onStart,
  onStop,
  onManage,
}: {
  device: Life798Device
  tabKind: Life798WaterKind
  active: { deviceId: string; kind: Life798WaterKind; startedAt: number } | null
  status: boolean | null | undefined
  busy: boolean
  tick: number
  onStart: () => void
  onStop: () => void
  onManage: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const label = kindLabel(tabKind)
  const isActive = active?.deviceId === device.id
  const elapsed = isActive && active ? Math.max(0, tick - active.startedAt) : 0
  const pill = isActive
    ? { text: '正在使用', fg: colors.green, bg: colors.greenSoft }
    : status === true
      ? { text: '空闲', fg: colors.green, bg: colors.greenSoft }
      : status === false
        ? { text: '使用中', fg: colors.amber, bg: colors.amber + '22' }
        : { text: '状态未知', fg: colors.muted, bg: colors.surfaceAlt }

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={[styles.deviceIcon, { backgroundColor: colors.skySoft }]}>
          {tabKind === 'bath' ? (
            <ShowerHead size={20} color={colors.sky} />
          ) : (
            <GlassWater size={20} color={colors.sky} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {device.name}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {isActive ? `已用时 ${formatClock(elapsed)} · 停止后结算` : `设备号 ${device.id}`}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
          <View style={[styles.pillDot, { backgroundColor: pill.fg }]} />
          <Text style={[styles.pillText, { color: pill.fg }]}>{pill.text}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        {isActive ? (
          <PressableScale
            onPress={onStop}
            disabled={busy}
            style={[styles.actionBtn, styles.stopBtn, busy && { opacity: 0.6 }]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.red} />
            ) : (
              <Square size={14} color={colors.red} fill={colors.red} />
            )}
            <Text style={styles.stopBtnText}>停止{label}</Text>
          </PressableScale>
        ) : (
          <PressableScale
            onPress={onStart}
            disabled={busy || Boolean(active)}
            style={[
              styles.actionBtn,
              styles.startBtn,
              (busy || Boolean(active)) && { opacity: 0.55 },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Play size={14} color={colors.onAccent} fill={colors.onAccent} />
            )}
            <Text style={styles.startBtnText}>
              {active ? '其他设备使用中' : `开始${label}`}
            </Text>
          </PressableScale>
        )}
        <PressableScale onPress={onManage} style={[styles.actionBtn, styles.manageBtn]}>
          <Text style={styles.manageBtnText}>管理</Text>
        </PressableScale>
      </View>
    </View>
  )
}

function StatItem({
  label,
  value,
  accent = false,
}: {
  label: string
  value: string
  accent?: boolean
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, accent && { color: colors.green }]}>{value}</Text>
    </View>
  )
}

function Life798LoginSheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const {
    life798Captcha,
    clearLife798Error,
    requestLife798Captcha,
    sendLife798Code,
    loginLife798,
  } = useUtility()
  const [phone, setPhone] = useState('')
  const [graph, setGraph] = useState('')
  const [sms, setSms] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [captchaBusy, setCaptchaBusy] = useState(false)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return undefined
    let cancelled = false
    const resetTimer = setTimeout(() => {
      clearLife798Error()
      setError(null)
      setHint(null)
      setGraph('')
      setSms('')
      setCountdown(0)
      setCaptchaBusy(true)
    }, 0)
    void requestLife798Captcha()
      .catch((err) => {
        if (!cancelled) setError(friendlyError(err, '图形验证码加载失败，请重试。'))
      })
      .finally(() => {
        if (!cancelled) setCaptchaBusy(false)
      })
    return () => {
      cancelled = true
      clearTimeout(resetTimer)
    }
  }, [visible, clearLife798Error, requestLife798Captcha])

  useEffect(() => {
    if (countdown <= 0) return undefined
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  const validPhone = /^1\d{10}$/.test(phone.trim())
  const canSend =
    validPhone &&
    graph.trim().length >= 3 &&
    Boolean(life798Captcha) &&
    !sending &&
    countdown <= 0
  const canLogin = validPhone && sms.trim().length >= 4 && !busy

  const loadCaptcha = () => {
    if (captchaBusy) return
    setError(null)
    setCaptchaBusy(true)
    void requestLife798Captcha()
      .catch((err) => setError(friendlyError(err, '图形验证码加载失败，请重试。')))
      .finally(() => setCaptchaBusy(false))
  }

  const onSend = async () => {
    if (!canSend) return
    setSending(true)
    setError(null)
    setHint(null)
    try {
      await sendLife798Code(phone.trim(), graph.trim())
      setCountdown(60)
      setHint('短信验证码已发送，请注意查收（可能有延迟）。')
    } catch (err) {
      setError(friendlyError(err, '短信验证码发送失败，请稍后重试。'))
    } finally {
      setSending(false)
    }
  }

  const onLogin = async () => {
    if (!canLogin) return
    setBusy(true)
    setError(null)
    try {
      await loginLife798(phone.trim(), sms.trim())
      setSms('')
      onClose()
    } catch (err) {
      setError(friendlyError(err, '验证码错误或已过期，请重新获取。'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="登录慧生活798"
      subtitle="手机号 + 图形验证码 + 短信验证码"
    >
      <Text style={styles.inputLabel}>手机号</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={phone}
          onChangeText={(value) => {
            setPhone(value.replace(/\D/g, ''))
            setHint(null)
          }}
          placeholder="请输入手机号"
          placeholderTextColor={colors.subtle}
          keyboardType="number-pad"
          maxLength={11}
          editable={!busy}
          style={styles.input}
        />
      </View>
      <Text style={styles.inputLabel}>图形验证码</Text>
      <View style={styles.captchaRow}>
        <View style={[styles.inputWrap, { flex: 1, marginBottom: 0 }]}>
          <TextInput
            value={graph}
            onChangeText={setGraph}
            placeholder="输入图中字符"
            placeholderTextColor={colors.subtle}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            editable={!busy}
            style={styles.input}
          />
        </View>
        <PressableScale onPress={loadCaptcha} disabled={captchaBusy} style={styles.captchaBox}>
          {life798Captcha ? (
            <Image
              key={`${life798Captcha.doubleRandom}-${life798Captcha.timestamp}`}
              source={{ uri: captchaDataUri(life798Captcha.imageBase64) }}
              style={styles.captchaImg}
              resizeMode="contain"
            />
          ) : captchaBusy ? (
            <ActivityIndicator size="small" color={colors.sky} />
          ) : (
            <Text style={styles.captchaPlaceholder}>点击获取</Text>
          )}
        </PressableScale>
        <PressableScale
          onPress={loadCaptcha}
          disabled={captchaBusy}
          style={styles.captchaRefresh}
          hitSlop={6}
        >
          {captchaBusy ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <RefreshCw size={15} color={colors.indigo} />
          )}
        </PressableScale>
      </View>
      <Text style={styles.captchaHint}>看不清？点击图片或右侧刷新按钮换一张</Text>
      <Text style={styles.inputLabel}>短信验证码</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={sms}
          onChangeText={setSms}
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
          disabled={!canSend}
          style={[styles.codeBtn, !canSend && { opacity: 0.5 }]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <Text style={styles.codeBtnText}>
              {countdown > 0 ? `${countdown}s 后重发` : '发送短信'}
            </Text>
          )}
        </PressableScale>
      </View>
      {hint ? <Text style={styles.hintText}>{hint}</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <PressableScale
        onPress={() => void onLogin()}
        disabled={!canLogin}
        style={[styles.loginBtn, !canLogin && { opacity: 0.45 }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.onAccent} />
        ) : (
          <Text style={styles.loginBtnText}>登录</Text>
        )}
      </PressableScale>
      <Text style={styles.loginNote}>
        慧生活798 为独立账号，与趣智后勤、一卡通互不通用；为第三方非官方接入，登录态仅保存在本机安全存储。
      </Text>
    </Sheet>
  )
}

function Life798ManageSheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const {
    life798,
    life798Devices,
    life798Active,
    addLife798Device,
    removeLife798Device,
    refreshLife798,
  } = useUtility()
  const [deviceId, setDeviceId] = useState('')
  const [adding, setAdding] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return undefined
    const timer = setTimeout(() => {
      setDeviceId('')
      setError(null)
      setHint(null)
      setAdding(false)
      setRemovingId(null)
    }, 0)
    return () => clearTimeout(timer)
  }, [visible])

  if (!life798) return null

  const addById = async (raw: string) => {
    const id = parseLife798DeviceId(raw)
    if (!id) {
      setError('请输入有效的设备编号')
      return
    }
    setAdding(true)
    setError(null)
    setHint(null)
    try {
      await addLife798Device(id)
      setDeviceId('')
      setHint(`设备 ${id} 已添加，收藏列表已刷新`)
    } catch (err) {
      setError(friendlyError(err, '添加设备失败，请检查设备编号后重试。'))
    } finally {
      setAdding(false)
    }
  }

  const scanToAdd = () => {
    onClose()
    setScanHandler((text) => {
      const id = parseLife798DeviceId(text)
      if (!id) {
        appAlert('无法识别设备', '二维码中没有找到有效的设备编号，请改用管理页手动输入。')
        return
      }
      void addLife798Device(id)
        .then(() => appAlert('已添加设备', `设备 ${id} 已添加到收藏列表。`))
        .catch((err) =>
          appAlert('添加失败', friendlyError(err, '请检查设备编号后重试。')),
        )
    })
    router.push({
      pathname: '/scan',
      params: {
        title: '扫码添加 798 设备',
        hint: '扫描慧生活798设备上的二维码，或手动输入设备编号',
      },
    })
  }

  const askRemove = (device: Life798Device) => {
    if (life798Active?.deviceId === device.id) {
      appAlert('无法移除', '设备正在使用中，请先停止后再移除。')
      return
    }
    appAlert('移除收藏设备', `仅从慧生活798收藏列表移除「${device.name}」，不影响设备本身。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '移除',
        style: 'destructive',
        onPress: () => {
          setRemovingId(device.id)
          setError(null)
          setHint(null)
          void removeLife798Device(device.id)
            .then(() => setHint('设备已移除'))
            .catch((err) =>
              setError(friendlyError(err, '移除设备失败，请稍后重试。')),
            )
            .finally(() => setRemovingId(null))
        },
      },
    ])
  }

  const onRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    setError(null)
    setHint(null)
    try {
      await refreshLife798()
      setHint('设备、钱包与账单已刷新')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="慧生活798 设备管理"
      subtitle="管理收藏设备；账号与电费在「我的 → 热水账户」中管理"
    >
      <Text style={styles.inputLabel}>添加设备编号</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={deviceId}
          onChangeText={setDeviceId}
          placeholder="输入或粘贴设备编号 / 二维码内容"
          placeholderTextColor={colors.subtle}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!adding}
          style={styles.input}
        />
        <PressableScale
          onPress={() => void addById(deviceId)}
          disabled={!deviceId.trim() || adding}
          style={[styles.codeBtn, (!deviceId.trim() || adding) && { opacity: 0.5 }]}
        >
          {adding ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <Text style={styles.codeBtnText}>添加</Text>
          )}
        </PressableScale>
      </View>
      <PressableScale onPress={scanToAdd} style={styles.scanAddBtn}>
        <ScanLine size={15} color={colors.indigo} />
        <Text style={styles.scanAddText}>扫码添加设备</Text>
      </PressableScale>

      {hint ? <Text style={styles.hintText}>{hint}</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <SectionHeader title={`已收藏设备（${life798Devices.length}）`} />
      {life798Devices.length ? (
        <View style={styles.deviceList}>
          {life798Devices.map((device, index) => {
            const removing = removingId === device.id
            const isActive = life798Active?.deviceId === device.id
            return (
              <View
                key={device.id}
                style={[
                  styles.deviceManageRow,
                  index === life798Devices.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={[styles.manageDeviceIcon, { backgroundColor: colors.skySoft }]}>
                  {device.kind === 'bath' ? (
                    <ShowerHead size={16} color={colors.sky} />
                  ) : (
                    <GlassWater size={16} color={colors.sky} />
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.deviceManageName} numberOfLines={1}>
                    {device.name}
                  </Text>
                  <Text style={styles.deviceManageSub} numberOfLines={1}>
                    {device.id} · {isActive ? '正在使用' : device.kind === 'unknown' ? '类型按名称推断' : kindLabel(device.kind)}
                  </Text>
                </View>
                <PressableScale
                  onPress={() => askRemove(device)}
                  disabled={removing}
                  style={[
                    styles.removeBtn,
                    (removing || isActive) && { opacity: 0.45 },
                  ]}
                  hitSlop={6}
                >
                  {removing ? (
                    <ActivityIndicator size="small" color={colors.red} />
                  ) : (
                    <Trash2 size={15} color={colors.red} />
                  )}
                </PressableScale>
              </View>
            )
          })}
        </View>
      ) : (
        <View style={styles.emptySmall}>
          <Text style={styles.emptyText}>还没有收藏设备，可在上方输入设备编号或扫码添加</Text>
        </View>
      )}

      <PressableScale
        onPress={() => void onRefresh()}
        disabled={refreshing}
        style={[styles.loginBtn, { backgroundColor: colors.indigoSoft }, refreshing && { opacity: 0.6 }]}
      >
        {refreshing ? (
          <ActivityIndicator size="small" color={colors.indigo} />
        ) : (
          <RefreshCw size={15} color={colors.indigo} />
        )}
        <Text style={[styles.loginBtnText, { color: colors.indigo }]}>
          {refreshing ? '正在刷新…' : '刷新设备、钱包与账单'}
        </Text>
      </PressableScale>
      <Text style={styles.loginNote}>
        操作会直接请求慧生活798服务；开始/停止可能产生真实费用，请核对设备后再操作。
      </Text>
    </Sheet>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      padding: 12,
      marginTop: 8,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surfaceAlt,
    },
    optionActive: {
      borderColor: colors.green,
      backgroundColor: colors.greenSoft,
    },
    optionIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    optionSub: { marginTop: 2, color: colors.muted, fontSize: 9.5, lineHeight: 14 },
    optionCheck: {
      width: 21,
      height: 21,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetNote: {
      marginTop: 11,
      marginBottom: 4,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      lineHeight: 14,
      textAlign: 'center',
    },
    loginCard: {
      marginTop: 14,
      padding: 22,
      alignItems: 'center',
      borderRadius: 22,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    loginIcon: {
      width: 56,
      height: 56,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loginTitle: { marginTop: 12, color: colors.text, fontSize: 15, fontWeight: '800' },
    loginText: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      lineHeight: 17,
      textAlign: 'center',
    },
    primaryBtn: {
      marginTop: 16,
      height: 46,
      paddingHorizontal: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
    },
    primaryBtnText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
    loginFootnote: { marginTop: 10, color: colors.subtle, fontSize: 9 },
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
    loadingCard: {
      marginTop: 14,
      paddingVertical: 26,
      alignItems: 'center',
      gap: 8,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    loadingText: { color: colors.muted, fontSize: 10.5 },
    emptyCard: {
      marginTop: 14,
      padding: 22,
      alignItems: 'center',
      borderRadius: 22,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: { marginTop: 11, color: colors.text, fontSize: 14, fontWeight: '800' },
    emptyText: {
      marginTop: 5,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif',
      lineHeight: 16,
      textAlign: 'center',
    },
    emptyActions: { flexDirection: 'row', gap: 9, marginTop: 14 },
    softBtn: {
      height: 38,
      paddingHorizontal: 15,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.indigoSoft,
    },
    softBtnText: { color: colors.indigo, fontSize: 11, fontWeight: '800' },
    primarySmallBtn: {
      height: 38,
      paddingHorizontal: 15,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.indigo,
    },
    primarySmallBtnText: { color: colors.onAccent, fontSize: 11, fontWeight: '800' },
    card: {
      marginTop: 14,
      padding: 14,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      boxShadow: '0px 6px 14px rgba(0,0,0,0.06)',
    },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    deviceIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    cardSub: { marginTop: 3, color: colors.muted, fontSize: 9.5 },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
    },
    pillDot: { width: 5, height: 5, borderRadius: 3 },
    pillText: { fontSize: 9, fontWeight: '800' },
    actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    actionBtn: {
      height: 40,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    startBtn: { flex: 1.4, backgroundColor: colors.indigo },
    startBtnText: { color: colors.onAccent, fontSize: 12, fontWeight: '800' },
    stopBtn: { flex: 1.4, backgroundColor: colors.redSoft },
    stopBtnText: { color: colors.red, fontSize: 12, fontWeight: '800' },
    manageBtn: { flex: 1, backgroundColor: colors.surfaceAlt },
    manageBtnText: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    localStatsCard: {
      marginTop: 12,
      padding: 13,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    localStatsHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    localStatsTitle: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    localStatsHint: { color: colors.subtle, fontSize: 9 },
    statsRow: { flexDirection: 'row', gap: 8 },
    statLabel: { color: colors.muted, fontSize: 9 },
    statValue: { marginTop: 3, color: colors.text, fontSize: 15, fontWeight: '800' },
    listCard: {
      borderRadius: 17,
      paddingHorizontal: 13,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    billRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    billIcon: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    billTitle: { color: colors.text, fontSize: 11, fontWeight: '700' },
    billSub: { marginTop: 2, color: colors.subtle, fontSize: 9 },
    billAmount: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    emptySmall: {
      padding: 15,
      borderRadius: 17,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    remindBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 12,
      padding: 10,
      borderRadius: 13,
      backgroundColor: colors.amber + '1c',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.amber + '55',
    },
    remindText: { flex: 1, color: colors.amber, fontSize: 9.5, lineHeight: 15, fontWeight: '600' },
    accountStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    accountStripText: { flex: 1, color: colors.muted, fontSize: 10, fontWeight: '600' },
    inputLabel: {
      marginTop: 6,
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
    captchaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    captchaBox: {
      width: 106,
      height: 46,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    captchaImg: { width: 102, height: 44 },
    captchaPlaceholder: { color: colors.muted, fontSize: 9.5, fontWeight: '700' },
    captchaRefresh: {
      width: 40,
      height: 46,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    captchaHint: { marginTop: 5, color: colors.subtle, fontSize: 8.5 },
    hintText: { color: colors.green, fontSize: 9.5, marginTop: 2 },
    errorText: { color: colors.red, fontSize: 9.5, marginTop: 4 },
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
    logoutBtn: {
      marginTop: 10,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.redSoft,
    },
    logoutBtnText: { color: colors.red, fontSize: 12, fontWeight: '700' },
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
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    accountLabel: { color: colors.muted, fontSize: 10.5 },
    accountValue: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 11, fontWeight: '700' },
    scanAddBtn: {
      height: 40,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
      marginBottom: 4,
    },
    scanAddText: { color: colors.indigo, fontSize: 11, fontWeight: '800' },
    deviceList: {
      borderRadius: 16,
      paddingHorizontal: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    deviceManageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    manageDeviceIcon: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deviceManageName: { color: colors.text, fontSize: 11, fontWeight: '700' },
    deviceManageSub: { marginTop: 2, color: colors.subtle, fontSize: 8.5 },
    removeBtn: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.redSoft,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

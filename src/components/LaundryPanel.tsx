import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  ScanLine,
  Shirt,
  Trash2,
  WashingMachine,
} from 'lucide-react-native'
import * as Clipboard from 'expo-clipboard'
import { appAlert } from './AppDialog'
import { showToast } from './Toast'
import { GlassSurface } from './PaperUI'
import { PressableScale } from './PressableScale'
import { Sheet } from './ui'
import { useTheme } from '../state/ThemeProvider'
import {
  useLaundry,
  type LaundryProviderId,
  type SavedLaundryDevice,
} from '../state/LaundryProvider'
import type { ThemeColors } from '../theme'
import { friendlyError } from '../utils/errors'
import { setScanHandler } from '../utils/scanEvents'
import { ujingIsActiveStatus, ujingStatusLabel } from '../services/ujing'
import {
  isShehuitongWasher,
  shehuitongOrderActive,
  type ShehuitongSite,
} from '../services/shehuitong'

function formatRemain(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m} 分 ${String(s).padStart(2, '0')} 秒`
}

function money(value: number): string {
  return `¥${value.toFixed(2)}`
}

export function LaundryProviderSwitchSheet({
  visible,
  current,
  onSelect,
  onClose,
}: {
  visible: boolean
  current: LaundryProviderId
  onSelect: (next: LaundryProviderId) => void
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="切换洗衣服务"
      subtitle="选择要查看和控制的洗衣服务，可随时切换"
    >
      <PressableScale
        onPress={() => onSelect('ujing')}
        style={[styles.switchOption, current === 'ujing' && styles.switchOptionActive]}
      >
        <View style={[styles.switchOptionIcon, { backgroundColor: colors.indigoSoft }]}>
          <WashingMachine size={19} color={colors.indigo} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.switchOptionTitle}>U净洗衣</Text>
          <Text style={styles.switchOptionSub}>
            扫码洗衣机 · 选择档位 · 支付宝付款并自动启动
          </Text>
        </View>
        {current === 'ujing' ? (
          <View style={[styles.switchCheck, { backgroundColor: colors.indigo }]}>
            <Check size={12} color="#fff" />
          </View>
        ) : null}
      </PressableScale>
      <PressableScale
        onPress={() => onSelect('shehuitong')}
        style={[styles.switchOption, current === 'shehuitong' && styles.switchOptionActive]}
      >
        <View style={[styles.switchOptionIcon, { backgroundColor: colors.skySoft }]}>
          <Shirt size={19} color={colors.sky} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.switchOptionTitle}>社慧通洗衣</Text>
          <Text style={styles.switchOptionSub}>
            扫码设备 · 选择档位 · 钱包余额支付并启动
          </Text>
        </View>
        {current === 'shehuitong' ? (
          <View style={[styles.switchCheck, { backgroundColor: colors.indigo }]}>
            <Check size={12} color="#fff" />
          </View>
        ) : null}
      </PressableScale>
      <Text style={styles.switchNote}>
        会记住上次选择；两边账号、订单与登录态相互独立，均仅保存在本机；U净使用支付宝付款，社慧通使用钱包余额。
      </Text>
    </Sheet>
  )
}

export function LaundryView({ refreshKey }: { refreshKey: number }) {
  const laundry = useLaundry()
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginProvider, setLoginProvider] = useState<LaundryProviderId>('ujing')
  const [deviceSheetOpen, setDeviceSheetOpen] = useState(false)
  const [sheetDevice, setSheetDevice] = useState<SavedLaundryDevice | null>(null)
  const [renameTarget, setRenameTarget] = useState<SavedLaundryDevice | null>(null)
  const [renameText, setRenameText] = useState('')
  const laundryRef = useRef(laundry)
  const shAutoRef = useRef('')
  useEffect(() => {
    laundryRef.current = laundry
  }, [laundry])
  useEffect(() => {
    if (laundry.provider !== 'shehuitong' || !laundry.shSession) return
    if (laundry.shSession.site && laundry.shSession.purse) return
    if (shAutoRef.current === laundry.shSession.phone) return
    shAutoRef.current = laundry.shSession.phone
    void laundryRef.current.shRefreshBalance()
  }, [laundry.provider, laundry.shSession])

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setInterval> | null = null
      const startTimer = setTimeout(() => {
        void laundryRef.current.refreshSavedDevices(true)
        // U净扫码接口有频控：页面可见时 60 秒刷一次就够（Provider 里还有 45 秒节流）
        timer = setInterval(() => {
          void laundryRef.current.refreshSavedDevices()
        }, 60000)
      }, 280)
      return () => {
        clearTimeout(startTimer)
        if (timer) clearInterval(timer)
      }
    }, []),
  )

  useEffect(() => {
    if (refreshKey <= 0) return
    const current = laundryRef.current
    void current.refreshSavedDevices(true)
    if (current.provider === 'ujing') {
      if (current.ujingSession && current.ujingOrder) void current.ujingRefreshOrder()
    } else if (current.shSession) {
      if (current.shOrder) void current.shRefreshOrder()
      else void current.shRefreshBalance()
    }
  }, [refreshKey])

  const openLogin = (provider: LaundryProviderId) => {
    setLoginProvider(provider)
    setLoginOpen(true)
  }

  const openScan = (provider: LaundryProviderId, intent: 'use' | 'add') => {
    setScanHandler((text) => {
      void (async () => {
        const current = laundryRef.current
        if (intent === 'add') {
          try {
            const device =
              provider === 'ujing'
                ? await current.addUjingDevice(text)
                : await current.addShehuitongDevice(text)
            setRenameTarget(device)
            setRenameText(device.name)
          } catch (err) {
            appAlert(
              '添加设备失败',
              friendlyError(err, '请确认扫描的是正确的洗衣机二维码后重试。'),
            )
          }
          return
        }
        const ok =
          provider === 'ujing' ? await current.ujingScan(text) : await current.shScan(text)
        if (!ok) return
        setSheetDevice(null)
        setDeviceSheetOpen(true)
      })()
    })
    router.push({
      pathname: '/scan',
      params: {
        title: provider === 'ujing' ? '扫码 U净洗衣机' : '扫码社慧通洗衣机',
        hint:
          intent === 'add'
            ? '扫描机身二维码，添加后即可远程查看状态并启动'
            : '扫描洗衣机机身上的二维码，或手动输入二维码内容',
      },
    })
  }

  const openSavedDevice = (device: SavedLaundryDevice) => {
    const stored = device.rawQr?.trim()
    if (!stored) {
      // 没保存过二维码内容时退回相机扫码
      setScanHandler((text) => {
        void (async () => {
          const current = laundryRef.current
          const ok =
            device.provider === 'ujing'
              ? await current.ujingScan(text)
              : await current.shScan(text)
          if (!ok) return
          setSheetDevice(device)
          setDeviceSheetOpen(true)
        })()
      })
      router.push({
        pathname: '/scan',
        params: {
          title: `打开 ${device.name}`,
          hint: '扫描该设备二维码，读取档位并选择支付方式',
        },
      })
      return
    }
    void (async () => {
      const current = laundryRef.current
      const ok =
        device.provider === 'ujing'
          ? await current.ujingScan(stored)
          : await current.shScan(stored)
      if (!ok) return
      setSheetDevice(device)
      setDeviceSheetOpen(true)
    })()
  }

  const startRename = (device: SavedLaundryDevice) => {
    setRenameTarget(device)
    setRenameText(device.name)
  }

  const confirmDelete = (device: SavedLaundryDevice) => {
    appAlert(
      '删除设备',
      `确认删除「${device.name}」吗？不会影响已登录账号与正在进行的订单。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            void laundryRef.current.removeSavedDevice(device.id)
          },
        },
      ],
    )
  }

  const saveRename = () => {
    const target = renameTarget
    if (!target) return
    const next = renameText.trim() || target.name
    setRenameTarget(null)
    void laundryRef.current.renameSavedDevice(target.id, next)
  }

  const panelProps = {
    onScanUse: () => openScan(laundry.provider, 'use'),
    onAddDevice: () => openScan(laundry.provider, 'add'),
    onOpenDevice: openSavedDevice,
    onRename: startRename,
    onDelete: confirmDelete,
  }

  return (
    <View>
      {laundry.provider === 'ujing' ? (
        <UjingPanel onOpenLogin={() => openLogin('ujing')} {...panelProps} />
      ) : (
        <ShehuitongPanel onOpenLogin={() => openLogin('shehuitong')} {...panelProps} />
      )}

      <LaundryProgramSheet
        visible={deviceSheetOpen}
        provider={laundry.provider}
        device={sheetDevice}
        onClose={() => setDeviceSheetOpen(false)}
      />

      <RenameDeviceSheet
        target={renameTarget}
        value={renameText}
        onChange={setRenameText}
        onClose={() => setRenameTarget(null)}
        onSave={saveRename}
      />

      <LaundryLoginSheet
        visible={loginOpen}
        provider={loginProvider}
        onClose={() => setLoginOpen(false)}
      />
    </View>
  )
}

interface DevicePanelProps {
  onOpenLogin: () => void
  onScanUse: () => void
  onAddDevice: () => void
  onOpenDevice: (device: SavedLaundryDevice) => void
  onRename: (device: SavedLaundryDevice) => void
  onDelete: (device: SavedLaundryDevice) => void
}

function UjingPanel({
  onOpenLogin,
  onScanUse,
  onAddDevice,
  onOpenDevice,
  onRename,
  onDelete,
}: DevicePanelProps) {
  const L = useLaundry()
  if (!L.ujingSession) {
    return (
      <View>
        <LoginCard
          provider="ujing"
          onOpenLogin={onOpenLogin}
          error={L.ujingError}
          text="使用手机号 + 短信验证码登录 U净，登录后可扫码洗衣机、选择档位、支付宝付款并启动。"
        />
      </View>
    )
  }
  return (
    <LaundryDeviceHome
      provider="ujing"
      onScanUse={onScanUse}
      onAddDevice={onAddDevice}
      onOpenDevice={onOpenDevice}
      onRename={onRename}
      onDelete={onDelete}
    />
  )
}

function LaundryDeviceHome({
  provider,
  onScanUse,
  onAddDevice,
  onOpenDevice,
  onRename,
  onDelete,
}: {
  provider: LaundryProviderId
  onScanUse: () => void
  onAddDevice: () => void
  onOpenDevice: (device: SavedLaundryDevice) => void
  onRename: (device: SavedLaundryDevice) => void
  onDelete: (device: SavedLaundryDevice) => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const isUjing = provider === 'ujing'
  const session = isUjing ? L.ujingSession : L.shSession
  const busy = isUjing ? L.ujingBusy : L.shBusy
  const error = isUjing ? L.ujingError : L.shError
  const order = isUjing ? L.ujingOrder : L.shOrder
  const devices = L.savedDevices.filter((item) => item.provider === provider)
  const hasRunning = isUjing
    ? Boolean(L.ujingOrder && ujingIsActiveStatus(L.ujingOrder.status))
    : Boolean(L.shOrder && shehuitongOrderActive(L.shOrder.stateId))
  const [now, setNow] = useState(() => Date.now())
  const [siteSheetOpen, setSiteSheetOpen] = useState(false)

  useEffect(() => {
    if (!hasRunning) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hasRunning])

  const toneColors = (tone: 'green' | 'amber' | 'indigo' | 'grey') => {
    if (tone === 'green') return { fg: colors.green, bg: colors.greenSoft }
    if (tone === 'amber') return { fg: colors.amber, bg: colors.amber + '22' }
    if (tone === 'indigo') return { fg: colors.indigo, bg: colors.indigoSoft }
    return { fg: colors.muted, bg: colors.surfaceAlt }
  }

  const deviceStatusInfo = (device: SavedLaundryDevice) => {
    const stored = L.deviceStatuses[device.id]
    let statusText = stored?.statusText ?? '状态未知'
    let tone = stored?.tone ?? 'grey'
    let liveLine = ''
    if (isUjing && L.ujingOrder && device.deviceNo && L.ujingOrder.deviceNo === device.deviceNo) {
      const current = L.ujingOrder
      if (ujingIsActiveStatus(current.status)) {
        statusText = ujingStatusLabel(current.status)
        tone = 'indigo'
        if (current.status === '40' && current.remainTimeSeconds > 0) {
          const remain = Math.max(
            0,
            current.remainTimeSeconds - Math.max(0, Math.floor((now - current.fetchedAt) / 1000)),
          )
          liveLine = `剩余 ${formatRemain(remain)}`
        } else if (current.statusText) {
          liveLine = current.statusText
        }
      }
    } else if (
      !isUjing &&
      L.shOrder &&
      device.posId &&
      L.shOrder.posId === device.posId &&
      shehuitongOrderActive(L.shOrder.stateId)
    ) {
      const current = L.shOrder
      statusText = current.stateName
      tone = 'indigo'
      if (current.usedTime > 0) liveLine = `已用 ${current.usedTime} 分钟`
    }
    return { statusText, tone: tone as 'green' | 'amber' | 'indigo' | 'grey', liveLine }
  }

  const notes = isUjing
    ? [
        'U净洗衣为第三方非官方接入，登录态与订单仅保存在本机。',
        '下单后需调起支付宝付款，付款成功后会自动启动洗衣机。',
        '提前停止、取消订单按 U净服务端规则处理，实际费用以订单为准。',
      ]
    : [
        '社慧通生活服务为第三方非官方接入，登录态仅保存在本机。',
        '下单使用钱包余额直接扣款；充值请前往社慧通官方小程序。',
        '桶自洁完成后需点击「开始清洗」；开始/停止会真实控制设备并计费，请核对设备后再操作。',
      ]

  return (
    <View>
      {!isUjing && L.shSession ? (
        <View style={styles.accountCard}>
          <View style={[styles.accountIcon, { backgroundColor: colors.skySoft }]}>
            <MapPin size={19} color={colors.sky} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.accountTitle} numberOfLines={1}>
              {L.shSession.site?.name || '未绑定网点'}
            </Text>
            <Text style={styles.accountBalance}>
              钱包余额 {L.shSession.purse ? money(L.shSession.purse.balance) : '--'}
            </Text>
          </View>
          <PressableScale
            onPress={() => void L.shRefreshBalance()}
            disabled={busy === 'balance'}
            style={styles.iconButton}
            hitSlop={6}
          >
            {busy === 'balance' ? (
              <ActivityIndicator size="small" color={colors.indigo} />
            ) : (
              <RefreshCw size={15} color={colors.indigo} />
            )}
          </PressableScale>
        </View>
      ) : null}

      {error ? <ErrorBox message={error} /> : null}
      {error && !isUjing && L.shDiagnostics ? (
        <PressableScale
          onPress={() => {
            void Clipboard.setStringAsync(L.shDiagnostics ?? '')
              .then(() => showToast('诊断信息已复制，发给作者即可定位'))
              .catch(() => showToast('复制失败'))
          }}
          style={[styles.diagCopyBtn, { borderColor: colors.line }]}
        >
          <Text style={styles.diagCopyText}>复制诊断信息（帮作者定位「未知登录」）</Text>
        </PressableScale>
      ) : null}

      {!isUjing && session && (!L.shSession?.site || !L.shSession?.purse) ? (
        <View style={styles.warnCard}>
          <View style={styles.warnRow}>
            <AlertTriangle size={14} color={colors.amber} />
            <Text style={styles.warnText}>
              {L.shSession?.site
                ? '已绑定网点，暂未读取到钱包余额，请刷新或重新选择网点。'
                : '暂未读取到绑定网点和钱包余额，可刷新或选择所属网点。'}
            </Text>
          </View>
          <View style={styles.warnActions}>
            <PressableScale
              onPress={() => void L.shRefreshBalance()}
              disabled={busy === 'balance'}
              style={styles.warnActionBtn}
            >
              {busy === 'balance' ? (
                <ActivityIndicator size="small" color={colors.amber} />
              ) : (
                <RefreshCw size={12} color={colors.amber} />
              )}
              <Text style={[styles.warnActionText, { color: colors.amber }]}>刷新</Text>
            </PressableScale>
            <PressableScale
              onPress={() => setSiteSheetOpen(true)}
              style={[styles.warnActionBtn, { backgroundColor: colors.indigo }]}
            >
              <Text style={[styles.warnActionText, { color: colors.onAccent }]}>选择网点</Text>
            </PressableScale>
          </View>
        </View>
      ) : null}

      <LaundryActionRow
        busy={busy === 'scan'}
        onScanUse={onScanUse}
        onAddDevice={onAddDevice}
      />

      {devices.length ? (
        <>
          <Text style={styles.sectionLabel}>我的设备</Text>
          <View style={styles.deviceList}>
            {devices.map((device, index) => {
              const info = deviceStatusInfo(device)
              const tone = toneColors(info.tone)
              const sub = [
                device.location,
                device.deviceNo
                  ? `设备 ${device.deviceNo}`
                  : device.posId
                    ? `设备 ${device.posId}`
                    : '',
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <View key={device.id} style={styles.deviceCard}>
                  <PressableScale
                    onPress={() => onOpenDevice(device)}
                    style={({ pressed }) => [styles.deviceMain, pressed && { opacity: 0.8 }]}
                  >
                    <View style={[styles.deviceIndex, { backgroundColor: colors.indigoSoft }]}>
                      <Text style={[styles.deviceIndexText, { color: colors.indigo }]}>
                        {index + 1}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.deviceName} numberOfLines={1}>
                        {device.name}
                      </Text>
                      {sub ? (
                        <Text style={styles.deviceSub} numberOfLines={1}>
                          {sub}
                        </Text>
                      ) : null}
                      <View style={styles.deviceStatusRow}>
                        <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                          <Text style={[styles.pillText, { color: tone.fg }]} numberOfLines={1}>
                            {info.statusText}
                          </Text>
                        </View>
                        {info.liveLine ? (
                          <Text style={styles.deviceLive} numberOfLines={1}>
                            {info.liveLine}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <ChevronRight size={16} color={colors.subtle} />
                  </PressableScale>
                  <View style={styles.deviceTools}>
                    <PressableScale
                      onPress={() => onRename(device)}
                      style={styles.deviceToolBtn}
                      hitSlop={4}
                      accessibilityLabel="重命名设备"
                    >
                      <Pencil size={13} color={colors.muted} />
                    </PressableScale>
                    <PressableScale
                      onPress={() => onDelete(device)}
                      style={[styles.deviceToolBtn, { backgroundColor: colors.redSoft }]}
                      hitSlop={4}
                      accessibilityLabel="删除设备"
                    >
                      <Trash2 size={13} color={colors.red} />
                    </PressableScale>
                  </View>
                </View>
              )
            })}
          </View>
        </>
      ) : null}

      {isUjing ? (order ? <UjingOrderCard /> : null) : order ? <ShehuitongOrderCard /> : null}

      <NoteCard lines={notes} />

      {!isUjing ? (
        <ShehuitongSitePickerSheet
          visible={siteSheetOpen}
          onClose={() => setSiteSheetOpen(false)}
        />
      ) : null}
    </View>
  )
}

function ShehuitongSitePickerSheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const [query, setQuery] = useState('')
  const [sites, setSites] = useState<ShehuitongSite[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectingId, setSelectingId] = useState<number | null>(null)
  const requestSeq = useRef(0)
  const searchSites = L.shSearchSites

  const runSearch = useCallback(
    (text: string) => {
      const seq = ++requestSeq.current
      setLoading(true)
      setError(null)
      void searchSites(text)
        .then((list) => {
          if (seq !== requestSeq.current) return
          setSites(list.slice(0, 40))
          setLoading(false)
        })
        .catch((err) => {
          if (seq !== requestSeq.current) return
          setSites([])
          setError(friendlyError(err, '读取网点列表失败，请稍后重试。'))
          setLoading(false)
        })
    },
    [searchSites],
  )

  useEffect(() => {
    if (!visible) return undefined
    const timer = setTimeout(() => {
      runSearch(query)
    }, 120)
    return () => clearTimeout(timer)
    // 仅在打开弹窗时拉取一次默认列表
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, runSearch])

  const chooseSite = async (site: ShehuitongSite) => {
    if (selectingId !== null) return
    setSelectingId(site.id)
    setError(null)
    const ok = await L.shSelectSite(site.id)
    setSelectingId(null)
    if (ok) {
      onClose()
      return
    }
    setError('未能绑定该网点钱包：请确认该网点已开通钱包，或稍后重试。')
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="选择所属网点"
      subtitle="绑定后即可读取网点和钱包余额"
    >
      <View style={styles.siteSearchRow}>
        <View style={[styles.inputWrap, { flex: 1, marginBottom: 0 }]}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="输入学校或网点名称搜索"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            returnKeyType="search"
            onSubmitEditing={() => runSearch(query)}
          />
        </View>
        <PressableScale
          onPress={() => runSearch(query)}
          style={[styles.primaryBtn, { marginTop: 0, paddingHorizontal: 14 }]}
        >
          <Text style={styles.primaryBtnText}>搜索</Text>
        </PressableScale>
      </View>

      {error ? <ErrorBox message={error} /> : null}

      {loading ? (
        <View style={styles.sheetLoading}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.sheetLoadingText}>正在读取网点列表…</Text>
        </View>
      ) : sites.length ? (
        <View style={{ marginTop: 8 }}>
          {sites.map((site) => {
            const selecting = selectingId === site.id
            return (
              <PressableScale
                key={site.id}
                onPress={() => void chooseSite(site)}
                disabled={selectingId !== null}
                style={[styles.optionRow, selecting && styles.optionRowActive]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.optionName} numberOfLines={2}>
                    {site.name}
                  </Text>
                  <Text style={styles.optionSub}>网点编号 {site.id}</Text>
                </View>
                {selecting ? (
                  <ActivityIndicator size="small" color={colors.indigo} />
                ) : (
                  <ChevronRight size={15} color={colors.subtle} />
                )}
              </PressableScale>
            )
          })}
        </View>
      ) : (
        <Text style={styles.hintText}>未找到网点，可尝试输入学校或网点名称搜索。</Text>
      )}
    </Sheet>
  )
}

function LaundryActionRow({
  busy,
  onScanUse,
  onAddDevice,
}: {
  busy: boolean
  onScanUse: () => void
  onAddDevice: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.actionGrid}>
      <PressableScale
        onPress={onScanUse}
        disabled={busy}
        style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.88 }]}
      >
        <LinearGradient
          colors={colors.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.actionTilePrimary}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <ScanLine size={18} color="#fff" />
          )}
          <Text style={styles.actionTilePrimaryText} numberOfLines={1}>
            扫码使用洗衣机
          </Text>
        </LinearGradient>
      </PressableScale>
      <PressableScale
        onPress={onAddDevice}
        disabled={busy}
        style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.88 }]}
      >
        <View style={styles.actionTileSecondary}>
          <Plus size={18} color={colors.indigo} />
          <Text style={styles.actionTileSecondaryText} numberOfLines={1}>
            添加设备
          </Text>
        </View>
      </PressableScale>
    </View>
  )
}

function LaundryProgramSheet({
  visible,
  provider,
  device,
  onClose,
}: {
  visible: boolean
  provider: LaundryProviderId
  device: SavedLaundryDevice | null
  onClose: () => void
}) {
  const L = useLaundry()
  const program = L.ujingProgram
  const posWrap = L.shPos
  const title =
    device?.name ||
    (provider === 'ujing'
      ? [program?.storeName, program?.deviceNo ? `${program.deviceNo} 号机` : '']
          .filter(Boolean)
          .join(' · ') || '选择洗衣档位'
      : posWrap?.pos.name || '选择洗衣档位')
  const subtitle =
    provider === 'ujing'
      ? [
          program?.deviceTypeName,
          program?.deviceNo ? `设备 ${program.deviceNo}` : '',
        ]
          .filter(Boolean)
          .join(' · ') || '选择档位后创建订单并支付'
      : [posWrap?.site.name, posWrap?.pos.id ? `设备 ${posWrap.pos.id}` : '']
          .filter(Boolean)
          .join(' · ') || '选择档位后使用余额支付启动'

  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      {provider === 'ujing' ? <UjingProgramContent /> : <ShehuitongProgramContent />}
    </Sheet>
  )
}

function RenameDeviceSheet({
  target,
  value,
  onChange,
  onClose,
  onSave,
}: {
  target: SavedLaundryDevice | null
  value: string
  onChange: (value: string) => void
  onClose: () => void
  onSave: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <Sheet
      visible={Boolean(target)}
      onClose={onClose}
      title="设置设备名称"
      subtitle="添加后可在设备列表中直接点击使用"
    >
      <Text style={styles.inputLabel}>设备名称</Text>
      <View style={styles.inputWrap}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder="请输入设备名称"
          placeholderTextColor={colors.subtle}
          style={styles.input}
          maxLength={30}
        />
      </View>
      <PressableScale onPress={onSave} style={styles.primaryBtn}>
        <Text style={styles.primaryBtnText}>保存名称</Text>
      </PressableScale>
    </Sheet>
  )
}

function UjingOrderCard() {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const order = L.ujingOrder
  const busy = L.ujingBusy
  const active = order ? ujingIsActiveStatus(order.status) : false
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!active) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])

  if (!order) return null

  const remainSeconds =
    order.status === '40' && order.remainTimeSeconds > 0
      ? Math.max(
          0,
          order.remainTimeSeconds - Math.max(0, Math.floor((now - order.fetchedAt) / 1000)),
        )
      : 0

  const askPay = () => {
    if (busy) return
    appAlert(
      '支付宝支付',
      `订单 ${order.orderId} 应付 ${order.payPrice || '以支付宝收银台为准'}，将调起支付宝 App 完成付款。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '去支付',
          onPress: () => {
            void L.ujingPayOrder()
          },
        },
      ],
    )
  }

  const askStart = () => {
    if (busy) return
    appAlert('启动洗衣机', '支付已确认，将启动洗衣机，请确认衣物已放入并关好舱门。', [
      { text: '取消', style: 'cancel' },
      {
        text: '启动',
        onPress: () => {
          void L.ujingStartOrder()
        },
      },
    ])
  }

  const askStop = () => {
    if (busy) return
    appAlert('提前停止', '提前停止后本次洗衣将结束并按服务端规则结算，确认停止吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '停止',
        style: 'destructive',
        onPress: () => {
          void L.ujingStopOrder()
        },
      },
    ])
  }

  const askCancel = () => {
    if (busy) return
    appAlert('取消订单', '将作废这笔未支付的 U净洗衣订单，确认取消吗？', [
      { text: '不取消', style: 'cancel' },
      {
        text: '取消订单',
        style: 'destructive',
        onPress: () => {
          void L.ujingCancelOrder()
        },
      },
    ])
  }

  const pillTone = order.status === '50'
    ? { fg: colors.green, bg: colors.greenSoft }
    : order.status === 'cancelled'
      ? { fg: colors.muted, bg: colors.surfaceAlt }
      : order.status === '40' || order.status === '21'
        ? { fg: colors.indigo, bg: colors.indigoSoft }
        : { fg: colors.amber, bg: colors.amber + '22' }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeadRow}>
        <View style={[styles.cardHeadIcon, { backgroundColor: colors.indigoSoft }]}>
          <WashingMachine size={18} color={colors.indigo} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            U净洗衣订单
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {order.deviceNo ? `设备 ${order.deviceNo}` : `订单 ${order.orderId}`}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: pillTone.bg }]}>
          <Text style={[styles.pillText, { color: pillTone.fg }]}>
            {ujingStatusLabel(order.status)}
          </Text>
        </View>
      </View>

      <View style={styles.detailBox}>
        <DetailRow label="订单号" value={order.orderId} />
        <DetailRow label="状态说明" value={order.statusText || ujingStatusLabel(order.status)} />
        <DetailRow label="金额" value={order.payPrice || (order.status === '10' ? '待确认' : '--')} />
        {order.status === '40' ? (
          <DetailRow
            label="剩余时间"
            value={remainSeconds > 0 ? formatRemain(remainSeconds) : order.statusText || '洗衣中'}
            accent
          />
        ) : null}
      </View>

      {order.status === '40' ? (
        <View style={styles.runningHint}>
          <Clock size={13} color={colors.indigo} />
          <Text style={styles.runningHintText}>洗衣机运行中，请留意剩余时间，完成后及时取衣。</Text>
        </View>
      ) : null}

      <View style={styles.actionRow}>
        {order.status === 'pending' || order.status === '10' ? (
          <>
            <ActionButton
              label="支付宝支付"
              tone="primary"
              loading={busy === 'pay'}
              onPress={askPay}
            />
            <ActionButton
              label="刷新"
              tone="soft"
              loading={busy === 'refresh'}
              onPress={() => void L.ujingRefreshOrder()}
            />
            <ActionButton
              label="取消"
              tone="danger"
              loading={busy === 'cancel'}
              onPress={askCancel}
            />
          </>
        ) : order.status === '20' ? (
          <>
            <ActionButton
              label="启动洗衣机"
              tone="primary"
              loading={busy === 'start'}
              onPress={askStart}
            />
            <ActionButton
              label="刷新"
              tone="soft"
              loading={busy === 'refresh'}
              onPress={() => void L.ujingRefreshOrder()}
            />
            <ActionButton
              label="取消"
              tone="danger"
              loading={busy === 'cancel'}
              onPress={askCancel}
            />
          </>
        ) : order.status === '21' || order.status === '40' ? (
          <>
            <ActionButton
              label="提前停止"
              tone="danger"
              loading={busy === 'stop'}
              onPress={askStop}
            />
            <ActionButton
              label="刷新"
              tone="soft"
              loading={busy === 'refresh'}
              onPress={() => void L.ujingRefreshOrder()}
            />
          </>
        ) : (
          <ActionButton label="清除记录" tone="soft" onPress={() => L.ujingClearOrder()} />
        )}
      </View>
    </View>
  )
}

function ShehuitongPanel({
  onOpenLogin,
  onScanUse,
  onAddDevice,
  onOpenDevice,
  onRename,
  onDelete,
}: DevicePanelProps) {
  const L = useLaundry()
  if (!L.shSession) {
    return (
      <View>
        <LoginCard
          provider="shehuitong"
          onOpenLogin={onOpenLogin}
          error={L.shError}
          text="使用手机号 + 短信验证码登录社慧通生活服务，登录后使用钱包余额支付并启动洗衣设备。"
        />
      </View>
    )
  }
  return (
    <LaundryDeviceHome
      provider="shehuitong"
      onScanUse={onScanUse}
      onAddDevice={onAddDevice}
      onOpenDevice={onOpenDevice}
      onRename={onRename}
      onDelete={onDelete}
    />
  )
}

function UjingProgramContent() {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const program = L.ujingProgram
  const order = L.ujingOrder
  const busy = L.ujingBusy
  const [modelPick, setModelPick] = useState<{ deviceId: string; id: number } | null>(null)

  if (order) return <UjingOrderCard />
  if (!program) {
    return (
      <View style={styles.sheetLoading}>
        <ActivityIndicator size="small" color={colors.indigo} />
        <Text style={styles.sheetLoadingText}>正在读取设备信息…</Text>
      </View>
    )
  }

  const models = program.models ?? []
  const selectedModelId =
    modelPick &&
    modelPick.deviceId === program.deviceId &&
    models.some((item) => item.id === modelPick.id)
      ? modelPick.id
      : models.find((item) => item.id === program.defaultWashModelId)?.id ??
        models[0]?.id ??
        0

  const askCreateOrder = () => {
    if (!program || !selectedModelId || busy) return
    appAlert('创建洗衣订单', '将创建 U净洗衣订单，下一步调起支付宝付款。', [
      { text: '取消', style: 'cancel' },
      {
        text: '创建订单',
        onPress: () => {
          void L.ujingCreateOrder(selectedModelId)
        },
      },
    ])
  }

  if (!program.createOrderEnabled) {
    return (
      <View style={styles.warnBox}>
        <AlertTriangle size={14} color={colors.amber} />
        <Text style={styles.warnText}>
          {program.reason || '该洗衣机当前不可下单，请更换设备或稍后再试。'}
        </Text>
      </View>
    )
  }

  if (!models.length) {
    return <Text style={styles.hintText}>暂无可选洗衣档位，请更换设备或稍后重试。</Text>
  }

  return (
    <View>
      <Text style={styles.sectionLabel}>选择洗衣档位</Text>
      {models.map((model) => {
        const selected = model.id === selectedModelId
        return (
          <PressableScale
            key={model.id}
            onPress={() => setModelPick({ deviceId: program.deviceId, id: model.id })}
            style={[styles.optionRow, selected && styles.optionRowActive]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.optionName, selected && { color: colors.indigo }]}>
                {model.name}
              </Text>
              <Text style={styles.optionSub}>
                {model.timeMinutes > 0 ? `约 ${model.timeMinutes} 分钟` : '洗涤程序'}
              </Text>
            </View>
            <Text style={styles.optionPrice}>{money(model.priceFen / 100)}</Text>
            <View style={[styles.radio, selected && { borderColor: colors.indigo }]}>
              {selected ? <Check size={11} color={colors.indigo} /> : null}
            </View>
          </PressableScale>
        )
      })}
      <PressableScale
        onPress={askCreateOrder}
        disabled={busy === 'create' || !selectedModelId}
        style={[
          styles.primaryBtn,
          (busy === 'create' || !selectedModelId) && { opacity: 0.55 },
        ]}
      >
        {busy === 'create' ? (
          <ActivityIndicator size="small" color={colors.onAccent} />
        ) : (
          <WashingMachine size={15} color={colors.onAccent} />
        )}
        <Text style={styles.primaryBtnText}>创建订单并去支付</Text>
      </PressableScale>
    </View>
  )
}

function ShehuitongProgramContent() {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const posWrap = L.shPos
  const quote = L.shQuote
  const order = L.shOrder
  const busy = L.shBusy

  if (order) return <ShehuitongOrderCard />
  if (!posWrap || !quote) {
    return (
      <View style={styles.sheetLoading}>
        <ActivityIndicator size="small" color={colors.indigo} />
        <Text style={styles.sheetLoadingText}>正在读取设备档位…</Text>
      </View>
    )
  }

  const optionIndex =
    quote.options.length
      ? Math.min(Math.max(L.shOptionIndex, 0), quote.options.length - 1)
      : 0
  const selectedOption = quote.options[optionIndex] ?? null
  const detGroup = L.shWashOpts?.groups.find((group) => group.type === 'detergent') ?? null
  const disGroup = L.shWashOpts?.groups.find((group) => group.type === 'disinfectant') ?? null
  const detOption = detGroup && L.shDetIndex >= 0 ? detGroup.options[L.shDetIndex] ?? null : null
  const disOption = disGroup && L.shDisIndex >= 0 ? disGroup.options[L.shDisIndex] ?? null : null
  const addonTotal = (detOption?.price ?? 0) + (disOption?.price ?? 0)
  const totalPrice = (selectedOption?.price ?? 0) + addonTotal
  const canStart =
    Boolean(selectedOption) && posWrap.pos.active && quote.active && !order && !busy

  const askStartOrder = () => {
    if (!selectedOption || busy) return
    appAlert(
      '余额支付并启动',
      addonTotal > 0
        ? `将使用社慧通钱包余额支付 ${money(totalPrice)}（含洗衣液/除菌液 ${money(addonTotal)}）并启动「${posWrap.pos.name}」，确认吗？`
        : `将使用社慧通钱包余额支付 ${money(selectedOption.price)} 并启动「${posWrap.pos.name}」，确认吗？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '确认支付',
          onPress: () => {
            void L.shStartOrder()
          },
        },
      ],
    )
  }

  return (
    <View>
      <View style={styles.sheetDeviceRow}>
        <Text style={styles.sheetDeviceName} numberOfLines={1}>
          {posWrap.pos.name}
        </Text>
        <View
          style={[
            styles.pill,
            {
              backgroundColor: posWrap.pos.active ? colors.greenSoft : colors.amber + '22',
            },
          ]}
        >
          <Text
            style={[
              styles.pillText,
              { color: posWrap.pos.active ? colors.green : colors.amber },
            ]}
          >
            {posWrap.pos.active ? '空闲可用' : '暂停使用'}
          </Text>
        </View>
      </View>

      {!posWrap.pos.active ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={colors.amber} />
          <Text style={styles.warnText}>
            {posWrap.pos.unactiveDesc || '设备当前暂停使用，请更换设备。'}
          </Text>
        </View>
      ) : null}

      {quote.notice ? (
        <View style={styles.warnBox}>
          <AlertTriangle size={14} color={colors.amber} />
          <Text style={styles.warnText}>{quote.notice}</Text>
        </View>
      ) : null}

      {quote.options.length ? (
        <>
          <Text style={styles.sectionLabel}>
            {quote.sceneName ? `${quote.sceneName}档位` : '选择洗衣档位'}
          </Text>
          {quote.options.map((option, index) => {
            const selected = index === optionIndex
            return (
              <PressableScale
                key={`${option.index}-${index}`}
                onPress={() => L.setShOptionIndex(index)}
                style={[styles.optionRow, selected && styles.optionRowActive]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.optionName, selected && { color: colors.indigo }]}>
                    {option.name}
                  </Text>
                  <Text style={styles.optionSub}>
                    {option.qty > 0 ? `约 ${option.qty} 分钟` : '洗衣程序'}
                  </Text>
                </View>
                <Text style={styles.optionPrice}>{money(option.price)}</Text>
                <View style={[styles.radio, selected && { borderColor: colors.indigo }]}>
                  {selected ? <Check size={11} color={colors.indigo} /> : null}
                </View>
              </PressableScale>
            )
          })}
          {L.shWashOpts?.groups.length
            ? L.shWashOpts.groups.map((group) => {
                const isDetergent = group.type === 'detergent'
                const selectedIndex = isDetergent ? L.shDetIndex : L.shDisIndex
                const setSelectedIndex = isDetergent ? L.setShDetIndex : L.setShDisIndex
                return (
                  <View key={group.type}>
                    <Text style={styles.sectionLabel}>{group.name}（可选）</Text>
                    <PressableScale
                      onPress={() => setSelectedIndex(-1)}
                      style={[styles.optionRow, selectedIndex < 0 && styles.optionRowActive]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={[
                            styles.optionName,
                            selectedIndex < 0 && { color: colors.indigo },
                          ]}
                        >
                          不需要
                        </Text>
                      </View>
                      <View
                        style={[styles.radio, selectedIndex < 0 && { borderColor: colors.indigo }]}
                      >
                        {selectedIndex < 0 ? (
                          <Check size={11} color={colors.indigo} />
                        ) : null}
                      </View>
                    </PressableScale>
                    {group.options.map((addon, index) => {
                      const selected = index === selectedIndex
                      return (
                        <PressableScale
                          key={`${group.type}-${index}`}
                          onPress={() => setSelectedIndex(index)}
                          style={[styles.optionRow, selected && styles.optionRowActive]}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              style={[styles.optionName, selected && { color: colors.indigo }]}
                              numberOfLines={1}
                            >
                              {addon.name}
                            </Text>
                            <Text style={styles.optionSub}>
                              {addon.qty > 0 ? `数量 ${addon.qty}` : '添加选项'}
                            </Text>
                          </View>
                          <Text style={styles.optionPrice}>
                            {addon.price > 0 ? `+${money(addon.price)}` : '免费'}
                          </Text>
                          <View
                            style={[styles.radio, selected && { borderColor: colors.indigo }]}
                          >
                            {selected ? <Check size={11} color={colors.indigo} /> : null}
                          </View>
                        </PressableScale>
                      )
                    })}
                  </View>
                )
              })
            : null}
          <PressableScale
            onPress={askStartOrder}
            disabled={!canStart}
            style={[styles.primaryBtn, !canStart && { opacity: 0.55 }]}
          >
            {busy === 'start-order' ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Shirt size={15} color={colors.onAccent} />
            )}
            <Text style={styles.primaryBtnText}>
              余额支付并启动{selectedOption ? ` ${money(totalPrice)}` : ''}
            </Text>
          </PressableScale>
          <Text style={styles.payNote}>
            余额不足时请先到社慧通官方小程序充值；当前仅支持钱包余额支付。
          </Text>
        </>
      ) : (
        <Text style={styles.hintText}>当前设备未返回可用洗衣档位，请更换设备重试。</Text>
      )}
    </View>
  )
}

function ShehuitongOrderCard() {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const order = L.shOrder
  if (!order) return null
  const busy = L.shBusy
  const active = shehuitongOrderActive(order.stateId)
  const amount = order.actualPay > 0 ? order.actualPay : order.quote
  const washer = (L.shPos ? isShehuitongWasher(L.shPos.pos) : false) || order.sceneId === 3
  const washStatus = L.shWashStatus
  const canStartWash = Boolean(washStatus?.startStatus)
  const canStopWash =
    order.stateId === 3 || (order.stateId === 2 && Boolean(washStatus?.stopStatus))
  const pillTone =
    order.stateId === 0
      ? { fg: colors.green, bg: colors.greenSoft }
      : order.stateId === 1
        ? { fg: colors.muted, bg: colors.surfaceAlt }
        : { fg: colors.indigo, bg: colors.indigoSoft }

  const askStartWash = () => {
    if (busy) return
    appAlert('开始清洗', '请确认衣物已放入桶内。点击开始清洗后设备将启动并计费，确认吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '开始清洗',
        onPress: () => {
          void L.shStartWash()
        },
      },
    ])
  }

  const askStopWash = () => {
    if (busy) return
    appAlert('停止洗衣', '停止后将结束本次洗衣且不会退还余额，确认停止吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '停止',
        style: 'destructive',
        onPress: () => {
          void L.shStopWash()
        },
      },
    ])
  }

  const askControl = (act: 2 | 3 | 4) => {
    if (busy) return
    if (act === 4) {
      appAlert('停止设备', '停止后将结束本次洗衣并结算费用，确认停止吗？', [
        { text: '取消', style: 'cancel' },
        {
          text: '停止',
          style: 'destructive',
          onPress: () => {
            void L.shControlOrder(4)
          },
        },
      ])
      return
    }
    appAlert(act === 2 ? '继续运行' : '暂停设备', act === 2 ? '确认继续运行当前设备吗？' : '确认暂停当前设备吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '确认',
        onPress: () => {
          void L.shControlOrder(act)
        },
      },
    ])
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeadRow}>
        <View style={[styles.cardHeadIcon, { backgroundColor: colors.skySoft }]}>
          <Shirt size={18} color={colors.sky} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            社慧通洗衣订单
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {order.posName || L.shPos?.pos.name || `订单 ${order.serial}`}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: pillTone.bg }]}>
          <Text style={[styles.pillText, { color: pillTone.fg }]}>{order.stateName}</Text>
        </View>
      </View>

      <View style={styles.detailBox}>
        <DetailRow label="订单号" value={order.serial} />
        <DetailRow label="状态" value={order.stateName} />
        <DetailRow label="金额" value={amount > 0 ? money(amount) : '--'} />
        {order.usedTime > 0 ? (
          <DetailRow label="已用时间" value={`${order.usedTime} 分钟`} />
        ) : null}
        {order.tradeStatusName ? <DetailRow label="支付状态" value={order.tradeStatusName} /> : null}
      </View>

      {washer && active ? (
        <Text style={[styles.hintText, { marginTop: 8 }]}>
          {order.stateId === 3
            ? '设备正在清洗，可等待结束后自动完成；提前停止不会退还余额。'
            : washStatus?.startStatus
              ? '桶自洁已完成，请放入衣物后点击「开始清洗」。'
              : washStatus
                ? '桶自洁进行中，请在自洁结束后 3 分钟内放入衣物并点击「开始清洗」。'
                : '正在检查设备状态，可点击刷新获取最新进度。'}
        </Text>
      ) : null}

      <View style={styles.actionRow}>
        {active ? (
          washer ? (
            <>
              {order.stateId === 2 && canStartWash ? (
                <ActionButton
                  label="开始清洗"
                  tone="primary"
                  loading={busy === 'start-wash'}
                  onPress={askStartWash}
                />
              ) : null}
              {canStopWash ? (
                <ActionButton
                  label="停止"
                  tone="danger"
                  loading={busy === 'stop-wash'}
                  onPress={askStopWash}
                />
              ) : null}
              <ActionButton
                label="刷新"
                tone="soft"
                loading={busy === 'refresh'}
                onPress={() => void L.shRefreshOrder()}
              />
            </>
          ) : (
            <>
              {order.stateId === 2 ? (
                <ActionButton
                  label="启动"
                  tone="primary"
                  loading={busy === 'control-2'}
                  onPress={() => askControl(2)}
                />
              ) : (
                <>
                  <ActionButton
                    label="继续"
                    tone="primary"
                    loading={busy === 'control-2'}
                    onPress={() => askControl(2)}
                  />
                  <ActionButton
                    label="暂停"
                    tone="soft"
                    loading={busy === 'control-3'}
                    onPress={() => askControl(3)}
                  />
                </>
              )}
              <ActionButton
                label="停止"
                tone="danger"
                loading={busy === 'control-4'}
                onPress={() => askControl(4)}
              />
              <ActionButton
                label="刷新"
                tone="soft"
                loading={busy === 'refresh'}
                onPress={() => void L.shRefreshOrder()}
              />
            </>
          )
        ) : (
          <>
            <ActionButton
              label="刷新"
              tone="soft"
              loading={busy === 'refresh'}
              onPress={() => void L.shRefreshOrder()}
            />
            <ActionButton label="清除记录" tone="primary" onPress={() => L.shClearOrder()} />
          </>
        )}
      </View>
    </View>
  )
}

function LoginCard({
  provider,
  onOpenLogin,
  error,
  text,
}: {
  provider: LaundryProviderId
  onOpenLogin: () => void
  error: string | null
  text: string
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const isUjing = provider === 'ujing'
  return (
    <View>
      {error ? <ErrorBox message={error} /> : null}
      <GlassSurface
        style={styles.loginCard}
        contentStyle={styles.loginCardContent}
        intensity={24}
      >
        <View
          style={[
            styles.loginIcon,
            { backgroundColor: isUjing ? colors.indigoSoft : colors.skySoft },
          ]}
        >
          {isUjing ? (
            <WashingMachine size={26} color={colors.indigo} />
          ) : (
            <Shirt size={26} color={colors.sky} />
          )}
        </View>
        <Text style={styles.loginTitle}>{isUjing ? '登录 U净洗衣' : '登录社慧通洗衣'}</Text>
        <Text style={styles.loginText}>{text}</Text>
        <PressableScale scaleTo={0.96} onPress={onOpenLogin} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {isUjing ? '登录 U净洗衣' : '登录社慧通洗衣'}
          </Text>
        </PressableScale>
        <Text style={styles.loginFootnote}>第三方非官方接入 · 登录态仅保存在本机</Text>
      </GlassSurface>
    </View>
  )
}

function ErrorBox({ message }: { message: string }) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.warnBox}>
      <AlertTriangle size={14} color={colors.amber} />
      <Text style={styles.warnText}>{message}</Text>
    </View>
  )
}

function DetailRow({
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
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text
        style={[styles.detailValue, accent && { color: colors.indigo }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  )
}

function ActionButton({
  label,
  tone,
  onPress,
  loading = false,
}: {
  label: string
  tone: 'primary' | 'soft' | 'danger'
  onPress: () => void
  loading?: boolean
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const bg =
    tone === 'primary' ? colors.indigo : tone === 'danger' ? colors.redSoft : colors.surfaceAlt
  const fg =
    tone === 'primary' ? colors.onAccent : tone === 'danger' ? colors.red : colors.text
  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      style={[styles.actionBtn, { backgroundColor: bg }, loading && { opacity: 0.6 }]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={[styles.actionBtnText, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </PressableScale>
  )
}

function NoteCard({ lines }: { lines: string[] }) {
  const styles = useStyles()
  return (
    <View style={styles.noteCard}>
      <Text style={styles.noteTitle}>说明</Text>
      <Text style={styles.noteText}>{lines.map((line) => `· ${line}`).join('\n')}</Text>
    </View>
  )
}

function LaundryLoginSheet({
  visible,
  provider,
  onClose,
}: {
  visible: boolean
  provider: LaundryProviderId
  onClose: () => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const L = useLaundry()
  const isUjing = provider === 'ujing'
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return undefined
    const timer = setTimeout(() => {
      setPhone('')
      setCode('')
      setCountdown(0)
      setSending(false)
      setBusy(false)
      setError(null)
      setHint(null)
    }, 0)
    return () => clearTimeout(timer)
  }, [visible, provider])

  useEffect(() => {
    if (countdown <= 0) return undefined
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  const validPhone = /^1\d{10}$/.test(phone.trim())
  const cooldownSeconds = isUjing ? 30 : 60
  const canSend = validPhone && !sending && countdown <= 0
  const canLogin = validPhone && code.trim().length >= 4 && !busy

  const onSend = async () => {
    if (!canSend) return
    setSending(true)
    setError(null)
    setHint(null)
    try {
      if (isUjing) await L.ujingSendCode(phone.trim())
      else await L.shSendCode(phone.trim())
      setCountdown(cooldownSeconds)
      setHint(
        isUjing
          ? 'U净验证码已发送，请注意查收（30 秒内不要重复发送）。'
          : '社慧通验证码已发送，请注意查收（60 秒内不要重复发送）。',
      )
    } catch (err) {
      setError(friendlyError(err, '验证码发送失败，请稍后重试。'))
    } finally {
      setSending(false)
    }
  }

  const onLogin = async () => {
    if (!canLogin) return
    setBusy(true)
    setError(null)
    try {
      if (isUjing) await L.ujingLogin(phone.trim(), code.trim())
      else await L.shLogin(phone.trim(), code.trim())
      setCode('')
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
      title={isUjing ? '登录 U净洗衣' : '登录社慧通洗衣'}
      subtitle="手机号 + 短信验证码登录，登录态仅保存在本机"
      accentColor={isUjing ? colors.indigo : colors.sky}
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
      <Text style={styles.inputLabel}>短信验证码</Text>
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
          disabled={!canSend}
          style={[styles.codeBtn, !canSend && { opacity: 0.5 }]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.indigo} />
          ) : (
            <Text style={styles.codeBtnText}>
              {countdown > 0 ? `${countdown}s 后重发` : '发送验证码'}
            </Text>
          )}
        </PressableScale>
      </View>
      {hint ? <Text style={styles.hintText}>{hint}</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {error && !isUjing && L.shDiagnostics ? (
        <PressableScale
          onPress={() => {
            void Clipboard.setStringAsync(L.shDiagnostics ?? '')
              .then(() => showToast('诊断信息已复制，发给作者即可定位'))
              .catch(() => showToast('复制失败'))
          }}
          style={[styles.diagCopyBtn, { borderColor: colors.line }]}
        >
          <Text style={styles.diagCopyText}>复制诊断信息（发给作者定位本次登录失败）</Text>
        </PressableScale>
      ) : null}
      <PressableScale
        onPress={() => void onLogin()}
        disabled={!canLogin}
        style={[styles.primaryBtn, !canLogin && { opacity: 0.45 }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.onAccent} />
        ) : (
          <Text style={styles.primaryBtnText}>登录</Text>
        )}
      </PressableScale>
      <Text style={styles.loginNote}>
        {isUjing
          ? 'U净为独立账号，与趣智、一卡通、社慧通互不通用；洗衣需通过支付宝付款，不会在登录时扣费。'
          : '社慧通生活服务为独立账号，与趣智、一卡通、U净互不通用；洗衣使用钱包余额支付，余额不足请先到官方小程序充值。'}
      </Text>
    </Sheet>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    diagCopyBtn: {
      marginTop: 8,
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    diagCopyText: { color: colors.muted, fontSize: 10.5, fontWeight: '600' },
    switchOption: {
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
    switchOptionActive: {
      borderColor: colors.indigo,
      backgroundColor: colors.indigoSoft,
    },
    switchOptionIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    switchOptionTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    switchOptionSub: { marginTop: 2, color: colors.muted, fontSize: 9.5, lineHeight: 14 },
    switchCheck: {
      width: 21,
      height: 21,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    switchNote: {
      marginTop: 11,
      marginBottom: 4,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      lineHeight: 14,
      textAlign: 'center',
    },
    providerTab: {
      flex: 1,
      height: 36,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    providerTabActive: {
      backgroundColor: colors.surface,
      boxShadow: '0px 3px 8px rgba(0,0,0,0.1)',
    },
    providerTabText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
    providerTabTextActive: { color: colors.indigo, fontWeight: '800' },
    loginCard: { marginTop: 8, borderRadius: 20 },
    loginCardContent: { padding: 18, alignItems: 'center' },
    loginIcon: {
      width: 46,
      height: 46,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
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
    loginFootnote: { marginTop: 10, color: colors.subtle, fontSize: 9 },
    accountCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 12,
      padding: 12,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    accountIcon: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    accountSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    accountBalance: { marginTop: 2, color: colors.green, fontSize: 10.5, fontWeight: '800' },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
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
    warnCard: {
      marginTop: 10,
      padding: 10,
      borderRadius: 14,
      backgroundColor: colors.amber + '22',
    },
    warnRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
    },
    warnActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 8,
      marginTop: 8,
    },
    warnActionBtn: {
      height: 30,
      paddingHorizontal: 11,
      borderRadius: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: colors.surface,
    },
    warnActionText: { fontSize: 10.5, fontWeight: '800' },
    siteSearchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
    },
    scanCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      marginTop: 12,
      padding: 14,
      borderRadius: 20,
      boxShadow: '0px 6px 14px rgba(0,0,0,0.12)',
    },
    scanIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.2)',
    },
    scanTitle: { color: '#fff', fontSize: 13.5, fontWeight: '800' },
    scanSub: { marginTop: 3, color: 'rgba(255,255,255,0.82)', fontSize: 9.5 },
    card: {
      marginTop: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      boxShadow: '0px 6px 14px rgba(0,0,0,0.05)',
    },
    cardHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    cardHeadIcon: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    cardSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    pill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
    pillText: { fontSize: 9, fontWeight: '800' },
    sectionLabel: {
      marginTop: 12,
      marginBottom: 6,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      padding: 10,
      marginBottom: 7,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surfaceAlt,
    },
    optionRowActive: {
      borderColor: colors.indigo,
      backgroundColor: colors.indigoSoft,
    },
    optionName: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    optionSub: { marginTop: 2, color: colors.muted, fontSize: 9 },
    optionPrice: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    radio: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: colors.subtle,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    primaryBtn: {
      marginTop: 10,
      height: 44,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 16,
      backgroundColor: colors.indigo,
    },
    primaryBtnText: { color: colors.onAccent, fontSize: 12.5, fontWeight: '800' },
    payNote: { marginTop: 8, color: colors.subtle, fontSize: 9, lineHeight: 14 },
    hintText: { color: colors.green, fontSize: 9.5, marginTop: 4 },
    errorText: { color: colors.red, fontSize: 9.5, marginTop: 4 },
    detailBox: {
      marginTop: 11,
      paddingHorizontal: 11,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
    },
    detailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 8,
    },
    detailLabel: { color: colors.muted, fontSize: 9.5 },
    detailValue: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 10.5, fontWeight: '700' },
    runningHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 9,
      padding: 9,
      borderRadius: 12,
      backgroundColor: colors.indigoSoft,
    },
    runningHintText: { flex: 1, color: colors.indigo, fontSize: 9.5, lineHeight: 14 },
    actionRow: { flexDirection: 'row', gap: 7, marginTop: 11 },
    actionBtn: {
      flex: 1,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 5,
    },
    actionBtnText: { fontSize: 11, fontWeight: '800' },
    emptyCard: {
      marginTop: 12,
      padding: 18,
      alignItems: 'center',
      gap: 7,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    emptyText: { color: colors.subtle, fontSize: 10, textAlign: 'center', lineHeight: 15 },
    noteCard: {
      marginTop: 12,
      padding: 13,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    noteTitle: { color: colors.text, fontSize: 11, fontWeight: '800' },
    noteText: { marginTop: 6, color: colors.muted, fontSize: 9.5, lineHeight: 16 },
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
    loginNote: {
      marginTop: 10,
      marginBottom: 4,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      lineHeight: 14,
    },
    actionGrid: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
    },
    actionTilePrimary: {
      height: 50,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 8,
    },
    actionTilePrimaryText: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
    actionTileSecondary: {
      height: 50,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    actionTileSecondaryText: { color: colors.indigo, fontSize: 11.5, fontWeight: '800' },
    deviceList: {
      marginTop: 8,
      gap: 8,
    },
    deviceCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 11,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    deviceMain: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
    },
    deviceIndex: {
      width: 28,
      height: 28,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    deviceIndexText: { fontSize: 11.5, fontWeight: '800' },
    deviceName: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    deviceSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    deviceStatusRow: {
      marginTop: 5,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    deviceLive: { flex: 1, color: colors.indigo, fontSize: 9.5, fontWeight: '700' },
    deviceTools: { flexDirection: 'row', gap: 5, marginLeft: 6 },
    deviceToolBtn: {
      width: 28,
      height: 28,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    sheetLoading: {
      paddingVertical: 24,
      alignItems: 'center',
      gap: 8,
    },
    sheetLoadingText: { color: colors.muted, fontSize: 10.5 },
    sheetDeviceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 9,
      marginTop: 4,
    },
    sheetDeviceName: { flex: 1, minWidth: 0, color: colors.text, fontSize: 12.5, fontWeight: '800' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

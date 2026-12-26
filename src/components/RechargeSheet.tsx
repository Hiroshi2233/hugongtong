import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PressableScale } from './PressableScale'
import { router } from 'expo-router'
import { AlertTriangle, CreditCard, RefreshCw, Wallet } from 'lucide-react-native'
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Sheet } from './ui'
import { useTheme } from '../state/ThemeProvider'
import * as W from '../services/washpayer'
import type { ThemeColors } from '../theme'
import { friendlyError } from '../utils/errors'

export function RechargeSheet({
  visible,
  token,
  balance,
  onClose,
  onDone,
  onInvalidToken,
}: {
  visible: boolean
  token: string | null
  balance: string
  onClose: () => void
  onDone: () => void
  onInvalidToken: (message?: string) => Promise<void>
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [loading, setLoading] = useState(false)
  const [loadingInfo, setLoadingInfo] = useState(false)
  const [groups, setGroups] = useState<W.WpGroup[]>([])
  const [group, setGroup] = useState<W.WpGroup | null>(null)
  const [packages, setPackages] = useState<W.WpDiscount[]>([])
  const [pickedPkg, setPickedPkg] = useState<W.WpDiscount | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  const callbacksRef = useRef({ onClose, onInvalidToken })
  useEffect(() => {
    callbacksRef.current = { onClose, onInvalidToken }
  }, [onClose, onInvalidToken])

  const handleErr = useCallback(async (err: unknown, fallback: string) => {
    if (err instanceof W.WashpayerError && err.status === 401) {
      await callbacksRef.current.onInvalidToken(err.message)
      callbacksRef.current.onClose()
      return
    }
    setError(friendlyError(err, fallback))
  }, [])

  useEffect(() => {
    if (!visible || !token) return undefined
    let cancelled = false
    const timer = setTimeout(async () => {
      setLoading(true)
      setError(null)
      setGroups([])
      setGroup(null)
      setPackages([])
      setPickedPkg(null)
      try {
        const list = await W.wpRecentlyGroup(token)
        if (cancelled) return
        setGroups(list)
        if (list.length) {
          setGroup(list[0])
        } else {
          setError('还没有可充值的场地：请先用这台账号扫码充一次电，再回来充值。')
        }
      } catch (err) {
        if (!cancelled) await handleErr(err, '充值场地加载失败，请稍后重试。')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [visible, token, handleErr])

  useEffect(() => {
    if (!visible || !token || !group?.logicalCode) return undefined
    let cancelled = false
    const timer = setTimeout(async () => {
      setLoadingInfo(true)
      setError(null)
      setPackages([])
      setPickedPkg(null)
      try {
        const logicalCode = String(group.logicalCode)
        const groupId = String(group.groupId ?? '')
        const [asyn, first] = await Promise.all([
          W.wpAsynDiscountList(token, groupId, logicalCode).catch(() => null),
          W.wpFirstOrderSpecial(token, logicalCode).catch(() => null),
        ])
        if (cancelled) return
        const merged = [
          ...(asyn?.discountList ?? []),
          ...(first?.discountList ?? []),
        ].filter((item) => Number(item.payAmount) > 0)
        setPackages(merged)
        setPickedPkg(merged[0] ?? null)
      } catch (err) {
        if (!cancelled) await handleErr(err, '充值信息加载失败，请稍后重试。')
      } finally {
        if (!cancelled) setLoadingInfo(false)
      }
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [visible, token, group, reloadTick, handleErr])

  const submit = async () => {
    if (!token || !group?.logicalCode || submitting) return
    setError(null)
    if (!pickedPkg) {
      setError('当前场地暂未配置充值套餐，请联系场地运营商。')
      return
    }
    const attach: Record<string, unknown> = {
      ruleId: pickedPkg.id ?? pickedPkg.ruleId,
    }
    setSubmitting(true)
    try {
      const res = await W.wpRechargeGateway(token, {
        logicalCode: String(group.logicalCode),
        groupId: group.groupId ? String(group.groupId) : undefined,
        attachParas: attach,
      })
      if (res.payUrl) {
        const payUrl = String(res.payUrl)
        if (/^https?:\/\//i.test(payUrl)) {
          onClose()
          onDone()
          router.push({
            pathname: '/webview',
            params: { url: payUrl, title: '微信支付', autoPay: '1' },
          })
        } else {
          void Linking.openURL(payUrl).catch(() => {
            setError('未能打开微信，请确认已安装微信客户端。')
          })
        }
        return
      }
      if (res.checkoutCounterHTML) {
        onClose()
        onDone()
        router.push({
          pathname: '/webview',
          params: {
            html: String(res.checkoutCounterHTML),
            baseUrl: 'https://www.washpayer.com',
            title: '微信支付',
            autoPay: '1',
          },
        })
        return
      }
      if (res.outTradeNo) {
        setError(
          `充值订单 ${String(res.outTradeNo)} 已创建，但支付渠道未返回可在 App 内打开的支付页，请稍后到充电记录中查看或更换场地重试。`,
        )
        onDone()
        return
      }
      setError('支付渠道未返回支付页面，请稍后重试或联系场地运营商。')
    } catch (err) {
      const raw = err instanceof Error ? err.message : ''
      if (/充值金额错误|套餐充值/.test(raw)) {
        setError(
          `该场地的充值后台没有配置这个套餐（服务器返回：${raw}）。请切换其他场地或联系场地运营商。`,
        )
      } else {
        await handleErr(err, '发起充值失败，请稍后重试。')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit = Boolean(pickedPkg)

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        if (!submitting) onClose()
      }}
      title="钱包充值"
      subtitle={group ? `${group.groupName || '充电场地'} · 余额 ¥${Number(balance || 0).toFixed(2)}` : '选择充电场地'}
      accentColor="#059669"
    >
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.green} />
          <Text style={styles.loadingText}>正在读取充值场地…</Text>
        </View>
      ) : (
        <>
          <View style={styles.balanceRow}>
            <View style={styles.balanceIcon}>
              <Wallet size={18} color={colors.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.balanceLabel}>当前钱包余额</Text>
              <Text style={styles.balanceValue}>¥{Number(balance || 0).toFixed(2)}</Text>
            </View>
            <PressableScale
              onPress={() => {
                setError(null)
                setReloadTick((n) => n + 1)
              }}
              style={styles.refreshBtn}
              hitSlop={8}
            >
              <RefreshCw size={15} color={colors.green} />
            </PressableScale>
          </View>

          {groups.length > 1 ? (
            <>
              <Text style={styles.sectionTitle}>选择充值场地</Text>
              <View style={styles.groupWrap}>
                {groups.map((item) => {
                  const active = item.groupId === group?.groupId
                  return (
                    <PressableScale
                      key={`${item.groupId}-${item.logicalCode}`}
                      onPress={() => {
                        setGroup(item)
                        setError(null)
                      }}
                      style={[styles.groupChip, active && styles.groupChipActive]}
                    >
                      <Text style={[styles.groupChipText, active && { color: '#fff' }]}>
                        {item.groupName || item.logicalCode || '场地'}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>
            </>
          ) : null}

          {loadingInfo ? (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={colors.green} />
              <Text style={styles.loadingText}>正在读取充值方案…</Text>
            </View>
          ) : (
            <>
              {packages.length ? (
                <>
                  <Text style={styles.sectionTitle}>选择充值套餐</Text>
                  <View style={styles.pkgList}>
                    {packages.map((item, index) => {
                      const active =
                        pickedPkg && (pickedPkg.id ?? pickedPkg.ruleId) === (item.id ?? item.ruleId)
                      return (
                        <PressableScale
                          key={`${item.id ?? item.ruleId ?? index}`}
                          onPress={() => setPickedPkg(item)}
                          style={[styles.pkgRow, active && styles.pkgRowActive]}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.pkgTitle} numberOfLines={1}>
                              {item.name || `充值 ¥${Number(item.payAmount).toFixed(2)}`}
                            </Text>
                            {item.description ? (
                              <Text style={styles.pkgSub} numberOfLines={2}>
                                {item.description}
                              </Text>
                            ) : null}
                          </View>
                          <Text style={styles.pkgPrice}>
                            ¥{Number(item.payAmount).toFixed(2)}
                          </Text>
                        </PressableScale>
                      )
                    })}
                  </View>
                </>
              ) : (
                <View style={styles.warnBox}>
                  <AlertTriangle size={14} color={colors.amber} />
                  <Text style={styles.warnText}>
                    当前场地暂未配置充值套餐，请联系场地运营商，或切换其他场地后重试。
                  </Text>
                </View>
              )}

              {error ? (
                <View style={styles.errorBox}>
                  <AlertTriangle size={14} color={colors.red} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {packages.length ? (
                <PressableScale
                  onPress={() => void submit()}
                  disabled={!canSubmit || submitting}
                  style={[
                    styles.submitBtn,
                    (!canSubmit || submitting) && { opacity: 0.45 },
                  ]}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <CreditCard size={16} color="#fff" />
                  )}
                  <Text style={styles.submitText}>
                    {submitting ? '正在创建支付订单…' : '立即充值'}
                  </Text>
                </PressableScale>
              ) : null}
            </>
          )}

          {error && !packages.length ? (
            <View style={styles.errorBox}>
              <AlertTriangle size={14} color={colors.red} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Text style={styles.footNote}>
            充值由「湖工后勤生活服务」提供支付渠道，支付页面会在 App 内打开；支付完成后返回本页即可看到新余额。
          </Text>
        </>
      )}
    </Sheet>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    center: { alignItems: 'center', paddingVertical: 26, gap: 8 },
    loadingText: { color: colors.muted, fontSize: 11 },
    balanceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
    },
    balanceIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    balanceLabel: { color: colors.muted, fontSize: 10 },
    balanceValue: { marginTop: 2, color: colors.text, fontSize: 20, fontWeight: '800' },
    refreshBtn: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    sectionTitle: {
      marginTop: 14,
      marginBottom: 8,
      color: colors.text,
      fontSize: 12,
      fontFamily: 'serif',
      fontWeight: '800',
    },
    groupWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    groupChip: {
      paddingHorizontal: 12,
      height: 32,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    groupChipActive: { backgroundColor: '#059669' },
    groupChipText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    pkgList: { gap: 8 },
    pkgRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    pkgRowActive: { borderColor: colors.green, backgroundColor: colors.greenSoft },
    pkgTitle: { color: colors.text, fontSize: 12.5, fontWeight: '800' },
    pkgSub: { marginTop: 3, color: colors.muted, fontSize: 9.5, lineHeight: 14 },
    pkgPrice: { color: colors.green, fontSize: 14, fontWeight: '800' },
    warnBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 12,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.amber + '22',
    },
    warnText: { flex: 1, color: colors.amber, fontSize: 10.5, lineHeight: 16 },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 12,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.redSoft,
    },
    errorText: { flex: 1, color: colors.red, fontSize: 10.5, lineHeight: 16 },
    submitBtn: {
      marginTop: 14,
      height: 48,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: '#059669',
    },
    submitText: { color: '#fff', fontSize: 13, fontWeight: '800' },
    footNote: { marginTop: 12, color: colors.subtle, fontSize: 9.5, lineHeight: 15 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

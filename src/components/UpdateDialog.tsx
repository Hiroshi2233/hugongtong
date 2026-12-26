import AsyncStorage from '@react-native-async-storage/async-storage'
import { PressableScale } from './PressableScale'
import { useEffect, useMemo, useState } from 'react'
import { Download, ShieldCheck, Sparkles, X } from 'lucide-react-native'
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { splitUpdateNotes } from '../utils/updateNotes'
import type { ThemeColors } from '../theme'

const DISMISS_KEY = 'hgt.update.dismissed.v1'

function formatSize(bytes: number): string {
  if (!bytes) return ''
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.overlay,
    },
    card: {
      width: '100%',
      maxWidth: 360,
      maxHeight: '82%',
      padding: 19,
      borderRadius: 24,
      backgroundColor: colors.surface,
      boxShadow: '0px 16px 28px rgba(46,36,22,0.22)',
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    icon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    headText: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      color: colors.indigo,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      fontWeight: '700',
      letterSpacing: 0.5,
    },
    title: {
      marginTop: 2,
      color: colors.text,
      fontSize: 17,
      fontFamily: 'serif',
      fontWeight: '800',
    },
    close: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    versionRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      marginTop: 16,
    },
    version: {
      color: colors.text,
      fontSize: 24,
      fontFamily: 'sans-serif',
      fontWeight: '800',
    },
    sizePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    sizeText: {
      color: colors.muted,
      fontSize: 9,
      fontFamily: 'sans-serif',
      fontWeight: '600',
    },
    notes: {
      marginTop: 13,
      maxHeight: 250,
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      paddingVertical: 5,
    },
    dot: {
      width: 5,
      height: 5,
      marginTop: 6,
      borderRadius: 3,
      backgroundColor: colors.indigo,
    },
    noteText: {
      flex: 1,
      color: colors.text,
      fontSize: 11,
      fontFamily: 'sans-serif-medium',
      lineHeight: 18,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      marginTop: 11,
      backgroundColor: colors.line,
    },
    permission: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
      marginTop: 13,
      padding: 10,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
    },
    permissionText: {
      flex: 1,
      color: colors.muted,
      fontSize: 8.5,
      fontFamily: 'sans-serif',
      lineHeight: 14,
    },
    progressBox: {
      marginTop: 13,
    },
    progressHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    progressText: {
      color: colors.muted,
      fontSize: 9.5,
      fontFamily: 'sans-serif',
    },
    progressTrack: {
      height: 6,
      marginTop: 7,
      borderRadius: 4,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    progressBar: {
      height: '100%',
      borderRadius: 4,
      backgroundColor: colors.indigo,
    },
    installedText: {
      marginTop: 12,
      color: colors.green,
      fontSize: 9.5,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
    errorBox: {
      marginTop: 12,
      padding: 10,
      borderRadius: 11,
      backgroundColor: colors.redSoft,
    },
    errorText: {
      color: colors.red,
      fontSize: 9.5,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
    actions: {
      flexDirection: 'row',
      gap: 9,
      marginTop: 17,
    },
    laterButton: {
      flex: 1,
      height: 43,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    laterText: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    installButton: {
      flex: 1.45,
      height: 43,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    installText: {
      color: colors.onAccent,
      fontSize: 11.5,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

export function UpdateDialog() {
  const { update } = useApp()
  const { colors } = useTheme()
  const styles = useStyles()
  const [dismissed, setDismissed] = useState<number | null | undefined>(undefined)
  const [installedVersion, setInstalledVersion] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const raw = await AsyncStorage.getItem(DISMISS_KEY)
        const parsed = raw ? Number.parseInt(raw, 10) : NaN
        if (!cancelled) setDismissed(Number.isFinite(parsed) ? parsed : null)
      } catch {
        if (!cancelled) setDismissed(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const latest = update.info?.available ? update.info.latest : null
  const installed = Boolean(latest && installedVersion === latest.versionCode)
  const visible = Boolean(
    latest && dismissed !== undefined && dismissed !== latest.versionCode,
  )

  if (!latest || !visible) return null

  const notes = splitUpdateNotes(latest.notes)
  const current = update.info?.currentVersionName ?? ''

  const dismiss = () => {
    setDismissed(latest.versionCode)
    void AsyncStorage.setItem(DISMISS_KEY, String(latest.versionCode)).catch(
      () => undefined,
    )
  }

  const startInstall = async () => {
    if (update.downloading) return
    try {
      await update.downloadAndInstall(latest)
      setInstalledVersion(latest.versionCode)
    } catch {
      /* 错误会显示在 update.error */
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!update.downloading && !latest.force) dismiss()
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.head}>
            <View style={styles.icon}>
              <Sparkles size={20} color={colors.indigo} />
            </View>
            <View style={styles.headText}>
              <Text style={styles.eyebrow}>
                软件更新{current ? ` · 当前 v${current}` : ''}
              </Text>
              <Text style={styles.title}>发现新版本</Text>
            </View>
            {!update.downloading && !latest.force && !installed && (
              <PressableScale
                onPress={dismiss}
                style={styles.close}
                hitSlop={8}
                accessibilityLabel="关闭更新弹窗"
              >
                <X size={16} color={colors.muted} />
              </PressableScale>
            )}
          </View>

          <View style={styles.versionRow}>
            <Text style={styles.version}>v{latest.versionName}</Text>
            {latest.size ? (
              <View style={styles.sizePill}>
                <Text style={styles.sizeText}>{formatSize(latest.size)}</Text>
              </View>
            ) : null}
          </View>
          <ScrollView
            style={styles.notes}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            {notes.map((item, index) => (
              <View key={`${index}-${item}`} style={styles.noteRow}>
                <View style={styles.dot} />
                <Text style={styles.noteText}>{item}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.divider} />
          <View style={styles.permission}>
            <ShieldCheck size={13} color={colors.muted} />
            <Text style={styles.permissionText}>
              安装包下载后会校验完整性。首次更新时，请在系统提示中允许湖工通“安装未知应用”。
            </Text>
          </View>

          {update.downloading && (
            <View style={styles.progressBox}>
              <View style={styles.progressHead}>
                <ActivityIndicator size="small" color={colors.indigo} />
                <Text style={styles.progressText}>
                  正在下载更新 {update.progress}%
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressBar, { width: `${update.progress}%` }]}
                />
              </View>
            </View>
          )}

          {installed && (
            <Text style={styles.installedText}>
              安装程序已打开，请按系统提示完成安装；安装完成后重新打开湖工通即可。
            </Text>
          )}

          {update.error && !update.downloading && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{update.error}</Text>
            </View>
          )}

          {!update.downloading && (
            <View style={styles.actions}>
              {!latest.force && !installed && (
                <PressableScale onPress={dismiss} style={styles.laterButton}>
                  <Text style={styles.laterText}>稍后</Text>
                </PressableScale>
              )}
              {installed ? (
                <PressableScale onPress={dismiss} style={styles.installButton}>
                  <Text style={styles.installText}>完成</Text>
                </PressableScale>
              ) : (
                <PressableScale
                  onPress={() => void startInstall()}
                  style={styles.installButton}
                >
                  <Download size={14} color={colors.onAccent} />
                  <Text style={styles.installText}>
                    {update.error ? '重试更新' : '立即更新'}
                  </Text>
                </PressableScale>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  )
}

import { useMemo } from 'react'
import { PressableScale } from './PressableScale'
import { router } from 'expo-router'
import { ShieldCheck } from 'lucide-react-native'
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import type { ThemeColors } from '../theme'

export function HbeuEhallForm() {
  const {
    courses,
    lastSyncAt,
    ehallSyncing,
    ehallSyncError,
    syncEhallTimetable,
  } = useApp()
  const { ehallLogged } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()

  const syncText = lastSyncAt
    ? `上次同步：${new Date(lastSyncAt).getMonth() + 1}月${new Date(
        lastSyncAt,
      ).getDate()}日 ${String(new Date(lastSyncAt).getHours()).padStart(
        2,
        '0',
      )}:${String(new Date(lastSyncAt).getMinutes()).padStart(2, '0')} · ${courses.length} 门课程`
    : '尚未同步课表'

  return (
    <View>
      <View style={styles.ehallStatusRow}>
        <View
          style={[
            styles.ehallDot,
            { backgroundColor: ehallLogged ? colors.green : colors.amber },
          ]}
        />
        <Text style={styles.ehallStatusTitle}>
          {ehallLogged ? '办事大厅已登录' : '尚未登录办事大厅'}
        </Text>
      </View>
      <Text style={styles.ehallStatusText}>
        {ehallLogged
          ? '课表直接从办事大厅里的教务系统同步，无需再输入教务学号和密码。每次打开 App 会自动刷新，也可以在这里手动同步。'
          : '首次使用请先登录湖北工程学院办事大厅（统一身份认证）。登录一次后，课表、水电费 / 一卡通、服务大厅无需重复登录。'}
      </Text>
      <Text style={styles.ehallSyncText}>{syncText}</Text>

      {!ehallLogged ? (
        <PressableScale
          onPress={() => router.push('/hbeu-login')}
          style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.86 }]}
        >
          <Text style={styles.primaryText}>登录湖北工程学院办事大厅</Text>
        </PressableScale>
      ) : (
        <>
          <PressableScale
            onPress={syncEhallTimetable}
            disabled={ehallSyncing}
            style={({ pressed }) => [
              styles.primaryButton,
              ehallSyncing && styles.primaryButtonDisabled,
              pressed && { opacity: 0.86 },
            ]}
          >
            {ehallSyncing ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : null}
            <Text style={styles.primaryText}>
              {ehallSyncing ? '正在从教务系统同步课表…' : '立即同步课表'}
            </Text>
          </PressableScale>
          <PressableScale
            onPress={() => router.push('/hbeu-login')}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && { opacity: 0.86 },
            ]}
          >
            <Text style={styles.secondaryText}>重新登录办事大厅</Text>
          </PressableScale>
        </>
      )}

      {ehallSyncError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{ehallSyncError}</Text>
        </View>
      ) : null}

      <View style={styles.privacyRow}>
        <ShieldCheck size={12} color={colors.subtle} />
        <Text style={styles.privacyText}>
          不再保存教务系统的学号和密码；办事大厅登录态仅保存在本机，由系统统一认证页面管理。
        </Text>
      </View>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    errorBox: {
      marginTop: 13,
      padding: 11,
      borderRadius: 12,
      backgroundColor: colors.redSoft,
    },
    errorText: {
      color: colors.red,
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      lineHeight: 16,
    },
    primaryButton: {
      marginTop: 18,
      height: 48,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigo,
    },
    primaryButtonDisabled: {
      opacity: 0.45,
    },
    primaryText: {
      color: colors.onAccent,
      fontSize: 14,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    secondaryButton: {
      marginTop: 16,
      height: 46,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    secondaryText: {
      color: colors.indigo,
      fontSize: 13,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 5,
      marginTop: 14,
      paddingHorizontal: 4,
    },
    privacyText: {
      flex: 1,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
    ehallStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    ehallDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    ehallStatusTitle: {
      color: colors.text,
      fontSize: 12.5,
      fontFamily: 'serif',
      fontWeight: '700',
    },
    ehallStatusText: {
      marginTop: 8,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif',
      lineHeight: 16,
    },
    ehallSyncText: {
      marginTop: 9,
      color: colors.subtle,
      fontSize: 9.5,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

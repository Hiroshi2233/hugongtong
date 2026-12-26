import { useMemo } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ChevronLeft, CloudDownload, ShieldCheck, Smartphone } from 'lucide-react-native'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { HbeuEhallForm } from '../components/JwxtForms'
import type { ThemeColors } from '../theme'

function formatTime(timestamp: number | null): string {
  if (!timestamp) return '尚未导入'
  const date = new Date(timestamp)
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(
    date.getHours(),
  ).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export default function ImportScreen() {
  const { courses, lastSyncAt } = useApp()
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 34 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.head}>
          <PressableScale
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.backButton}
          >
            <ChevronLeft size={21} color={colors.text} />
          </PressableScale>
          <View style={styles.headIcon}>
            <CloudDownload size={23} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>导入课表</Text>
            <Text style={styles.subtitle}>
              通过湖北工程学院办事大厅自动同步教务课表
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <HbeuEhallForm />
        </View>

        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>上次导入</Text>
            <Text style={styles.statusValue}>{formatTime(lastSyncAt)}</Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>当前课程</Text>
            <Text style={styles.statusValue}>{courses.length} 门</Text>
          </View>
          <View style={[styles.statusRow, styles.statusRowLast]}>
            <Text style={styles.statusLabel}>导入方式</Text>
            <Text style={styles.statusValue}>办事大厅自动同步</Text>
          </View>
        </View>

        <View style={styles.stepsCard}>
          <View style={styles.stepRow}>
            <View style={styles.stepIndex}>
              <Text style={styles.stepIndexText}>1</Text>
            </View>
            <Text style={styles.stepText}>
              登录湖北工程学院办事大厅（统一身份认证）
            </Text>
          </View>
          <View style={styles.stepRow}>
            <View style={styles.stepIndex}>
              <Text style={styles.stepIndexText}>2</Text>
            </View>
            <Text style={styles.stepText}>
              登录后自动从办事大厅里的教务系统同步整学期课表，无需再输入教务学号和密码
            </Text>
          </View>
          <View style={[styles.stepRow, styles.stepRowLast]}>
            <View style={styles.stepIndex}>
              <Text style={styles.stepIndexText}>3</Text>
            </View>
            <Text style={styles.stepText}>
              之后每次打开 App 会自动刷新课表；登录态失效时，重新登录办事大厅即可
            </Text>
          </View>
        </View>

        <View style={styles.note}>
          <ShieldCheck size={13} color={colors.subtle} />
          <Text style={styles.noteText}>
            课表只读取办事大厅里的教务系统，不单独登录或保存教务密码；办事大厅登录态仅保存在本机，由学校统一认证页面管理。
          </Text>
        </View>
        <View style={styles.note}>
          <Smartphone size={13} color={colors.subtle} />
          <Text style={styles.noteText}>
            每次打开 App 会自动刷新课表，新同步的课表会覆盖本机现有课程。
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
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
      marginBottom: 16,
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
    headIcon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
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
    card: {
      padding: 17,
      borderRadius: 20,
      backgroundColor: colors.surface,
      boxShadow: '0px 10px 20px rgba(46,36,22,0.06)',
    },
    statusCard: {
      marginTop: 12,
      paddingHorizontal: 15,
      paddingVertical: 7,
      borderRadius: 17,
      backgroundColor: colors.surface,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    statusRowLast: {
      borderBottomWidth: 0,
    },
    statusLabel: {
      color: colors.muted,
      fontSize: 10.5,
      fontFamily: 'sans-serif-medium',
    },
    statusValue: {
      color: colors.text,
      fontSize: 10.5,
      fontFamily: 'sans-serif-medium',
      fontWeight: '600',
    },
    stepsCard: {
      marginTop: 12,
      paddingHorizontal: 15,
      paddingVertical: 11,
      borderRadius: 17,
      backgroundColor: colors.surface,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingVertical: 6,
    },
    stepRowLast: {},
    stepIndex: {
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    stepIndexText: {
      color: colors.indigo,
      fontSize: 9.5,
      fontFamily: 'sans-serif',
      fontWeight: '800',
    },
    stepText: {
      flex: 1,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif',
      lineHeight: 15,
    },
    note: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
      marginTop: 12,
      paddingHorizontal: 8,
    },
    noteText: {
      flex: 1,
      color: colors.subtle,
      fontSize: 9,
      fontFamily: 'sans-serif-medium',
      lineHeight: 15,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

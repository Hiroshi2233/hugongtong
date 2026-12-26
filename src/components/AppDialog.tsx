import { useMemo, useState, useSyncExternalStore } from 'react'
import { PressableScale } from './PressableScale'
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  type LucideIcon,
} from 'lucide-react-native'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'

type Tone = 'info' | 'warn' | 'danger' | 'success'
type ActionStyle = 'default' | 'cancel' | 'destructive'

export interface AppAlertButton {
  text: string
  style?: ActionStyle
  onPress?: () => void | Promise<void>
}

interface AlertSpec {
  title: string
  message?: string
  buttons: AppAlertButton[]
  tone: Tone
}

type Listener = () => void
let currentAlert: AlertSpec | null = null
const listeners = new Set<Listener>()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return currentAlert
}

function alertTone(title: string, buttons: AppAlertButton[]): Tone {
  if (buttons.some((button) => button.style === 'destructive')) return 'warn'
  if (/成功|已完成|已复制|已发送/.test(title)) return 'success'
  if (/失败|错误|无法|异常/.test(title)) return 'danger'
  return 'info'
}

export function appAlert(title: string, message?: string, buttons?: AppAlertButton[]) {
  const actions = buttons && buttons.length ? buttons : [{ text: '知道了' }]
  currentAlert = {
    title,
    message,
    buttons: actions,
    tone: alertTone(title, actions),
  }
  emit()
}

function dismissAlert(spec: AlertSpec, button?: AppAlertButton) {
  if (currentAlert === spec) {
    currentAlert = null
    emit()
  }
  if (button?.onPress) {
    setTimeout(() => {
      void button.onPress?.()
    }, 0)
  }
}

const TONE_ICONS: Record<Tone, LucideIcon> = {
  info: Info,
  warn: AlertTriangle,
  danger: AlertTriangle,
  success: CheckCircle2,
}

function useDialogStyles() {
  const { colors } = useTheme()
  return useMemo(() => createDialogStyles(colors), [colors])
}

function toneColors(colors: ThemeColors, tone: Tone) {
  if (tone === 'danger') return { fg: colors.red, bg: colors.redSoft }
  if (tone === 'warn') return { fg: colors.amber, bg: colors.amber + '22' }
  if (tone === 'success') return { fg: colors.green, bg: colors.greenSoft }
  return { fg: colors.indigo, bg: colors.indigoSoft }
}

function DialogCard({
  title,
  message,
  subtitle,
  tone = 'info',
  actions,
  input,
  icon,
}: {
  title: string
  message?: string
  subtitle?: string
  tone?: Tone
  actions: {
    key: string
    label: string
    style?: ActionStyle
    onPress: () => void
  }[]
  input?: {
    value: string
    onChangeText: (value: string) => void
    placeholder?: string
  }
  icon?: LucideIcon
}) {
  const { colors } = useTheme()
  const styles = useDialogStyles()
  const { fg, bg } = toneColors(colors, tone)
  const Icon = icon ?? TONE_ICONS[tone]
  const horizontal = actions.length === 2
  return (
    <View style={styles.card}>
      <View style={[styles.iconWrap, { backgroundColor: bg }]}>
        <Icon size={24} color={fg} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {input ? (
        <TextInput
          value={input.value}
          onChangeText={input.onChangeText}
          placeholder={input.placeholder}
          placeholderTextColor={colors.subtle}
          style={styles.input}
          autoFocus
        />
      ) : null}
      <View style={[styles.actions, horizontal && styles.actionsRow]}>
        {actions.map((action) => {
          const isCancel = action.style === 'cancel'
          const isDanger = action.style === 'destructive'
          return (
            <PressableScale
              key={action.key}
              onPress={action.onPress}
              style={({ pressed }) => [
                styles.actionButton,
                horizontal && { flex: 1 },
                isCancel
                  ? { backgroundColor: colors.surfaceAlt }
                  : isDanger
                    ? { backgroundColor: colors.red }
                    : { backgroundColor: colors.indigo },
                pressed && { opacity: 0.82 },
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  { color: isCancel ? colors.text : colors.onAccent },
                ]}
              >
                {action.label}
              </Text>
            </PressableScale>
          )
        })}
      </View>
    </View>
  )
}

export function AppAlertHost() {
  const styles = useDialogStyles()
  const spec = useSyncExternalStore(subscribe, getSnapshot, () => null)
  if (!spec) return null
  const fallback =
    spec.buttons.find((button) => button.style === 'cancel') ?? spec.buttons[0]
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => dismissAlert(spec, fallback)}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => dismissAlert(spec, fallback)}
        />
        <DialogCard
          title={spec.title}
          message={spec.message}
          tone={spec.tone}
          actions={spec.buttons.map((button, index) => ({
            key: `${index}-${button.text}`,
            label: button.text,
            style: button.style,
            onPress: () => dismissAlert(spec, button),
          }))}
        />
      </KeyboardAvoidingView>
    </Modal>
  )
}

export interface WebDialogRequest {
  id: string
  kind: 'alert' | 'confirm' | 'prompt'
  message: string
  defaultValue: string
  pageTitle: string
  url: string
}

export function parseWebDialog(data: string): WebDialogRequest | null {
  if (!data || data.indexOf('"hgt-dialog"') === -1) return null
  try {
    const parsed = JSON.parse(data) as Partial<WebDialogRequest> & { type?: string }
    if (
      parsed.type !== 'hgt-dialog' ||
      !parsed.id ||
      (parsed.kind !== 'alert' && parsed.kind !== 'confirm' && parsed.kind !== 'prompt')
    ) {
      return null
    }
    return {
      id: String(parsed.id),
      kind: parsed.kind,
      message: String(parsed.message ?? ''),
      defaultValue: String(parsed.defaultValue ?? ''),
      pageTitle: String(parsed.pageTitle ?? ''),
      url: String(parsed.url ?? ''),
    }
  } catch {
    return null
  }
}

export function resolveWebDialog(
  webRef: { current: { injectJavaScript: (script: string) => void } | null },
  id: string,
  confirmed: boolean,
  value = '',
) {
  const script = `(function(){try{if(window.__hgtDialogBridge&&window.__hgtDialogBridge.resolve){window.__hgtDialogBridge.resolve(${JSON.stringify(
    id,
  )},${confirmed ? 'true' : 'false'},${JSON.stringify(value)});}}catch(e){}return true;})();true;`
  webRef.current?.injectJavaScript(script)
}

function hostOf(url: string) {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

function WebDialogInner({
  request,
  onCancel,
  onConfirm,
}: {
  request: WebDialogRequest
  onCancel: () => void
  onConfirm: (value: string) => void
}) {
  const styles = useDialogStyles()
  const [value, setValue] = useState(request.defaultValue)
  const isAlert = request.kind === 'alert'
  const isPrompt = request.kind === 'prompt'
  const title = isPrompt ? '请输入内容' : request.kind === 'confirm' ? '请确认操作' : '网页提示'
  const tone: Tone = request.kind === 'confirm' ? 'warn' : 'info'
  const icon = request.kind === 'confirm' ? HelpCircle : TONE_ICONS.info
  const actions = isAlert
    ? [
        {
          key: 'ok',
          label: '知道了',
          style: 'default' as ActionStyle,
          onPress: () => onConfirm(''),
        },
      ]
    : [
        {
          key: 'cancel',
          label: '取消',
          style: 'cancel' as ActionStyle,
          onPress: onCancel,
        },
        {
          key: 'confirm',
          label: '确定',
          style: 'default' as ActionStyle,
          onPress: () => onConfirm(isPrompt ? value : ''),
        },
      ]
  return (
    <View style={styles.webCardWrap}>
      <DialogCard
        title={title}
        message={request.message}
        subtitle={request.pageTitle || hostOf(request.url)}
        tone={tone}
        icon={icon}
        actions={actions}
        input={
          isPrompt
            ? {
                value,
                onChangeText: setValue,
                placeholder: '请输入',
              }
            : undefined
        }
      />
    </View>
  )
}

export function WebDialogModal({
  request,
  onCancel,
  onConfirm,
}: {
  request: WebDialogRequest | null
  onCancel: () => void
  onConfirm: (value: string) => void
}) {
  const styles = useDialogStyles()
  return (
    <Modal
      visible={Boolean(request)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        {request ? (
          <WebDialogInner
            key={request.id}
            request={request}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  )
}

function createDialogStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 24,
      backgroundColor: colors.overlay,
    },
    webCardWrap: { width: '100%', maxWidth: 340, alignItems: 'center' },
    card: {
      width: '100%',
      maxWidth: 340,
      alignItems: 'center',
      padding: 22,
      borderRadius: 26,
      backgroundColor: colors.surface,
      boxShadow: '0px 10px 24px rgba(46,36,22,0.24)',
    },
    iconWrap: {
      width: 50,
      height: 50,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      marginTop: 13,
      color: colors.text,
      fontSize: 16,
      fontFamily: 'serif',
      fontWeight: '800',
      textAlign: 'center',
    },
    subtitle: {
      marginTop: 4,
      color: colors.subtle,
      fontSize: 9.5,
      fontFamily: 'serif',
      textAlign: 'center',
    },
    message: {
      marginTop: 8,
      color: colors.muted,
      fontSize: 12,
      fontFamily: 'sans-serif',
      lineHeight: 19,
      textAlign: 'center',
    },
    input: {
      width: '100%',
      height: 44,
      marginTop: 14,
      paddingHorizontal: 13,
      borderRadius: 13,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 12.5,
      fontFamily: 'sans-serif',
    },
    actions: {
      width: '100%',
      marginTop: 18,
      gap: 8,
    },
    actionsRow: {
      flexDirection: 'row',
    },
    actionButton: {
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
    actionText: {
      fontSize: 13,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
  })
}

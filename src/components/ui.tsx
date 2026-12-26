import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react-native'
import { X } from 'lucide-react-native'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors, ThemeMode } from '../theme'
import { PAPER_BODY_FONT, PAPER_LABEL_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { PressableScale } from './PressableScale'

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'indigo' | 'grey'

function toneColors(colors: ThemeColors, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'green':
      return { fg: colors.green, bg: colors.greenSoft }
    case 'amber':
      return { fg: colors.amber, bg: colors.amber + '22' }
    case 'red':
      return { fg: colors.red, bg: colors.redSoft }
    case 'blue':
      return { fg: colors.sky, bg: colors.skySoft }
    case 'indigo':
      return { fg: colors.indigo, bg: colors.indigoSoft }
    default:
      return { fg: colors.muted, bg: colors.surfaceAlt }
  }
}

function createStyles(colors: ThemeColors, mode: ThemeMode) {
  return StyleSheet.create({
    card: {
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      boxShadow: `0px 7px 16px rgba(46,36,22,${mode === 'dark' ? 0.14 : 0.05})`,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 18,
      marginBottom: 8,
      marginLeft: 2,
      marginRight: 2,
      gap: 12,
    },
    sectionTitle: {
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 18,
      lineHeight: 23,
      fontWeight: '700',
      letterSpacing: -0.1,
    },
    sectionAction: {
      color: colors.indigo,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 11.5,
      fontWeight: '600',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    pillText: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 10,
      fontWeight: '700',
    },
    segmented: {
      flexDirection: 'row',
      padding: 3,
      borderRadius: 22,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      position: 'relative',
      overflow: 'hidden',
      boxShadow: `0px 6px 14px rgba(46,36,22,${mode === 'dark' ? 0.14 : 0.05})`,
    },
    segmentIndicator: {
      position: 'absolute',
      top: 4,
      bottom: 4,
      left: 4,
      borderRadius: 18,
      backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.64)',
      borderWidth: 1,
      borderColor: colors.glassBorder,
      boxShadow: '0px 3px 8px rgba(46,36,22,0.10)',
    },
    segment: {
      flex: 1,
      height: 38,
      borderRadius: 19,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      zIndex: 1,
    },
    segmentText: {
      color: colors.muted,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 12.5,
      fontWeight: '600',
    },
    segmentTextActive: {
      color: colors.indigo,
      fontWeight: '700',
    },
    button: {
      height: 46,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 16,
    },
    buttonText: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13.5,
      fontWeight: '700',
    },
    sheetOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    sheetCard: {
      maxHeight: '88%',
      marginHorizontal: 10,
      marginBottom: 10,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: 18,
      paddingTop: 10,
      boxShadow: '0px 12px 26px rgba(46,36,22,0.22)',
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.line,
      marginBottom: 12,
    },
    sheetHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 12,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    sheetAccent: {
      width: 4,
      height: 34,
      borderRadius: 2,
      opacity: 0.9,
    },
    sheetTitle: {
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 20,
      lineHeight: 25,
      fontWeight: '700',
    },
    sheetSub: {
      marginTop: 3,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 11.5,
      lineHeight: 16,
    },
    sheetClose: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.redSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.red + '33',
    },
    errorText: {
      flex: 1,
      color: colors.red,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 11.5,
      lineHeight: 16,
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    infoLabel: {
      flex: 1,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 12,
    },
    infoValue: {
      color: colors.text,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 12.5,
      fontWeight: '600',
      maxWidth: '62%',
      textAlign: 'right',
    },
  })
}

function useUiStyles() {
  const { colors, mode } = useTheme()
  return useMemo(() => createStyles(colors, mode), [colors, mode])
}

export function Card({
  children,
  style,
  padded = true,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  padded?: boolean
}) {
  const styles = useUiStyles()
  return <View style={[styles.card, padded && { padding: 15 }, style]}>{children}</View>
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string
  action?: string
  onAction?: () => void
}) {
  const styles = useUiStyles()
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <PressableScale scaleTo={0.94} onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </PressableScale>
      ) : null}
    </View>
  )
}

export function StatusPill({
  label,
  tone = 'grey',
  dot = true,
}: {
  label: string
  tone?: Tone
  dot?: boolean
}) {
  const { colors } = useTheme()
  const styles = useUiStyles()
  const { fg, bg } = toneColors(colors, tone)
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {dot ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: fg }} /> : null}
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[]
  value: T
  onChange: (value: T) => void
}) {
  const { colors, motion } = useTheme()
  const styles = useUiStyles()
  const [width, setWidth] = useState(0)
  const count = options.length
  const index = Math.max(0, options.findIndex((item) => item.value === value))
  const gap = 4
  const segWidth = count > 0 && width > 0 ? (width - 6 - (count - 1) * gap) / count : 0
  const progress = useSharedValue(index)

  useEffect(() => {
    progress.value = withSpring(index, motion.springSnappy)
  }, [index, motion.springSnappy, progress])

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segWidth,
    transform: [{ translateX: progress.value * (segWidth + gap) }],
  }))

  return (
    <View style={styles.segmented} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {segWidth > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.segmentIndicator, indicatorStyle]} />
      ) : null}
      {options.map(({ value: key, label, icon: Icon }) => {
        const active = key === value
        return (
          <PressableScale
            key={key}
            scaleTo={0.96}
            onPress={() => {
              if (!active) onChange(key)
            }}
            style={styles.segment}
          >
            {Icon ? <Icon size={14} color={active ? colors.indigo : colors.muted} /> : null}
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export function ActionButton({
  label,
  icon: Icon,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  color,
  style,
}: {
  label: string
  icon?: LucideIcon
  onPress: () => void
  loading?: boolean
  disabled?: boolean
  variant?: 'primary' | 'soft' | 'danger' | 'ghost'
  color?: string
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useTheme()
  const styles = useUiStyles()
  const blocked = disabled || loading
  let bg: string = color ?? colors.indigo
  let fg = colors.onAccent
  let borderColor = 'transparent'
  let borderWidth = 0
  if (variant === 'soft') {
    bg = color ? `${color}22` : colors.indigoSoft
    fg = color ?? colors.indigo
  } else if (variant === 'danger') {
    bg = colors.redSoft
    fg = colors.red
  } else if (variant === 'ghost') {
    bg = 'transparent'
    fg = color ?? colors.indigo
    borderColor = colors.line
    borderWidth = 1
  }
  return (
    <PressableScale
      scaleTo={0.96}
      onPress={onPress}
      disabled={blocked}
      style={[
        styles.button,
        { backgroundColor: bg, borderColor, borderWidth },
        blocked && { opacity: 0.45 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : Icon ? (
        <Icon size={16} color={fg} />
      ) : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </PressableScale>
  )
}

export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  scroll = true,
  accentColor,
}: {
  visible: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  scroll?: boolean
  accentColor?: string
}) {
  const { colors, motion } = useTheme()
  const styles = useUiStyles()
  const insets = useSafeAreaInsets()
  const accent = accentColor ?? colors.indigo
  const [mounted, setMounted] = useState(visible)
  const mountedRef = useRef(visible)
  const opacity = useSharedValue(0)
  const translateY = useSharedValue(48)

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        mountedRef.current = true
        setMounted(true)
        opacity.value = 0
        translateY.value = 48
        opacity.value = withTiming(1, {
          duration: motion.duration.base,
          easing: Easing.out(Easing.cubic),
        })
        translateY.value = withSpring(0, motion.springSoft)
      }, 0)
      return () => clearTimeout(timer)
    }
    if (!mountedRef.current) return undefined
    opacity.value = withTiming(0, {
      duration: motion.close,
      easing: Easing.in(Easing.quad),
    })
    translateY.value = withTiming(
      48,
      { duration: motion.close, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) {
          mountedRef.current = false
          runOnJS(setMounted)(false)
        }
      },
    )
    return undefined
  }, [visible, opacity, translateY, motion])

  const backdropStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }))

  if (!mounted && !visible) return null

  return (
    <Modal
      visible={mounted || visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.sheetOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, backdropStyle]}
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          renderToHardwareTextureAndroid
          style={[
            styles.sheetCard,
            cardStyle,
            { paddingBottom: Math.max(insets.bottom, 12) + 6 },
          ]}
        >
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <View style={[styles.sheetAccent, { backgroundColor: accent }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
            </View>
            <PressableScale
              scaleTo={0.88}
              onPress={onClose}
              style={styles.sheetClose}
              accessibilityLabel="关闭"
            >
              <X size={16} color={colors.muted} />
            </PressableScale>
          </View>
          {scroll ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingBottom: 10 }}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

export function ErrorBanner({ message }: { message: string | null }) {
  const styles = useUiStyles()
  if (!message) return null
  return (
    <View style={[styles.errorBox, { marginTop: 10 }]}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  )
}

export function InfoRow({
  label,
  value,
  tint,
  icon: Icon,
  last = false,
}: {
  label: string
  value: string
  tint?: string
  icon?: LucideIcon
  last?: boolean
}) {
  const { colors } = useTheme()
  const styles = useUiStyles()
  return (
    <View style={[styles.infoRow, last && { borderBottomWidth: 0 }]}>
      {Icon ? <Icon size={15} color={tint ?? colors.indigo} /> : null}
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  )
}

export function EmptyHint({
  icon: Icon,
  title,
  text,
}: {
  icon: LucideIcon
  title: string
  text: string
}) {
  const { colors } = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingVertical: 22, paddingHorizontal: 16 }}>
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surfaceAlt,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.line,
        }}
      >
        <Icon size={19} color={colors.subtle} />
      </View>
      <Text
        style={{
          marginTop: 9,
          color: colors.text,
          fontFamily: PAPER_SERIF_FONT,
          fontSize: 15,
          fontWeight: '700',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          marginTop: 4,
          color: colors.muted,
          fontFamily: PAPER_BODY_FONT,
          fontSize: 11,
          lineHeight: 16,
          textAlign: 'center',
        }}
      >
        {text}
      </Text>
    </View>
  )
}
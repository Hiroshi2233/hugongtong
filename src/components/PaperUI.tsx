import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { BlurView, type BlurTint } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'
import {
  PAPER_BODY_FONT,
  PAPER_LABEL_FONT,
  PAPER_RADIUS,
  PAPER_SERIF_FONT,
  PAPER_SPACE,
  PAPER_TYPE,
} from '../theme/paper'
import { PressableScale } from './PressableScale'

export type GlassTargetRef = RefObject<ComponentRef<typeof View> | null>

const GlassBackdropContext = createContext<GlassTargetRef | null>(null)

export function GlassBackdropProvider({
  targetRef,
  children,
}: {
  targetRef: GlassTargetRef
  children: ReactNode
}) {
  return (
    <GlassBackdropContext.Provider value={targetRef}>
      {children}
    </GlassBackdropContext.Provider>
  )
}

export function useGlassBackdrop() {
  return useContext(GlassBackdropContext)
}

type GlassTone = 'paper' | 'moss' | 'dark'

function tintFor(mode: 'light' | 'dark', tone: GlassTone): [string, string, string] {
  if (tone === 'moss') {
    return ['rgba(60,110,92,0.34)', 'rgba(33,70,58,0.18)', 'rgba(24,54,45,0.28)']
  }
  if (tone === 'dark' || mode === 'dark') {
    return ['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.015)', 'rgba(255,255,255,0.06)']
  }
  return ['rgba(255,255,255,0.40)', 'rgba(255,255,255,0.04)', 'rgba(255,252,245,0.16)']
}

export function GlassSurface({
  children,
  style,
  contentStyle,
  blurTarget,
  intensity = 28,
  tint,
  tone = 'paper',
  blur = false,
  fill,
  rim,
  overlayColors,
  onLayout,
}: {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  contentStyle?: StyleProp<ViewStyle>
  blurTarget?: GlassTargetRef
  intensity?: number
  tint?: BlurTint
  tone?: GlassTone
  blur?: boolean
  fill?: string
  rim?: string
  /** 覆盖表面高光渐变（默认按主题 tintFor 生成）；底栏玻璃用更轻的一档 */
  overlayColors?: readonly [string, string, string]
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const { colors, mode, glass } = useTheme()
  const contextTarget = useGlassBackdrop()
  const target = blurTarget ?? contextTarget
  const flat = StyleSheet.flatten(style) ?? {}
  const radius =
    typeof flat.borderRadius === 'number' ? flat.borderRadius : PAPER_RADIUS.xl
  const stretch = typeof flat.height === 'number' || flat.flex != null
  const blurTint: BlurTint =
    tint ?? (tone === 'moss' || tone === 'dark' || mode === 'dark' ? 'dark' : 'light')
  const baseFill =
    tone === 'moss'
      ? mode === 'dark'
        ? 'rgba(26,56,47,0.42)'
        : 'rgba(50,95,80,0.24)'
      : tone === 'dark'
        ? mode === 'dark'
          ? 'rgba(18,18,16,0.46)'
          : 'rgba(42,40,36,0.34)'
        : glass.surface
  const backgroundColor = fill ?? baseFill
  const borderColor =
    rim ?? (tone === 'paper' ? glass.border : 'rgba(255,255,255,0.42)')

  return (
    <View
      onLayout={onLayout}
      style={[
        style,
        styles.shadowHost,
        {
          backgroundColor: 'transparent',
          borderWidth: 0,
          overflow: 'visible',
          borderRadius: radius,
          boxShadow:
            mode === 'dark'
              ? '0px 12px 28px rgba(0, 0, 0, 0.34)'
              : '0px 12px 28px rgba(80, 62, 40, 0.10)',
        },
      ]}
    >
      <View
        style={[
          styles.glassClip,
          {
            borderRadius: radius,
            borderColor,
            backgroundColor,
          },
          stretch && styles.fill,
        ]}
      >
        {blur && target ? (
          <BlurView
            pointerEvents="none"
            blurTarget={target}
            blurMethod="dimezisBlurViewSdk31Plus"
            intensity={intensity}
            tint={blurTint}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <LinearGradient
          pointerEvents="none"
          colors={overlayColors ?? tintFor(mode, tone)}
          locations={[0, 0.48, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0)', colors.glassHighlight, 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.specular}
        />
        <View style={[styles.glassContent, contentStyle]}>{children}</View>
      </View>
    </View>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

export function GlassSegmented<T extends string>({
  options,
  value,
  onChange,
  style,
  blurTarget,
  intensity = 26,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  style?: StyleProp<ViewStyle>
  blurTarget?: GlassTargetRef
  intensity?: number
}) {
  const { colors, mode, motion } = useTheme()
  const [trackWidth, setTrackWidth] = useState(0)
  const count = options.length
  const slot = trackWidth > 0 && count > 0 ? trackWidth / count : 0
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.value === value),
  )
  const lensX = useSharedValue(0)
  const stretch = useSharedValue(1)
  const squash = useSharedValue(1)

  useEffect(() => {
    if (slot <= 0) return
    lensX.value = withSpring(activeIndex * slot, motion.springSnappy)
    stretch.value = withSequence(
      withTiming(1.055, { duration: 55 }),
      withSpring(1, { damping: 17, stiffness: 280, mass: 0.72 }),
    )
    squash.value = withSequence(
      withTiming(0.92, { duration: 55 }),
      withSpring(1, { damping: 17, stiffness: 280, mass: 0.72 }),
    )
  }, [activeIndex, lensX, motion.springSnappy, slot, squash, stretch])

  const lensStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: lensX.value },
      { scaleX: stretch.value },
      { scaleY: squash.value },
    ],
  }))

  const lensFill = mode === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.42)'
  const lensGradient =
    mode === 'dark'
      ? (['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.10)'] as const)
      : (['rgba(255,255,255,0.58)', 'rgba(255,255,255,0.12)', 'rgba(255,252,245,0.30)'] as const)

  return (
    <GlassSurface
      blur
      blurTarget={blurTarget}
      intensity={intensity}
      style={[styles.segShell, style]}
      contentStyle={styles.segShellContent}
    >
      <View
        style={styles.segTrack}
        onLayout={(event) => setTrackWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {slot > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segLens,
              {
                width: Math.max(slot - 4, 0),
                backgroundColor: lensFill,
                borderColor: colors.glassHighlight,
                boxShadow:
                  mode === 'dark'
                    ? '0px 4px 12px rgba(0, 0, 0, 0.30)'
                    : '0px 4px 12px rgba(80, 62, 40, 0.12)',
              },
              lensStyle,
            ]}
          >
            <LinearGradient
              colors={lensGradient}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        ) : null}
        {options.map((item) => {
          const active = item.value === value
          return (
            <PressableScale
              key={item.value}
              scaleTo={0.96}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active) onChange(item.value)
              }}
              style={styles.segOption}
            >
              {item.icon ? <View style={styles.segOptionIcon}>{item.icon}</View> : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.segLabel,
                  { color: active ? colors.indigo : colors.muted },
                  active && styles.segLabelActive,
                ]}
              >
                {item.label}
              </Text>
            </PressableScale>
          )
        })}
      </View>
    </GlassSurface>
  )
}

export function PaperTabs<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  style?: StyleProp<ViewStyle>
}) {
  const { colors, motion } = useTheme()
  const [width, setWidth] = useState(0)
  const count = options.length
  const slot = width > 0 && count > 0 ? width / count : 0
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.value === value),
  )
  const underlineX = useSharedValue(0)

  useEffect(() => {
    if (slot <= 0) return
    underlineX.value = withSpring(activeIndex * slot, motion.springSnappy)
  }, [activeIndex, motion.springSnappy, slot, underlineX])

  const underlineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: underlineX.value }],
  }))

  return (
    <View
      style={[styles.paperTabs, { borderBottomColor: colors.line }, style]}
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
    >
      {slot > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.paperTabLine,
            {
              width: Math.max(slot - 30, 16),
              backgroundColor: colors.indigo,
            },
            underlineStyle,
          ]}
        />
      ) : null}
      {options.map((item) => {
        const active = item.value === value
        return (
          <PressableScale
            key={item.value}
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) onChange(item.value)
            }}
            style={styles.paperTab}
          >
            <Text
              style={[
                styles.paperTabText,
                { color: active ? colors.indigo : colors.muted },
                active && styles.paperTabTextActive,
              ]}
            >
              {item.label}
            </Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export function PaperLedger({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const { colors, mode } = useTheme()
  return (
    <View
      style={[
        styles.ledger,
        {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          boxShadow:
            mode === 'dark'
              ? '0px 8px 20px rgba(0, 0, 0, 0.28)'
              : '0px 8px 20px rgba(80, 62, 40, 0.07)',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

export function PaperSectionHeader({
  title,
  note,
  onPress,
  style,
}: {
  title: string
  note?: string
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useTheme()
  const content = (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionTitleRow}>
        <View style={[styles.sectionMark, { backgroundColor: colors.amber }]} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      </View>
      {note ? (
        <Text style={[styles.sectionNote, { color: onPress ? colors.indigo : colors.muted }]}>
          {note}
        </Text>
      ) : null}
    </View>
  )
  if (!onPress) return content
  return (
    <PressableScale
      scaleTo={0.985}
      onPress={onPress}
      accessibilityRole="button"
    >
      {content}
    </PressableScale>
  )
}

export function PaperPageHeader({
  micro,
  title,
  subtitle,
  right,
}: {
  micro: string
  title: string
  subtitle?: string
  right?: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderMain}>
        <Text style={[styles.pageMicro, { color: colors.muted }]}>{micro}</Text>
        <Text style={[styles.pageTitle, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.pageSubtitle, { color: colors.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  )
}

export const paperText = StyleSheet.create({
  serif: { fontFamily: PAPER_SERIF_FONT },
  body: { fontSize: PAPER_TYPE.body, fontFamily: PAPER_BODY_FONT },
  label: { fontSize: PAPER_TYPE.label, fontFamily: PAPER_LABEL_FONT },
})

const styles = StyleSheet.create({
  shadowHost: {
    position: 'relative',
  },
  glassClip: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    minHeight: 1,
  },
  fill: { flex: 1 },
  glassContent: { position: 'relative', zIndex: 1 },
  specular: {
    position: 'absolute',
    zIndex: 2,
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    opacity: 0.72,
  },
  segShell: { borderRadius: PAPER_RADIUS.pill },
  segShellContent: { padding: 3 },
  segTrack: {
    height: 42,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  segLens: {
    position: 'absolute',
    zIndex: 1,
    left: 2,
    top: 1,
    bottom: 1,
    borderRadius: PAPER_RADIUS.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  segOption: {
    flex: 1,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  segOptionIcon: { alignItems: 'center', justifyContent: 'center' },
  segLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
  segLabelActive: { fontWeight: '700' },
  paperTabs: {
    height: 42,
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  paperTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  paperTabText: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  paperTabTextActive: { fontWeight: '700' },
  paperTabLine: {
    position: 'absolute',
    bottom: -1,
    left: 15,
    height: 2.5,
    borderRadius: 2,
    opacity: 0.92,
  },
  ledger: {
    borderRadius: PAPER_RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PAPER_SPACE.md,
    marginTop: PAPER_SPACE.xl,
    marginBottom: PAPER_SPACE.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  sectionMark: { width: 3, height: 15, borderRadius: 2, opacity: 0.88 },
  sectionTitle: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: PAPER_TYPE.title,
    lineHeight: 25,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionNote: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  pageHeader: {
    paddingTop: PAPER_SPACE.sm,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: PAPER_SPACE.md,
  },
  pageHeaderMain: { flex: 1, minWidth: 0 },
  pageMicro: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '600',
    letterSpacing: 0.65,
  },
  pageTitle: {
    marginTop: 4,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: PAPER_TYPE.hero,
    lineHeight: 37,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    marginTop: 2,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 12.5,
    lineHeight: 18,
  },
})
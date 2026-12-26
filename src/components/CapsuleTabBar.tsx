import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { BlurView } from 'expo-blur'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import {
  Droplets,
  House,
  LayoutGrid,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native'
import { useTheme } from '../state/ThemeProvider'
import { PAPER_FONT } from '../theme/paper'
import { PressableScale } from './PressableScale'
import { GlassSurface, useGlassBackdrop } from './PaperUI'
import { useTabBlurTarget } from './TabBlurTarget'

const TAB_ORDER = ['today', 'life', 'services', 'profile'] as const
type TabName = (typeof TAB_ORDER)[number]

const TAB_META: Record<TabName, { label: string; icon: LucideIcon }> = {
  today: { label: '今日', icon: House },
  life: { label: '生活', icon: Droplets },
  services: { label: '服务', icon: LayoutGrid },
  profile: { label: '我的', icon: UserRound },
}

interface CapsuleTabBarProps {
  state: {
    index: number
    routes: { key: string; name: string }[]
  }
  navigateToTab: (routeKey: string) => void
  insets: { bottom: number }
}

function TabButton({
  routeKey,
  name,
  focused,
  onPress,
}: {
  routeKey: string
  name: TabName
  focused: boolean
  onPress: () => void
}) {
  const { colors, motion } = useTheme()
  const meta = TAB_META[name]
  const Icon = meta.icon
  const progress = useSharedValue(focused ? 1 : 0)

  useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, motion.springSnappy)
  }, [focused, motion.springSnappy, progress])

  const contentStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -1.2 * progress.value },
      { scale: 0.96 + progress.value * 0.04 },
    ],
  }))

  return (
    <PressableScale
      key={routeKey}
      scaleTo={0.9}
      accessibilityRole="tab"
      accessibilityLabel={meta.label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      style={styles.tab}
    >
      <Animated.View style={[styles.tabInner, contentStyle]}>
        <Icon
          size={19}
          color={focused ? colors.indigo : colors.muted}
          strokeWidth={focused ? 2.15 : 1.8}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { color: focused ? colors.indigo : colors.muted },
            focused && styles.labelActive,
          ]}
        >
          {meta.label}
        </Text>
      </Animated.View>
    </PressableScale>
  )
}

export function CapsuleTabBar({ state, navigateToTab, insets }: CapsuleTabBarProps) {
  const { colors, mode, motion } = useTheme()
  const backdrop = useGlassBackdrop()
  const [barWidth, setBarWidth] = useState(0)
  const activeRoute = state.routes[state.index]
  // 当前 tab 的页面内容 BlurTarget（底栏不在 BlurTarget 里面，避免 RenderNode 自引用崩溃）
  const tabBlurTarget = useTabBlurTarget(activeRoute?.name ?? '')
  const visibleRoutes = TAB_ORDER.map((name) =>
    state.routes.find((route) => route.name === name),
  ).filter((route): route is { key: string; name: TabName } => Boolean(route))
  const activeIndex = visibleRoutes.findIndex((route) => route.key === activeRoute?.key)
  const count = visibleRoutes.length
  const slot = barWidth > 0 && count > 0 ? barWidth / count : 0
  const indicatorX = useSharedValue(0)
  const stretch = useSharedValue(1)
  const squash = useSharedValue(1)
  const indicatorOpacity = useSharedValue(activeIndex >= 0 ? 1 : 0)

  useEffect(() => {
    if (activeIndex < 0) {
      indicatorOpacity.value = withTiming(0, { duration: 140 })
      return
    }
    if (slot <= 0) return
    indicatorOpacity.value = withTiming(1, { duration: 140 })
    indicatorX.value = withSpring(activeIndex * slot, motion.springSnappy)
    stretch.value = withSequence(
      withTiming(1.08, { duration: 55 }),
      withSpring(1, { damping: 17, stiffness: 280, mass: 0.72 }),
    )
    squash.value = withSequence(
      withTiming(0.92, { duration: 55 }),
      withSpring(1, { damping: 17, stiffness: 280, mass: 0.72 }),
    )
  }, [
    activeIndex,
    indicatorOpacity,
    indicatorX,
    motion.springSnappy,
    slot,
    squash,
    stretch,
  ])

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    transform: [
      { translateX: indicatorX.value },
      { scaleX: stretch.value },
      { scaleY: squash.value },
    ],
  }))

  if (!visibleRoutes.length) return null

  const lensFill = mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.12)'
  const lensGradient =
    mode === 'dark'
      ? (['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.01)', 'rgba(255,255,255,0.08)'] as const)
      : (['rgba(255,255,255,0.38)', 'rgba(255,255,255,0.02)', 'rgba(255,252,245,0.14)'] as const)
  // 底栏本体：不再叠重白（之前 fill 0.14 + 高光 0.40 + light tint 0.39 ≈ 七成白），
  // 改用 default tint（约 0.44×intensity 的薄白）+ 很轻的高光，让下面内容透出来
  const shellOverlay =
    mode === 'dark'
      ? (['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.01)', 'rgba(255,255,255,0.05)'] as const)
      : (['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.01)', 'rgba(255,255,255,0.07)'] as const)

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 8) + 8 }]}
    >
      <GlassSurface
        blur
        blurTarget={tabBlurTarget ?? undefined}
        style={styles.island}
        contentStyle={styles.islandContent}
        intensity={24}
        tint="default"
        overlayColors={shellOverlay}
        fill={mode === 'dark' ? 'rgba(18,17,15,0.30)' : 'rgba(255,255,255,0.08)'}
        rim={mode === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.78)'}
        onLayout={(event) => setBarWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {slot > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicator,
              {
                width: Math.max(slot - 8, 0),
                backgroundColor: lensFill,
                borderColor: colors.glassHighlight,
              },
              indicatorStyle,
            ]}
          >
            {tabBlurTarget ?? backdrop ? (
              <BlurView
                pointerEvents="none"
                blurTarget={tabBlurTarget ?? backdrop ?? undefined}
                blurMethod="dimezisBlurViewSdk31Plus"
                intensity={20}
                tint="default"
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <LinearGradient
              colors={lensGradient}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        ) : null}

        {visibleRoutes.map((route) => (
          <TabButton
            key={route.key}
            routeKey={route.key}
            name={route.name}
            focused={route.key === activeRoute?.key}
            onPress={() => {
              if (route.key !== activeRoute?.key) navigateToTab(route.key)
            }}
          />
        ))}
      </GlassSurface>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    alignItems: 'center',
  },
  island: {
    alignSelf: 'stretch',
    marginHorizontal: 12,
    height: 58,
    borderRadius: 29,
  },
  islandContent: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 0,
  },
  indicator: {
    position: 'absolute',
    zIndex: 1,
    left: 4,
    top: 5,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0px 4px 12px rgba(0,0,0,0.14)',
  },
  tab: {
    flex: 1,
    zIndex: 3,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  label: {
    fontFamily: PAPER_FONT.label,
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  labelActive: { fontWeight: '700' },
})
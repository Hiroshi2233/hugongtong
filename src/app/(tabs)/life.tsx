import { useCallback, useEffect, useState } from 'react'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Droplet } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSegmented, GlassSurface, PaperPageHeader } from '../../components/PaperUI'
import { TabBlurTarget } from '../../components/TabBlurTarget'
import { useApp } from '../../state/AppProvider'
import { useTheme } from '../../state/ThemeProvider'
import { weekNumberFor } from '../../utils/date'
import { ChargeScreen, type LifeTab } from './charge'
import { UtilityScreen } from './utility'

type LifeSegment = 'water' | LifeTab

const VALID_SEGMENTS: LifeSegment[] = ['water', 'laundry', 'charge']

function LifeScreenBody() {
  const { colors, mode, motion } = useTheme()
  const nav = useRouter()
  const insets = useSafeAreaInsets()
  const { schedule, semesterStart } = useApp()
  const params = useLocalSearchParams<{ segment?: string }>()
  const initial: LifeSegment = VALID_SEGMENTS.includes(params.segment as LifeSegment)
    ? (params.segment as LifeSegment)
    : 'water'
  const [segment, setSegment] = useState<LifeSegment>(initial)
  const contentOpacity = useSharedValue(1)
  const contentY = useSharedValue(0)

  useFocusEffect(
    useCallback(() => {
      if (!params.segment || !VALID_SEGMENTS.includes(params.segment as LifeSegment)) {
        return undefined
      }
      const timer = setTimeout(() => setSegment(params.segment as LifeSegment), 0)
      return () => clearTimeout(timer)
    }, [params.segment]),
  )

  useEffect(() => {
    contentOpacity.value = 0
    contentY.value = 8
    contentOpacity.value = withTiming(1, { duration: motion.duration.base })
    contentY.value = withSpring(0, motion.springSoft)
  }, [contentOpacity, contentY, motion.duration.base, motion.springSoft, segment])

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentY.value }],
  }))

  const week = Math.max(1, weekNumberFor(new Date(), semesterStart, schedule.weekStart))

  return (
    <View style={[styles.root, { paddingTop: insets.top + 4 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.headerWrap}>
        <PaperPageHeader
          micro={`第 ${week} 周 · 生活服务`}
          title="生活"
          subtitle="热水、洗衣、充电，一处看顾"
          right={
            <GlassSurface
              blur={false}
              style={styles.headGlass}
              contentStyle={styles.headGlassContent}
            >
              <Droplet size={19} color={colors.indigo} />
            </GlassSurface>
          }
        />
        <GlassSegmented
          options={[
            { value: 'water', label: '水电' },
            { value: 'laundry', label: '洗衣' },
            { value: 'charge', label: '充电' },
          ]}
          value={segment}
          onChange={(value) => {
            setSegment(value)
            // 用 useRouter 的实例而不是全局 router：全局 router 在首屏渲染前 / 重建时会抛
            // 「The imperative router is unavailable before the first render has finished」
            nav.setParams({ segment: value })
          }}
          style={styles.segment}
        />
      </View>

      <Animated.View style={[styles.content, contentStyle]}>
        {segment === 'water' ? (
          <UtilityScreen embedded />
        ) : (
          <ChargeScreen embedded mode={segment} />
        )}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerWrap: { paddingHorizontal: 16, paddingBottom: 2 },
  headGlass: { width: 40, height: 40, borderRadius: 20 },
  headGlassContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  segment: { marginTop: 12 },
  content: { flex: 1, overflow: 'hidden' },
})

export default function LifeScreen() {
  return (
    <TabBlurTarget name="life">
      <LifeScreenBody />
    </TabBlurTarget>
  )
}

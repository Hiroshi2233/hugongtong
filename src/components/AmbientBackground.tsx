import { StyleSheet, Text, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, {
  Defs,
  Ellipse,
  LinearGradient as SvgLinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg'
import { useTheme } from '../state/ThemeProvider'
import { PAPER_FONT } from '../theme/paper'

/**
 * 纸本底：暖纸渐变 + 大面积柔和墨晕 + 极低对比的水印。
 * 墨晕使用径向渐变自然淡出，不再使用被屏幕边缘硬裁切的实心圆。
 */
export function AmbientBackground() {
  const { colors, mode } = useTheme()
  const dark = mode === 'dark'
  const inkOpacity = dark ? 0.20 : 0.14
  const clayOpacity = dark ? 0.12 : 0.13
  const goldOpacity = dark ? 0.07 : 0.09
  const watermarkOpacity = dark ? 0.055 : 0.038

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, overflow: 'hidden' }]}
    >
      <LinearGradient
        colors={colors.canvas}
        locations={[0, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 800"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient id="paperPine" cx="336" cy="44" r="310" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.indigo} stopOpacity={inkOpacity} />
            <Stop offset="0.46" stopColor={colors.indigo} stopOpacity={inkOpacity * 0.34} />
            <Stop offset="1" stopColor={colors.indigo} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="paperClay" cx="18" cy="684" r="310" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.amber} stopOpacity={clayOpacity} />
            <Stop offset="0.52" stopColor={colors.amber} stopOpacity={clayOpacity * 0.28} />
            <Stop offset="1" stopColor={colors.amber} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="paperGold" cx="288" cy="530" r="220" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.amber} stopOpacity={goldOpacity} />
            <Stop offset="1" stopColor={colors.amber} stopOpacity={0} />
          </RadialGradient>
          <SvgLinearGradient id="paperFiber" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={dark ? 0.03 : 0.26} />
            <Stop offset="0.45" stopColor="#ffffff" stopOpacity={0} />
            <Stop offset="1" stopColor={colors.shadow} stopOpacity={dark ? 0.09 : 0.035} />
          </SvgLinearGradient>
        </Defs>

        <Rect x="0" y="0" width="400" height="800" fill="url(#paperFiber)" />
        <Ellipse cx="336" cy="44" rx="310" ry="330" fill="url(#paperPine)" />
        <Ellipse cx="18" cy="684" rx="310" ry="320" fill="url(#paperClay)" />
        <Ellipse cx="288" cy="530" rx="220" ry="240" fill="url(#paperGold)" />
      </Svg>

      <Text style={[styles.watermarkA, { color: colors.text, opacity: watermarkOpacity }]}>湖工</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  watermarkA: {
    position: 'absolute',
    top: 142,
    right: -8,
    fontFamily: PAPER_FONT.display,
    fontSize: 146,
    lineHeight: 154,
    fontWeight: '700',
    letterSpacing: -7,
    transform: [{ rotate: '-6deg' }],
  },
})
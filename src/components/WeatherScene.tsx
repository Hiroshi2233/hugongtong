import { useEffect, useMemo, useState } from 'react'
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg'
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import type { WeatherKind } from '../types'
import { isRainKind, isSnowKind } from '../services/weather'

const SKY: Record<
  WeatherKind,
  { day: [string, string, string]; night: [string, string, string] }
> = {
  sunny: {
    day: ['#2f6fdd', '#5f9cf4', '#c9e2ff'],
    night: ['#030617', '#101b3b', '#263457'],
  },
  partly: {
    day: ['#3c76d6', '#6f9fe8', '#cbdcef'],
    night: ['#071026', '#172547', '#2d3a60'],
  },
  cloudy: {
    day: ['#506784', '#7d94ad', '#c5d1dd'],
    night: ['#0d121d', '#1d2635', '#333e4e'],
  },
  overcast: {
    day: ['#4f5b69', '#788593', '#b8c1ca'],
    night: ['#0d1015', '#1d222a', '#333a45'],
  },
  lightRain: {
    day: ['#435a75', '#6a829d', '#aebbc9'],
    night: ['#080e17', '#141f2c', '#263646'],
  },
  moderateRain: {
    day: ['#3b5068', '#607892', '#a3b0be'],
    night: ['#070c14', '#121b28', '#233140'],
  },
  heavyRain: {
    day: ['#303f52', '#52657a', '#8d9aa8'],
    night: ['#050910', '#101722', '#1e2836'],
  },
  rainstorm: {
    day: ['#273440', '#465769', '#7d8a98'],
    night: ['#04070c', '#0c111a', '#18202b'],
  },
  thunderstorm: {
    day: ['#191a32', '#303153', '#5d5f83'],
    night: ['#050512', '#101024', '#232343'],
  },
  lightSnow: {
    day: ['#687e9e', '#96abc5', '#d6dfea'],
    night: ['#0d121d', '#1f2b3d', '#3b4a60'],
  },
  moderateSnow: {
    day: ['#5d7393', '#8da2bd', '#d0d9e4'],
    night: ['#0d121d', '#1f2b3d', '#3b4a60'],
  },
  heavySnow: {
    day: ['#536a8b', '#849ab5', '#c9d4e0'],
    night: ['#0d121d', '#1f2b3d', '#3b4a60'],
  },
  sleet: {
    day: ['#566b88', '#879bb2', '#c2ccd7'],
    night: ['#0d121d', '#1f2b3d', '#3b4a60'],
  },
  fog: {
    day: ['#8d98a6', '#b4bcc5', '#dde1e5'],
    night: ['#111215', '#232323', '#41403a'],
  },
  haze: {
    day: ['#87887a', '#b2ad96', '#ded7c0'],
    night: ['#111215', '#232323', '#41403a'],
  },
  dust: {
    day: ['#94774d', '#b99b6d', '#dfcfae'],
    night: ['#111215', '#232323', '#41403a'],
  },
}

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

function rayPath(
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  count: number,
  spread: number,
): string {
  const parts: string[] = []
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2
    const at = (radius: number, offset: number) =>
      `${(cx + Math.cos(angle + offset) * radius).toFixed(1)} ${(
        cy +
        Math.sin(angle + offset) * radius
      ).toFixed(1)}`
    parts.push(
      `M${at(inner, -spread)} L${at(outer, 0)} L${at(inner, spread)} Z`,
    )
  }
  return parts.join(' ')
}

function Sun({
  top,
  right,
  size,
  muted,
}: {
  top: number
  right: number
  size: number
  muted: boolean
}) {
  const pulse = useSharedValue(0)
  const spin = useSharedValue(0)

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 3600, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    )
    spin.value = withRepeat(
      withTiming(1, { duration: 70000, easing: Easing.linear }),
      -1,
    )
    return () => {
      cancelAnimation(pulse)
      cancelAnimation(spin)
    }
  }, [pulse, spin])

  const style = useAnimatedStyle(() => ({
    opacity: muted ? 0.68 : interpolate(pulse.value, [0, 1], [0.9, 1]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.98, 1.03]) }],
  }))
  const raysStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
    opacity: muted ? 0.18 : 0.5,
  }))

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.celestial,
        { top, right, width: size, height: size },
        style,
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, raysStyle]}>
        <Svg width={size} height={size} viewBox="0 0 160 160">
          <Defs>
            <RadialGradient id="sunRays" cx="50%" cy="50%" r="50%">
              <Stop offset="0.45" stopColor="#FFE7A1" stopOpacity="0" />
              <Stop offset="0.66" stopColor="#FFE7A1" stopOpacity="0.55" />
              <Stop offset="1" stopColor="#FFD46B" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Path d={rayPath(80, 80, 46, 77, 8, 0.028)} fill="url(#sunRays)" />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} viewBox="0 0 160 160">
        <Defs>
          <RadialGradient id="sunOrb" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFEF8" />
            <Stop offset="0.27" stopColor="#FFF5C2" />
            <Stop offset="0.4" stopColor="#FFE684" />
            <Stop offset="0.5" stopColor="#FFD45C" />
            <Stop offset="0.54" stopColor="#FFC83C" stopOpacity="0.92" />
            <Stop offset="0.62" stopColor="#FFC83C" stopOpacity="0.3" />
            <Stop offset="0.8" stopColor="#FFC83C" stopOpacity="0.1" />
            <Stop offset="1" stopColor="#FFC83C" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="80" cy="80" r="78" fill="url(#sunOrb)" />
      </Svg>
    </Animated.View>
  )
}

function Moon({
  top,
  right,
  size,
}: {
  top: number
  right: number
  size: number
}) {
  const glow = useSharedValue(0)
  useEffect(() => {
    glow.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 4600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 4600, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    )
    return () => cancelAnimation(glow)
  }, [glow])

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(glow.value, [0, 1], [0.82, 1]),
    transform: [{ scale: interpolate(glow.value, [0, 1], [0.98, 1.02]) }],
  }))

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.celestial,
        { top, right, width: size, height: size },
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 130 130">
        <Defs>
          <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#EEF2FF" stopOpacity="0.24" />
            <Stop offset="0.55" stopColor="#DFE7FF" stopOpacity="0.08" />
            <Stop offset="1" stopColor="#DFE7FF" stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="moonFill" x1="0" y1="0" x2="0.8" y2="1">
            <Stop offset="0" stopColor="#FFFDF0" />
            <Stop offset="0.7" stopColor="#F5F0D8" />
            <Stop offset="1" stopColor="#DDD6BC" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="65" cy="65" r="63" fill="url(#moonGlow)" />
        <Path
          d="M65 17 A48 48 0 1 0 65 113 A35 48 0 0 1 65 17 Z"
          fill="url(#moonFill)"
        />
      </Svg>
    </Animated.View>
  )
}

function Star({
  left,
  top,
  delay,
  size,
}: {
  left: number
  top: number
  delay: number
  size: number
}) {
  const twinkle = useSharedValue(0)
  useEffect(() => {
    twinkle.value = withRepeat(
      withSequence(
        withDelay(
          delay,
          withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        ),
        withTiming(0.12, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    )
    return () => cancelAnimation(twinkle)
  }, [delay, twinkle])

  const style = useAnimatedStyle(() => ({
    opacity: twinkle.value,
    transform: [{ scale: interpolate(twinkle.value, [0, 1], [0.6, 1.3]) }],
  }))

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: `${left}%`,
          top,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#fff',
        },
        style,
      ]}
    />
  )
}

const CLOUD_PATHS = [
  'M24 44 C14.6 44 7 37.6 7 30 C7 22.8 13.2 17 20.6 16.6 C23.2 7.6 31.6 1 41.2 1 C51 1 59.4 7.8 61.6 17.2 C63.8 16.2 66.2 15.7 68.6 15.7 C77.2 15.7 84.2 21.2 86.2 28.2 C91.4 28.8 95.5 33 95.5 38.1 C95.5 41.5 92.8 44 89.4 44 Z',
  'M20 44 C10.8 44 4.5 38 4.5 30.6 C4.5 23.4 10 17.7 17.4 16.9 C20.1 7.2 28.8 1 38.8 1 C48.8 1 57.2 8.2 59.3 18 C63.2 15.6 67.6 15.4 71.6 16.6 C73.8 10.8 79.2 7 85.2 7 C93.6 7 100 13.2 100 21.6 C100 22.1 99.9 22.6 99.8 23.1 C104 25 107 29 107 33.8 C107 39.8 102.6 44 96.6 44 Z',
  'M16 45 C7 45 1.5 39 1.5 31.2 C1.5 24.3 6.4 18.4 13.4 17 C16.5 7.5 25.4 1 35.6 1 C46.2 1 54.8 8.8 56.4 19.2 C59 17.8 62 17.2 65 17.2 C74.4 17.2 82 23.6 83.6 31.8 C89.4 32.4 94 37 94 42.2 C94 43.5 93.6 44 92.4 44 Z',
]

function Cloud({
  id,
  width,
  top,
  opacity,
  duration,
  delay,
  dark,
  sceneWidth,
  variant,
}: {
  id: string
  width: number
  top: number
  opacity: number
  duration: number
  delay: number
  dark: boolean
  sceneWidth: number
  variant: number
}) {
  const progress = useSharedValue(0)

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1),
    )
    return () => cancelAnimation(progress)
  }, [progress, delay, duration])

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(progress.value, [0, 1], [-width, sceneWidth]),
      },
    ],
  }))

  const height = width * 0.46
  const gradientId = `cloudFill-${id}`
  const path = CLOUD_PATHS[variant % CLOUD_PATHS.length]
  const topColor = dark
    ? 'rgba(112,126,145,0.96)'
    : 'rgba(255,255,255,0.97)'
  const bottomColor = dark
    ? 'rgba(54,68,86,0.98)'
    : 'rgba(204,220,240,0.96)'

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top,
          width,
          height,
          opacity,
        },
        style,
      ]}
    >
      <Svg width={width} height={height} viewBox="0 0 110 46">
        <Defs>
          <SvgLinearGradient id={gradientId} x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0" stopColor={topColor} />
            <Stop offset="1" stopColor={bottomColor} />
          </SvgLinearGradient>
        </Defs>
        <Path d={path} fill={`url(#${gradientId})`} />
      </Svg>
    </Animated.View>
  )
}

function StillCloud({
  id,
  left,
  top,
  width,
  opacity,
  dark,
  variant,
}: {
  id: string
  left: number
  top: number
  width: number
  opacity: number
  dark: boolean
  variant: number
}) {
  const bob = useSharedValue(0)
  useEffect(() => {
    bob.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 5200, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    )
    return () => cancelAnimation(bob)
  }, [bob])

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(bob.value, [0, 1], [-4, 5]) }],
  }))

  const height = width * 0.46
  const gradientId = `stillCloudFill-${id}`
  const path = CLOUD_PATHS[variant % CLOUD_PATHS.length]
  const topColor = dark
    ? 'rgba(112,126,145,0.96)'
    : 'rgba(255,255,255,0.98)'
  const bottomColor = dark
    ? 'rgba(54,68,86,0.98)'
    : 'rgba(204,220,240,0.97)'

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left,
          top,
          width,
          height,
          opacity,
        },
        style,
      ]}
    >
      <Svg width={width} height={height} viewBox="0 0 110 46">
        <Defs>
          <SvgLinearGradient id={gradientId} x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0" stopColor={topColor} />
            <Stop offset="1" stopColor={bottomColor} />
          </SvgLinearGradient>
        </Defs>
        <Path d={path} fill={`url(#${gradientId})`} />
      </Svg>
    </Animated.View>
  )
}

function CloudCeiling({
  width,
  height,
  dark,
  snow,
}: {
  width: number
  height: number
  dark: boolean
  snow: boolean
}) {
  const breathe = useSharedValue(0)
  useEffect(() => {
    breathe.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 9000, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    )
    return () => cancelAnimation(breathe)
  }, [breathe])
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(breathe.value, [0, 1], [0.94, 1]),
  }))
  const top = snow
    ? 'rgba(166,181,201,0.99)'
    : dark
      ? 'rgba(62,75,93,0.99)'
      : 'rgba(96,110,128,0.98)'
  const bottom = snow
    ? 'rgba(108,126,150,0.98)'
    : dark
      ? 'rgba(27,37,50,0.99)'
      : 'rgba(54,67,83,0.98)'

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: -12,
          top: -12,
          width: width + 24,
          height,
        },
        style,
      ]}
    >
      <Svg
        width={width + 24}
        height={height}
        viewBox="0 0 100 52"
        preserveAspectRatio="none"
      >
        <Defs>
          <SvgLinearGradient id="ceilingFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="0.45" stopColor={top} stopOpacity="0.98" />
            <Stop offset="0.7" stopColor={bottom} stopOpacity="0.6" />
            <Stop offset="0.86" stopColor={bottom} stopOpacity="0.24" />
            <Stop offset="1" stopColor={bottom} stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Path
          d="M0 0 H100 V33 C88 45 76 36 63 42 C49 49 39 37 27 43 C16 48 7 40 0 45 Z"
          fill="url(#ceilingFill)"
        />
      </Svg>
    </Animated.View>
  )
}

function RainDrop({
  left,
  width,
  height,
  duration,
  delay,
  slant,
  opacity,
  sceneHeight,
}: {
  left: number
  width: number
  height: number
  duration: number
  delay: number
  slant: number
  opacity: number
  sceneHeight: number
}) {
  const progress = useSharedValue(0)
  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1),
    )
    return () => cancelAnimation(progress)
  }, [delay, duration, progress])

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          progress.value,
          [0, 1],
          [-height - 30, sceneHeight + 40],
        ),
      },
      {
        translateX: interpolate(
          progress.value,
          [0, 1],
          [0, sceneHeight * 0.12],
        ),
      },
      { rotate: `${slant}deg` },
    ],
  }))

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: `${left}%`,
          top: 0,
          width,
          height,
          borderRadius: 999,
          backgroundColor: `rgba(206,235,255,${opacity})`,
        },
        style,
      ]}
    />
  )
}

function SnowFlake({
  left,
  size,
  duration,
  delay,
  drift,
  sceneHeight,
  detailed,
}: {
  left: number
  size: number
  duration: number
  delay: number
  drift: number
  sceneHeight: number
  detailed: boolean
}) {
  const progress = useSharedValue(0)
  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1),
    )
    return () => cancelAnimation(progress)
  }, [delay, duration, progress])

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          progress.value,
          [0, 1],
          [-size - 20, sceneHeight + 30],
        ),
      },
      {
        translateX: interpolate(
          progress.value,
          [0, 0.25, 0.5, 0.75, 1],
          [0, drift, -drift * 0.55, drift * 0.8, 0],
        ),
      },
      { rotate: `${interpolate(progress.value, [0, 1], [0, 300])}deg` },
    ],
  }))

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: `${left}%`,
          top: 0,
          width: size,
          height: size,
        },
        style,
      ]}
    >
      {detailed ? (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M12 2 V22 M3.5 7 L20.5 17 M3.5 17 L20.5 7 M12 4 L9.5 2 M12 4 L14.5 2 M12 20 L9.5 22 M12 20 L14.5 22 M5 8 L3 6 M5 16 L3 18 M19 8 L21 6 M19 16 L21 18"
            stroke="#F8FCFF"
            strokeWidth="1.35"
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: 'rgba(248,252,255,0.92)',
          }}
        />
      )}
    </Animated.View>
  )
}

const BOLT_A_PATH = [
  'M64 4 L57 20 L69 28 L54 45 L66 55 L50 76 L62 88 L47 112 L59 126 L45 156 L53 170 L44 198',
  'M57 20 L81 32 L75 45',
  'M54 45 L33 56 L39 69',
  'M66 55 L87 66 L81 78',
  'M50 76 L29 85 L33 97',
  'M47 112 L69 123 L63 137',
  'M45 156 L66 166 L60 179',
].join(' ')

const BOLT_B_PATH = [
  'M40 6 L34 22 L45 30 L31 54 L42 64 L29 90 L38 102 L27 136 L34 148 L28 158',
  'M34 22 L15 34',
  'M42 64 L61 74',
  'M29 90 L47 102',
  'M27 136 L45 146',
].join(' ')

function flicker(peak: number) {
  return withSequence(
    withTiming(peak, { duration: 55, easing: Easing.out(Easing.quad) }),
    withTiming(peak * 0.18, { duration: 70 }),
    withTiming(peak * 0.9, { duration: 45 }),
    withTiming(peak * 0.3, { duration: 55 }),
    withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }),
  )
}

function Lightning({
  areaHeight,
  top,
}: {
  areaHeight: number
  top: number
}) {
  const boltA = useSharedValue(0)
  const boltB = useSharedValue(0)

  useEffect(() => {
    boltA.value = withRepeat(
      withSequence(
        withDelay(2600, flicker(1)),
        withDelay(5300, flicker(0.8)),
        withDelay(6800, flicker(0.92)),
      ),
      -1,
    )
    boltB.value = withRepeat(
      withSequence(
        withDelay(4200, flicker(0.72)),
        withDelay(5600, flicker(0.55)),
        withDelay(8600, flicker(0.82)),
      ),
      -1,
    )
    return () => {
      cancelAnimation(boltA)
      cancelAnimation(boltB)
    }
  }, [boltA, boltB])

  const skyStyle = useAnimatedStyle(() => ({
    opacity:
      Math.max(boltA.value, boltB.value) *
      interpolate(areaHeight, [0, 400], [0.16, 0.34]),
  }))
  const cloudLight = useAnimatedStyle(() => ({
    opacity: Math.max(boltA.value, boltB.value) * 0.72,
  }))
  const styleA = useAnimatedStyle(() => ({
    opacity: boltA.value,
    transform: [{ scale: interpolate(boltA.value, [0, 1], [0.985, 1.012]) }],
  }))
  const styleB = useAnimatedStyle(() => ({
    opacity: boltB.value,
    transform: [{ scale: interpolate(boltB.value, [0, 1], [0.99, 1.008]) }],
  }))

  const boltHeight = Math.max(120, Math.round(areaHeight * 0.88))
  const mainWidth = Math.min(118, Math.round(areaHeight * 0.42))
  const secondWidth = Math.round(mainWidth * 0.62)

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.flashFill, skyStyle]} />
      <View style={[styles.boltLayer, { height: areaHeight, top }]}>
        <Animated.View
          style={[
            styles.cloudLight,
            { height: Math.round(areaHeight * 0.62) },
            cloudLight,
          ]}
        >
          <LinearGradient
            colors={['rgba(216,228,255,0.62)', 'rgba(216,228,255,0)']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={{ flex: 1 }}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.bolt,
            { right: '14%', width: mainWidth, height: boltHeight, top: 2 },
            styleA,
          ]}
        >
          <Svg
            width={mainWidth}
            height={boltHeight}
            viewBox="0 0 120 200"
            preserveAspectRatio="none"
          >
            <Path
              d={BOLT_A_PATH}
              stroke="#BFD8FF"
              strokeWidth="12"
              strokeOpacity="0.22"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d={BOLT_A_PATH}
              stroke="#D5E4FF"
              strokeWidth="5.4"
              strokeOpacity="0.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d={BOLT_A_PATH}
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeOpacity="0.98"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>

        <Animated.View
          style={[
            styles.bolt,
            {
              right: '46%',
              width: secondWidth,
              height: Math.round(boltHeight * 0.78),
              top: 10,
            },
            styleB,
          ]}
        >
          <Svg
            width={secondWidth}
            height={Math.round(boltHeight * 0.78)}
            viewBox="0 0 80 160"
            preserveAspectRatio="none"
          >
            <Path
              d={BOLT_B_PATH}
              stroke="#BFD8FF"
              strokeWidth="6"
              strokeOpacity="0.18"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d={BOLT_B_PATH}
              stroke="#E4EEFF"
              strokeWidth="2.1"
              strokeOpacity="0.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      </View>
    </View>
  )
}

function FogBand({
  top,
  height,
  opacity,
  duration,
  reverse,
}: {
  top: number
  height: number
  opacity: number
  duration: number
  reverse?: boolean
}) {
  const shift = useSharedValue(0)
  useEffect(() => {
    shift.value = withRepeat(
      withTiming(1, { duration, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    )
    return () => cancelAnimation(shift)
  }, [duration, shift])

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          shift.value,
          [0, 1],
          reverse ? [34, -34] : [-34, 34],
        ),
      },
      {
        translateY: interpolate(shift.value, [0, 1], [-4, 5]),
      },
    ],
  }))

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: -70,
          right: -70,
          top,
          height,
          opacity,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={[
          'rgba(244,247,249,0)',
          'rgba(244,247,249,0.8)',
          'rgba(238,243,247,0.5)',
          'rgba(244,247,249,0)',
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={{ flex: 1, borderRadius: height / 2 }}
      />
    </Animated.View>
  )
}

function FogLayer({ sceneHeight }: { sceneHeight: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <FogBand top={sceneHeight * 0.08} height={90} opacity={0.55} duration={16000} />
      <FogBand top={sceneHeight * 0.32} height={110} opacity={0.42} duration={21000} reverse />
      <FogBand top={sceneHeight * 0.56} height={100} opacity={0.3} duration={25000} />
      <FogBand top={sceneHeight * 0.78} height={80} opacity={0.2} duration={29000} reverse />
    </View>
  )
}

function DustStreak({
  left,
  top,
  width,
  opacity,
  duration,
  delay,
  reverse,
}: {
  left: number
  top: number
  width: number
  opacity: number
  duration: number
  delay: number
  reverse?: boolean
}) {
  const shift = useSharedValue(0)
  useEffect(() => {
    shift.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, true),
    )
    return () => cancelAnimation(shift)
  }, [delay, duration, shift])

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          shift.value,
          [0, 1],
          reverse ? [46, -46] : [-46, 46],
        ),
      },
    ],
  }))

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: `${left}%`,
          top: `${top}%`,
          width,
          height: 1.6,
          borderRadius: 2,
          backgroundColor: `rgba(216,184,132,${opacity})`,
        },
        style,
      ]}
    />
  )
}

function DustMote({
  left,
  top,
  size,
  duration,
  delay,
  dust,
}: {
  left: number
  top: number
  size: number
  duration: number
  delay: number
  dust: boolean
}) {
  const progress = useSharedValue(0)
  useEffect(() => {
    progress.value = withRepeat(
      withDelay(
        delay,
        withTiming(1, { duration, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    )
    return () => cancelAnimation(progress)
  }, [delay, duration, progress])

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [16, -18]) },
      { translateX: interpolate(progress.value, [0, 1], [-10, 12]) },
    ],
    opacity: interpolate(progress.value, [0, 0.5, 1], [0.18, 0.55, 0.18]),
  }))

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: `${left}%`,
          top: `${top}%`,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dust
            ? 'rgba(177,130,67,0.6)'
            : 'rgba(176,164,126,0.5)',
        },
        style,
      ]}
    />
  )
}

function HazeDustLayer({
  sceneHeight,
  dust,
}: {
  sceneHeight: number
  dust: boolean
}) {
  const motes = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: Math.round(seeded(i, 61) * 96),
        top: 8 + Math.round(seeded(i, 65) * 72),
        size: 2 + seeded(i, 69) * 3.4,
        duration: 6500 + Math.round(seeded(i, 73) * 7000),
        delay: Math.round(seeded(i, 77) * 5000),
      })),
    [],
  )
  const streaks = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        left: Math.round(seeded(i, 81) * 80),
        top: 10 + Math.round(seeded(i, 85) * 70),
        width: 100 + seeded(i, 89) * 160,
        opacity: 0.14 + seeded(i, 93) * 0.2,
        duration: 9000 + Math.round(seeded(i, 97) * 9000),
        delay: Math.round(seeded(i, 101) * 5000),
        reverse: i % 2 === 0,
      })),
    [],
  )

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {dust &&
        streaks.map((streak, i) => (
          <DustStreak
            key={`streak-${i}`}
            left={streak.left}
            top={streak.top}
            width={streak.width}
            opacity={streak.opacity}
            duration={streak.duration}
            delay={streak.delay}
            reverse={streak.reverse}
          />
        ))}
      {motes.map((mote, i) => (
        <DustMote
          key={`mote-${i}`}
          left={mote.left}
          top={mote.top}
          size={mote.size}
          duration={mote.duration}
          delay={mote.delay}
          dust={dust}
        />
      ))}
      <LinearGradient
        colors={
          dust
            ? [
                'rgba(208,173,116,0.1)',
                'rgba(198,160,98,0.18)',
                'rgba(178,137,79,0.28)',
              ]
            : [
                'rgba(226,214,174,0.12)',
                'rgba(220,207,164,0.22)',
                'rgba(210,195,149,0.3)',
              ]
        }
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
}

function BottomWash({
  kind,
  snow,
  rain,
  fog,
}: {
  kind: WeatherKind
  snow: boolean
  rain: boolean
  fog: boolean
}) {
  let colors: [string, string, string] = [
    'rgba(226,234,246,0)',
    'rgba(226,234,246,0.06)',
    'rgba(218,228,242,0.14)',
  ]
  if (rain || kind === 'thunderstorm') {
    colors = [
      'rgba(9,22,39,0)',
      'rgba(9,22,39,0.16)',
      'rgba(7,17,31,0.32)',
    ]
  } else if (snow) {
    colors = [
      'rgba(232,241,252,0)',
      'rgba(226,238,252,0.16)',
      'rgba(218,233,249,0.28)',
    ]
  } else if (fog || kind === 'haze') {
    colors = [
      'rgba(236,240,244,0)',
      'rgba(232,237,242,0.18)',
      'rgba(226,232,238,0.34)',
    ]
  } else if (kind === 'sunny' || kind === 'partly') {
    colors = [
      'rgba(255,228,176,0)',
      'rgba(255,220,162,0.06)',
      'rgba(255,206,132,0.13)',
    ]
  }
  return (
    <LinearGradient
      pointerEvents="none"
      colors={colors}
      locations={[0, 0.62, 1]}
      style={StyleSheet.absoluteFill}
    />
  )
}

export function WeatherScene({
  kind,
  night,
  topInset = 0,
  topArea,
  style,
}: {
  kind: WeatherKind
  night: boolean
  topInset?: number
  /** 主体（太阳/月亮/云层）所在高度，降水仍覆盖整个场景 */
  topArea?: number
  style?: StyleProp<ViewStyle>
}) {
  const [size, setSize] = useState({ width: 390, height: 240 })
  const palette = night ? SKY[kind].night : SKY[kind].day
  const rain = isRainKind(kind)
  const snow = isSnowKind(kind)
  const fog = kind === 'fog'
  const haze = kind === 'haze'
  const dust = kind === 'dust'
  const storm = kind === 'thunderstorm'
  const sceneHeight = Math.max(140, size.height)
  const focusHeight = Math.max(
    140,
    Math.min(sceneHeight - topInset, (topArea ?? sceneHeight) - topInset),
  )

  const showSun =
    !night && ['sunny', 'partly', 'fog', 'haze', 'dust'].includes(kind)
  const showMoon = night && (kind === 'sunny' || kind === 'partly')
  const showStars = night && (kind === 'sunny' || kind === 'partly')
  const ceiling =
    kind === 'overcast' ||
    rain ||
    snow ||
    storm
  const darkCloud =
    kind === 'overcast' || rain || snow || storm || kind === 'cloudy'
  const celestialSize = Math.min(146, Math.round(size.width * 0.39))
  const celestialTop = topInset + Math.round(focusHeight * 0.1)
  const celestialRight = Math.round(size.width * 0.05)

  const clouds = useMemo(() => {
    const plan: {
      layer: 'back' | 'mid' | 'front'
      top: number
      width: number
      opacity: number
      duration: number
      delay: number
      variant: number
    }[] = []
    const add = (
      layer: 'back' | 'mid' | 'front',
      topFrac: number,
      widthBase: number,
      opacity: number,
      duration: number,
      delay: number,
      variant: number,
    ) => {
      plan.push({
        layer,
        top: topInset + Math.round(focusHeight * topFrac),
        width: Math.min(widthBase, Math.round(size.width * 0.58)),
        opacity,
        duration,
        delay,
        variant,
      })
    }

    if (kind === 'sunny') {
      add('back', 0.15, 78, 0.18, 98000, 0, 1)
    } else if (kind === 'partly') {
      add('back', 0.1, 92, 0.34, 82000, 0, 0)
      add('mid', 0.34, 138, 0.88, 30000, 900, 1)
      add('front', 0.57, 158, 0.62, 41000, 6500, 2)
    } else if (kind === 'cloudy') {
      add('back', 0.08, 104, 0.5, 78000, 0, 0)
      add('back', 0.3, 90, 0.38, 90000, 6000, 2)
      add('mid', 0.36, 146, 0.82, 34000, 1600, 1)
      add('front', 0.58, 166, 0.66, 44000, 7800, 2)
    } else if (kind === 'overcast') {
      add('back', 0.2, 110, 0.42, 82000, 0, 1)
      add('mid', 0.34, 150, 0.8, 36000, 2000, 0)
      add('mid', 0.5, 132, 0.64, 41000, 7800, 2)
    } else if (rain || snow || storm) {
      add('back', 0.18, 112, 0.42, 85000, 0, 1)
      add('mid', 0.31, 152, 0.84, 35000, 1800, 0)
      add('mid', 0.47, 128, 0.7, 40000, 6400, 2)
      add('front', 0.58, 170, 0.6, 46000, 9800, 1)
    } else if (fog) {
      add('back', 0.22, 104, 0.26, 96000, 0, 1)
    } else {
      add('back', 0.16, 96, 0.24, 98000, 0, 2)
    }
    return plan
  }, [kind, rain, snow, storm, fog, focusHeight, size.width, topInset])

  const rainDrops = useMemo(() => {
    if (!rain) return []
    const count =
      kind === 'lightRain'
        ? 42
        : kind === 'moderateRain'
          ? 62
          : kind === 'sleet'
            ? 28
            : kind === 'thunderstorm'
              ? 92
              : kind === 'rainstorm'
                ? 84
                : 74
    return Array.from({ length: count }, (_, i) => {
      const near = seeded(i, 7) > 0.55
      return {
        left: Math.round(seeded(i, 2) * 100),
        width: near ? 1.6 + seeded(i, 15) * 0.9 : 0.8 + seeded(i, 15) * 0.8,
        height: near ? 18 + seeded(i, 12) * 18 : 10 + seeded(i, 12) * 11,
        duration:
          (storm || kind === 'rainstorm' ? 420 : 560) +
          Math.round(seeded(i, 5) * (near ? 360 : 580)),
        delay: Math.round(seeded(i, 9) * 900),
        slant: 6 + seeded(i, 19) * 8,
        opacity: near ? 0.65 : 0.35,
      }
    })
  }, [kind, rain, storm])

  const flakes = useMemo(() => {
    if (!snow) return []
    const detailed =
      kind === 'lightSnow' ? 12 : kind === 'moderateSnow' ? 18 : 24
    const small =
      kind === 'lightSnow' ? 34 : kind === 'moderateSnow' ? 50 : 68
    return [
      ...Array.from({ length: detailed }, (_, i) => ({
        left: Math.round(seeded(i, 21) * 100),
        size: 8 + seeded(i, 24) * 7,
        duration: 6200 + Math.round(seeded(i, 27) * 4200),
        delay: Math.round(seeded(i, 31) * 4600),
        drift: 18 + seeded(i, 34) * 42,
        detailed: true,
      })),
      ...Array.from({ length: small }, (_, i) => ({
        left: Math.round(seeded(i, 41) * 100),
        size: 2.2 + seeded(i, 44) * 3,
        duration: 4800 + Math.round(seeded(i, 47) * 4200),
        delay: Math.round(seeded(i, 51) * 4800),
        drift: 12 + seeded(i, 54) * 30,
        detailed: false,
      })),
    ]
  }, [kind, snow])

  const stars = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: 3 + seeded(i, 63) * 92,
        top:
          topInset +
          Math.round(focusHeight * (0.04 + seeded(i, 67) * 0.52)),
        delay: Math.round(seeded(i, 71) * 2600),
        size: 1.6 + seeded(i, 75) * 1.4,
      })),
    [focusHeight, topInset],
  )

  const stillClouds = useMemo(() => {
    if (kind === 'partly') {
      return [
        {
          left: Math.round(size.width * 0.46),
          top: topInset + Math.round(focusHeight * 0.3),
          width: Math.round(size.width * 0.42),
          opacity: 0.94,
          variant: 1,
        },
      ]
    }
    if (kind === 'cloudy') {
      return [
        {
          left: Math.round(size.width * 0.2),
          top: topInset + Math.round(focusHeight * 0.22),
          width: Math.round(size.width * 0.44),
          opacity: 0.9,
          variant: 0,
        },
        {
          left: Math.round(size.width * 0.52),
          top: topInset + Math.round(focusHeight * 0.4),
          width: Math.round(size.width * 0.38),
          opacity: 0.78,
          variant: 2,
        },
      ]
    }
    if (ceiling) {
      return [
        {
          left: Math.round(size.width * 0.06),
          top: topInset + Math.round(focusHeight * 0.28),
          width: Math.round(size.width * 0.42),
          opacity: 0.6,
          variant: 1,
        },
        {
          left: Math.round(size.width * 0.58),
          top: topInset + Math.round(focusHeight * 0.36),
          width: Math.round(size.width * 0.38),
          opacity: 0.48,
          variant: 0,
        },
      ]
    }
    return []
  }, [kind, focusHeight, size.width, ceiling, topInset])

  const ceilingHeight = Math.round(
    focusHeight *
      (kind === 'lightRain'
        ? 0.36
        : kind === 'moderateRain'
          ? 0.42
          : kind === 'heavyRain' || kind === 'rainstorm'
            ? 0.48
            : kind === 'thunderstorm'
              ? 0.5
              : snow
                ? 0.36
                : 0.46),
  )

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (width > 0 && height > 0) setSize({ width, height })
  }

  const renderCloud = (cloud: (typeof clouds)[number], index: number) => (
    <Cloud
      key={`cloud-${index}`}
      id={`${kind}-${index}`}
      width={cloud.width}
      top={cloud.top}
      opacity={cloud.opacity}
      duration={cloud.duration}
      delay={cloud.delay}
      dark={darkCloud}
      sceneWidth={size.width}
      variant={cloud.variant}
    />
  )

  return (
    <View style={[styles.scene, style]} onLayout={onLayout} pointerEvents="none">
      <LinearGradient colors={palette} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={[
          'rgba(255,238,196,0.1)',
          'rgba(255,238,196,0)',
          'rgba(7,15,32,0.2)',
        ]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.inner}>
        {ceiling && (
          <CloudCeiling
            width={size.width}
            height={ceilingHeight}
            dark={darkCloud}
            snow={snow}
          />
        )}
        {clouds
          .filter((cloud) => cloud.layer === 'back')
          .map((cloud, index) => renderCloud(cloud, index))}

        {showSun && (
          <Sun
            top={celestialTop}
            right={celestialRight}
            size={celestialSize}
            muted={haze || dust}
          />
        )}
        {showMoon && (
          <Moon
            top={celestialTop + 12}
            right={celestialRight + 8}
            size={Math.round(celestialSize * 0.82)}
          />
        )}
        {showStars &&
          stars.map((star, i) => (
            <Star
              key={`star-${i}`}
              left={star.left}
              top={star.top}
              delay={star.delay}
              size={star.size}
            />
          ))}

        {stillClouds.map((cloud, i) => (
          <StillCloud
            key={`still-${i}`}
            id={`${kind}-still-${i}`}
            left={cloud.left}
            top={cloud.top}
            width={cloud.width}
            opacity={cloud.opacity}
            dark={darkCloud}
            variant={cloud.variant}
          />
        ))}

        {clouds
          .filter((cloud) => cloud.layer === 'mid')
          .map((cloud, index) => renderCloud(cloud, 20 + index))}

        {rain &&
          rainDrops.map((drop, i) => (
            <RainDrop
              key={`rain-${i}`}
              left={drop.left}
              width={drop.width}
              height={drop.height}
              duration={drop.duration}
              delay={drop.delay}
              slant={drop.slant}
              opacity={drop.opacity}
              sceneHeight={sceneHeight}
            />
          ))}

        {snow &&
          flakes.map((flake, i) => (
            <SnowFlake
              key={`snow-${i}`}
              left={flake.left}
              size={flake.size}
              duration={flake.duration}
              delay={flake.delay}
              drift={flake.drift}
              sceneHeight={sceneHeight}
              detailed={flake.detailed}
            />
          ))}

        {storm && <Lightning areaHeight={focusHeight} top={topInset} />}

        {clouds
          .filter((cloud) => cloud.layer === 'front')
          .map((cloud, index) => renderCloud(cloud, 40 + index))}

        {fog && <FogLayer sceneHeight={sceneHeight} />}
        {(haze || dust) && (
          <HazeDustLayer sceneHeight={sceneHeight} dust={dust} />
        )}

        <BottomWash kind={kind} snow={snow} rain={rain} fog={fog} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  scene: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    backgroundColor: '#4f8ef7',
  },
  inner: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  celestial: {
    position: 'absolute',
  },
  flashFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(226,231,255,0.9)',
  },
  boltLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  cloudLight: {
    position: 'absolute',
    top: 0,
    left: -24,
    right: -24,
  },
  bolt: {
    position: 'absolute',
  },
})
/* eslint-disable react-hooks/immutability -- Reanimated shared values are mutated through their .value setter */
import { useEffect } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'

export function AnimatedSwitch({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean
  onValueChange: (next: boolean) => void
  disabled?: boolean
  accessibilityLabel?: string
}) {
  const { colors, motion, mode } = useTheme()
  const progress = useSharedValue(value ? 1 : 0)
  const press = useSharedValue(1)

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, motion.springSnappy)
  }, [motion.springSnappy, progress, value])

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors.surfaceAlt, colors.indigo],
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors.line, colors.indigo],
    ),
  }))
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 18 }, { scale: press.value }],
  }))

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      onPressIn={() => {
        press.value = withSpring(1.08, motion.springSnappy)
      }}
      onPressOut={() => {
        press.value = withSpring(1, motion.springSnappy)
      }}
      style={[styles.wrap, disabled && { opacity: 0.45 }]}
    >
      <Animated.View
        style={[
          styles.track,
          trackStyle,
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            { backgroundColor: mode === 'dark' ? '#F1ECE2' : '#FFFDF8' },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: 2,
  },
  track: {
    width: 46,
    height: 28,
    borderRadius: 14,
    padding: 3,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0px 2px 6px rgba(0,0,0,0.08)',
  },
  thumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    boxShadow: '0px 1.5px 3px rgba(0,0,0,0.16)',
  },
})
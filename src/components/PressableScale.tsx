/* eslint-disable react-hooks/immutability -- Reanimated shared values are mutated through their .value setter */
import type { ReactNode, Ref } from 'react'
import {
  Pressable,
  type GestureResponderEvent,
  type PressableInstance,
  type PressableProps,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export function PressableScale({
  children,
  style,
  scaleTo,
  onPressIn,
  onPressOut,
  disabled,
  ref,
  ...rest
}: Omit<PressableProps, 'style'> & {
  children?: ReactNode
  style?: PressableProps['style']
  ref?: Ref<PressableInstance>
  scaleTo?: number
}) {
  const { motion } = useTheme()
  const scale = useSharedValue(1)
  const depth = useSharedValue(0)
  const target = scaleTo ?? motion.pressScale
  const pressSpring = { ...motion.springSnappy, stiffness: Math.max(280, motion.springSnappy.stiffness) }
  const resolvedStyle = typeof style === 'function' ? style({ pressed: false }) : style

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: depth.value }],
  }))

  return (
    <AnimatedPressable
      {...rest}
      ref={ref}
      disabled={disabled}
      onPressIn={(event: GestureResponderEvent) => {
        if (!disabled) {
          scale.value = withSpring(target, pressSpring)
          depth.value = withSpring(0.8, pressSpring)
        }
        onPressIn?.(event)
      }}
      onPressOut={(event: GestureResponderEvent) => {
        scale.value = withSpring(1, pressSpring)
        depth.value = withSpring(0, pressSpring)
        onPressOut?.(event)
      }}
      style={[resolvedStyle, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  )
}
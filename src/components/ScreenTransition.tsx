/* eslint-disable react-hooks/immutability -- Reanimated shared values are mutated through their .value setter */
import { useCallback, type ReactNode } from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { useFocusEffect } from 'expo-router'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'

export function ScreenTransition({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const { motion } = useTheme()
  const opacity = useSharedValue(0)
  const translateY = useSharedValue(10)
  const scale = useSharedValue(0.988)

  useFocusEffect(
    useCallback(() => {
      opacity.value = 0
      translateY.value = 10
      scale.value = 0.988
      opacity.value = withTiming(1, { duration: motion.duration.base })
      translateY.value = withSpring(0, motion.springSoft)
      scale.value = withSpring(1, motion.spring)
    }, [motion, opacity, scale, translateY]),
  )

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }))

  return (
    <Animated.View style={[styles.root, style, animatedStyle]}>{children}</Animated.View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
})

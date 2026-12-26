/* eslint-disable react-hooks/immutability -- Reanimated shared values are mutated through their .value setter */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { Check } from 'lucide-react-native'
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'
import { PressableScale } from './PressableScale'

export interface FluidPopoverAnchor {
  x: number
  y: number
  width: number
  height: number
}

export interface FluidPopoverOption {
  id: string
  title: string
  subtitle?: string
  icon?: ReactNode
  iconBg?: string
  selected?: boolean
}

export function FluidPopover({
  visible,
  anchor,
  options,
  onSelect,
  onClose,
}: {
  visible: boolean
  anchor: FluidPopoverAnchor | null
  options: FluidPopoverOption[]
  onSelect: (id: string) => void
  onClose: () => void
}) {
  const { colors, motion, mode } = useTheme()
  const { width: screenW, height: screenH } = useWindowDimensions()
  const [rendered, setRenderedState] = useState(visible)
  const renderedRef = useRef(visible)
  const closingRef = useRef(false)
  const pendingSelectRef = useRef<string | null>(null)
  const notifyCloseRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const callbacksRef = useRef({ onSelect, onClose })
  const progress = useSharedValue(0)
  const closing = useSharedValue(0)
  const fluid = motion.fluid

  useEffect(() => {
    callbacksRef.current = { onSelect, onClose }
  }, [onClose, onSelect])

  const setRendered = useCallback((next: boolean) => {
    renderedRef.current = next
    setRenderedState(next)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const beginClose = useCallback(
    (notify: boolean, selectedId: string | null = null) => {
      if (closingRef.current) return
      closingRef.current = true
      pendingSelectRef.current = selectedId
      notifyCloseRef.current = notify
      closing.value = 1
      progress.value = withTiming(0, {
        duration: motion.close,
        easing: Easing.in(Easing.cubic),
      })
      clearTimer()
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        closingRef.current = false
        setRendered(false)
        const picked = pendingSelectRef.current
        pendingSelectRef.current = null
        if (picked) callbacksRef.current.onSelect(picked)
        else if (notifyCloseRef.current) callbacksRef.current.onClose()
        notifyCloseRef.current = false
      }, motion.close + 15)
    },
    [clearTimer, closing, motion.close, progress, setRendered],
  )

  useEffect(() => {
    if (visible) {
      clearTimer()
      closingRef.current = false
      pendingSelectRef.current = null
      notifyCloseRef.current = false
      closing.value = 0
      let animTimer: ReturnType<typeof setTimeout> | null = null
      const timer = setTimeout(() => {
        setRendered(true)
        progress.value = 0
        animTimer = setTimeout(() => {
          if (fluid) {
            progress.value = withSpring(1, {
              damping: Math.max(motion.spring.damping, 19),
              stiffness: motion.spring.stiffness,
              mass: motion.spring.mass,
            })
          } else {
            progress.value = withTiming(1, { duration: motion.duration.fast })
          }
        }, 16)
      }, 0)
      return () => {
        clearTimeout(timer)
        if (animTimer) clearTimeout(animTimer)
      }
    }
    if (renderedRef.current && !closingRef.current) {
      beginClose(false)
    }
    return undefined
  }, [
    beginClose,
    clearTimer,
    closing,
    fluid,
    motion.duration.fast,
    motion.spring,
    progress,
    setRendered,
    visible,
  ])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const bubbleWidth = Math.min(236, screenW - 24)
  const rowHeight = 56
  const estimatedHeight = 16 + options.length * rowHeight + (options.length - 1) * 6
  const left = anchor
    ? Math.max(12, Math.min(anchor.x + anchor.width - bubbleWidth, screenW - bubbleWidth - 12))
    : 12
  const openUp = anchor ? anchor.y + anchor.height + 12 + estimatedHeight > screenH - 30 : false
  const top = anchor
    ? openUp
      ? Math.max(24, anchor.y - estimatedHeight - 10)
      : anchor.y + anchor.height + 8
    : 80
  const originX = anchor
    ? Math.max(18, Math.min(bubbleWidth - 18, anchor.x + anchor.width / 2 - left))
    : bubbleWidth / 2

  const bubbleStyle = useAnimatedStyle(() => {
    const p = progress.value
    if (!fluid) {
      return {
        opacity: interpolate(p, [0, 0.04, 1], [0, 1, 1], Extrapolation.CLAMP),
        transform: [{ translateY: 4 * (1 - p) }, { scale: 0.97 + 0.03 * p }],
      }
    }
    const opacity = interpolate(p, [0, 0.2, 1], [0, 1, 1], Extrapolation.CLAMP)
    if (closing.value > 0.5) {
      return {
        opacity,
        transform: [{ translateY: -4 * (1 - p) }, { scale: 0.94 + 0.06 * p }],
      }
    }
    return {
      opacity,
      transform: [{ translateY: openUp ? 6 * (1 - p) : -6 * (1 - p) }, { scale: 0.9 + 0.1 * p }],
    }
  })

  if (!rendered) return null

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={() => beginClose(true)}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => beginClose(true)}
          accessibilityLabel="关闭气泡选项"
        />
        <Animated.View
          style={[
            styles.bubble,
            {
              width: bubbleWidth,
              left,
              top,
              backgroundColor: colors.surface,
              borderColor: mode === 'dark' ? colors.glassBorder : colors.line,
              transformOrigin: [originX, openUp ? estimatedHeight : 0, 0],
            },
            bubbleStyle,
          ]}
        >
          <View style={styles.optionList}>
            {options.map((option, index) => {
              const selected = Boolean(option.selected)
              return (
                <Animated.View
                  key={option.id}
                  entering={FadeIn.delay(30 + index * motion.stagger).duration(180)}
                >
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    scaleTo={0.97}
                    onPress={() => beginClose(false, option.id)}
                    style={[
                      styles.option,
                      {
                        borderRadius: 15,
                        borderColor: selected ? colors.indigo : 'transparent',
                        backgroundColor: selected ? colors.indigoSoft : colors.surfaceAlt,
                      },
                    ]}
                  >
                    {option.icon ? (
                      <View
                        style={[
                          styles.optionIcon,
                          {
                            backgroundColor: option.iconBg ?? colors.indigoSoft,
                          },
                        ]}
                      >
                        {option.icon}
                      </View>
                    ) : null}
                    <View style={styles.optionText}>
                      <Text style={[styles.optionTitle, { color: colors.text }]} numberOfLines={1}>
                        {option.title}
                      </Text>
                      {option.subtitle ? (
                        <Text
                          style={[styles.optionSub, { color: colors.muted }]}
                          numberOfLines={2}
                        >
                          {option.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {selected ? (
                      <View style={[styles.check, { backgroundColor: colors.indigo }]}>
                        <Check size={11} color={colors.onAccent} strokeWidth={2.9} />
                      </View>
                    ) : (
                      <View style={[styles.radio, { borderColor: colors.subtle }]} />
                    )}
                  </PressableScale>
                </Animated.View>
              )
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  bubble: {
    position: 'absolute',
    borderRadius: 22,
    borderWidth: 1,
    padding: 8,
    boxShadow: '0px 10px 22px rgba(0,0,0,0.18)',
  },
  optionList: {
    gap: 6,
  },
  option: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderWidth: 1,
  },
  optionIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionText: {
    flex: 1,
    minWidth: 0,
  },
  optionTitle: {
    fontSize: 11.5,
    fontFamily: 'serif',
    fontWeight: '800',
  },
  optionSub: {
    marginTop: 2,
    fontSize: 8.6,
    fontFamily: 'sans-serif-medium',
    lineHeight: 12.5,
  },
  check: {
    width: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    marginRight: 1,
    flexShrink: 0,
  },
})

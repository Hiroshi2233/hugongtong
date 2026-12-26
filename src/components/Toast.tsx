import { useEffect, useState, useSyncExternalStore } from 'react'
import { Animated, Easing, Platform, StyleSheet, Text, ToastAndroid, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

interface ToastSpec {
  id: number
  message: string
}

let currentToast: ToastSpec | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return currentToast
}

/** 全局轻提示：显示在最上层，不拦截触摸，自动消失。 */
export function showToast(message: string, duration = 2400) {
  const text = String(message ?? '').trim()
  if (!text) return
  if (Platform.OS === 'android') {
    ToastAndroid.show(text, duration >= 3000 ? ToastAndroid.LONG : ToastAndroid.SHORT)
    return
  }
  if (hideTimer) clearTimeout(hideTimer)
  currentToast = { id: Date.now() + Math.random(), message: text }
  emit()
  hideTimer = setTimeout(() => {
    hideTimer = null
    currentToast = null
    emit()
  }, Math.max(800, duration))
}

export function ToastHost() {
  const toast = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const insets = useSafeAreaInsets()
  const [opacity] = useState(() => new Animated.Value(0))
  const [translateY] = useState(() => new Animated.Value(12))

  useEffect(() => {
    if (!toast) return
    opacity.setValue(0)
    translateY.setValue(12)
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start()
  }, [toast, opacity, translateY])

  if (!toast) return null

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.wrap, { paddingBottom: insets.bottom + 88 }]}>
        <Animated.View
          key={toast.id}
          style={[
            styles.toast,
            { opacity, transform: [{ translateY }] },
          ]}
        >
          <Text style={styles.text}>{toast.message}</Text>
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  toast: {
    maxWidth: '100%',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    boxShadow: '0px 6px 14px rgba(0,0,0,0.22)',
  },
  text: {
    color: '#ffffff',
    fontSize: 12,
    fontFamily: 'sans-serif',
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
})

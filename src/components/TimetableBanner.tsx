import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { X } from 'lucide-react-native'
import {
  Animated,
  AppState,
  Easing,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import {
  DEFAULT_BANNER_BG,
  dismissBanner,
  fetchTimetableBanner,
  getDismissedBannerId,
  type TimetableBanner,
} from '../services/banner'
import { useTheme } from '../state/ThemeProvider'
import { PAPER_FONT } from '../theme/paper'
import { normalizeHexColor, readableTextColor } from '../utils/richText'
import { GlassSurface } from './PaperUI'
import { PressableScale } from './PressableScale'

const MARQUEE_GAP = 46
const REFRESH_GAP_MS = 3000
// 横幅文字 12.5px 粗体，按 WCAG 大字标准 3:1 就算够用；低于这个才做微调
const MIN_TEXT_CONTRAST = 3

function estimateTextWidth(text: string): number {
  let width = 0
  for (const ch of Array.from(text)) {
    if (/[\u4e00-\u9fff\uff00-\uffef]/.test(ch)) width += 13.2
    else if (/[A-Z0-9]/.test(ch)) width += 8.6
    else if (/\s/.test(ch)) width += 4.2
    else width += 7.4
  }
  return Math.ceil(width) + 16
}

export function BannerStrip({
  banner,
  preview,
  active = true,
  onDismiss,
  style,
}: {
  banner: TimetableBanner
  preview?: boolean
  active?: boolean
  onDismiss?: () => void
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useTheme()
  const [containerW, setContainerW] = useState(0)
  const [translateX] = useState(() => new Animated.Value(0))

  // 横幅固定透明玻璃底：后台的「背景色」现在只用作最前面的竖线颜色
  const accent = normalizeHexColor(banner.bgColor) ?? DEFAULT_BANNER_BG
  // 字体颜色：后台设的颜色只要对比度 ≥3 就原样使用（以前 4.5 的门槛把 #e94624 这种橘红直接判死刑 → 变主题正文黑字）；
  // 实在看不清（比如浅色纸上写白字）才保持色相往深/浅推一点，仍不行才回退主题正文色。
  const preferred = normalizeHexColor(banner.textColor)
  const textColor = preferred
    ? readableTextColor(preferred, colors.background, colors.text, MIN_TEXT_CONTRAST)
    : colors.text

  const showDismiss = banner.dismissible && (!!preview || !!onDismiss)
  const viewportW = Math.max(0, containerW - 44 - (showDismiss ? 36 : 0))
  const contentW = estimateTextWidth(banner.text)
  const shouldScroll = containerW > 0 && viewportW > 0 && contentW > viewportW + 2

  useEffect(() => {
    translateX.stopAnimation()
    translateX.setValue(0)
    if (!shouldScroll || !active) return
    const distance = contentW + MARQUEE_GAP
    const duration = Math.max(5400, Math.min(30000, Math.round((distance / 34) * 1000)))
    const animation = Animated.loop(
      Animated.timing(translateX, {
        toValue: -distance,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    )
    animation.start()
    return () => animation.stop()
  }, [active, shouldScroll, contentW, viewportW, banner.id, banner.text, translateX])

  return (
    <GlassSurface
      style={[styles.strip, style]}
      contentStyle={styles.stripContent}
      intensity={22}
      onLayout={(event) => setContainerW(Math.floor(event.nativeEvent.layout.width))}
    >
      <View pointerEvents="none" style={[styles.accent, { backgroundColor: accent }]} />
      <View style={styles.viewport}>
        {shouldScroll ? (
          <Animated.View
            style={[
              styles.marqueeRow,
              {
                width: contentW * 2 + MARQUEE_GAP,
                transform: [{ translateX }],
              },
            ]}
          >
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              ellipsizeMode="clip"
              style={[styles.text, { width: contentW, color: textColor }]}
            >
              {banner.text}
            </Text>
            <View style={{ width: MARQUEE_GAP }} />
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              ellipsizeMode="clip"
              style={[styles.text, { width: contentW, color: textColor }]}
            >
              {banner.text}
            </Text>
          </Animated.View>
        ) : (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.text, { color: textColor }]}
          >
            {banner.text}
          </Text>
        )}
      </View>
      {showDismiss ? (
        <PressableScale
          scaleTo={0.88}
          onPress={onDismiss}
          disabled={!onDismiss}
          hitSlop={8}
          style={styles.closeBtn}
          accessibilityLabel="关闭横幅"
        >
          <X size={14} color={onDismiss ? textColor : colors.subtle} />
        </PressableScale>
      ) : null}
    </GlassSurface>
  )
}

export function TimetableBannerHost({ style }: { style?: StyleProp<ViewStyle> }) {
  const [banner, setBanner] = useState<TimetableBanner | null>(null)
  const [focused, setFocused] = useState(true)
  const dismissedRef = useRef<string | null>(null)
  const fetchedAtRef = useRef(0)
  const busyRef = useRef(false)

  const load = useCallback(async (force = false) => {
    if (busyRef.current) return
    if (!force && Date.now() - fetchedAtRef.current < REFRESH_GAP_MS) return
    busyRef.current = true
    fetchedAtRef.current = Date.now()
    try {
      const [remote, dismissed] = await Promise.all([
        fetchTimetableBanner(),
        getDismissedBannerId(),
      ])
      dismissedRef.current = dismissed
      setBanner(remote && remote.enabled && remote.id !== dismissed ? remote : null)
    } catch {
      /* 横幅加载失败时保持当前展示，不阻塞页面 */
    } finally {
      busyRef.current = false
    }
  }, [])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load()
    })
    return () => subscription.remove()
  }, [load])

  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      void load(true).catch(() => undefined)
      return () => setFocused(false)
    }, [load]),
  )

  const handleDismiss = useCallback(() => {
    if (!banner) return
    const id = banner.id
    setBanner(null)
    dismissedRef.current = id
    void dismissBanner(id)
  }, [banner])

  if (!banner) return null
  return (
    <View style={[styles.hostWrap, style]}>
      <BannerStrip
        banner={banner}
        active={focused}
        onDismiss={banner.dismissible ? handleDismiss : undefined}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  hostWrap: {
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 2,
  },
  strip: {
    height: 38,
    borderRadius: 19,
  },
  stripContent: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 7,
    gap: 8,
  },
  accent: {
    width: 3,
    height: 15,
    borderRadius: 2,
    opacity: 0.95,
    flexShrink: 0,
  },
  viewport: {
    flex: 1,
    height: 22,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  marqueeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    fontFamily: PAPER_FONT.label,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  closeBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
})

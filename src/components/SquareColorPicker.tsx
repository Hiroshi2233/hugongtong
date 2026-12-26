/* eslint-disable react-hooks/refs -- PanResponder callbacks intentionally read and update refs */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PanResponder, StyleSheet, Text, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { ChevronDown, ChevronUp } from 'lucide-react-native'
import { useTheme } from '../state/ThemeProvider'
import { PressableScale } from './PressableScale'
import { PAPER_BODY_FONT, PAPER_LABEL_FONT, PAPER_RADIUS } from '../theme/paper'

function normalizeHex(value: string): string {
  const raw = (value || '').trim().replace('#', '')
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase()}`
  }
  return '#000000'
}

function hexToHsv(hex: string): [number, number, number] {
  const full = normalizeHex(hex).slice(1)
  const num = Number.parseInt(full, 16)
  const r = ((num >> 16) & 255) / 255
  const g = ((num >> 8) & 255) / 255
  const b = (num & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let h = 0
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : delta / max
  return [h, s, max]
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round((n + m) * 255)))
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

const HUE_COLORS = [
  '#ff0000',
  '#ffff00',
  '#00ff00',
  '#00ffff',
  '#0000ff',
  '#ff00ff',
  '#ff0000',
] as const

export function SquareColorPicker({
  label,
  value,
  onChange,
  colors,
  defaultOpen = false,
}: {
  label: string
  value: string
  onChange: (hex: string) => void
  colors: { text: string; muted: string; surfaceAlt: string; line: string; surface?: string }
  defaultOpen?: boolean
}) {
  const { colors: theme } = useTheme()
  const palette = colors ?? theme
  const [open, setOpen] = useState(defaultOpen)
  const [square, setSquare] = useState(0)
  const [hueTrack, setHueTrack] = useState(0)
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value))
  const emittedRef = useRef<string | null>(null)
  const hsvRef = useRef(hsv)
  const squareRef = useRef(0)
  const hueTrackRef = useRef(0)
  const onChangeRef = useRef(onChange)
  hsvRef.current = hsv
  squareRef.current = square
  hueTrackRef.current = hueTrack
  onChangeRef.current = onChange

  useEffect(() => {
    const norm = normalizeHex(value)
    if (emittedRef.current === norm) return
    const next = hexToHsv(norm)
    setHsv((prev) => [
      next[1] === 0 || next[2] === 0 ? prev[0] : next[0],
      next[1],
      next[2],
    ])
  }, [value])

  const emit = useCallback((h: number, s: number, v: number) => {
    const hex = hsvToHex(h, s, v)
    emittedRef.current = hex
    setHsv([h, s, v])
    onChangeRef.current(hex)
  }, [])

  const squarePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const size = squareRef.current
          if (!size) return
          const [h] = hsvRef.current
          const s = clamp(event.nativeEvent.locationX / size, 0, 1)
          const v = clamp(1 - event.nativeEvent.locationY / size, 0, 1)
          emit(h, s, v)
        },
        onPanResponderMove: (event) => {
          const size = squareRef.current
          if (!size) return
          const [h] = hsvRef.current
          const s = clamp(event.nativeEvent.locationX / size, 0, 1)
          const v = clamp(1 - event.nativeEvent.locationY / size, 0, 1)
          emit(h, s, v)
        },
      }),
    [emit],
  )

  const huePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const width = hueTrackRef.current
          if (!width) return
          const h = clamp(event.nativeEvent.locationX / width, 0, 1) * 360
          const [, s, v] = hsvRef.current
          emit(h, s === 0 ? 1 : s, v === 0 ? 1 : v)
        },
        onPanResponderMove: (event) => {
          const width = hueTrackRef.current
          if (!width) return
          const h = clamp(event.nativeEvent.locationX / width, 0, 1) * 360
          const [, s, v] = hsvRef.current
          emit(h, s === 0 ? 1 : s, v === 0 ? 1 : v)
        },
      }),
    [emit],
  )

  const hex = normalizeHex(value)
  const [h, s, v] = hsv
  const thumbSize = 18

  return (
    <View style={[styles.wrap, { backgroundColor: palette.surfaceAlt, borderColor: palette.line }]}>
      <PressableScale
        scaleTo={0.98}
        onPress={() => setOpen((o) => !o)}
        style={styles.head}
      >
        <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
        <View style={[styles.swatch, { backgroundColor: hex, borderColor: palette.line }]} />
        <Text style={[styles.hex, { color: palette.text }]}>{hex}</Text>
        {open ? (
          <ChevronUp size={14} color={palette.muted} />
        ) : (
          <ChevronDown size={14} color={palette.muted} />
        )}
      </PressableScale>

      {open ? (
        <View style={styles.body}>
          <View
            style={[styles.square, { borderColor: palette.line }]}
            onLayout={(event) => setSquare(Math.floor(event.nativeEvent.layout.width))}
            {...squarePan.panHandlers}
          >
            <View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { backgroundColor: `hsl(${Math.round(h)}, 100%, 50%)` }]}
            />
            <LinearGradient
              pointerEvents="none"
              colors={['#ffffff', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(0,0,0,0)', '#000000']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            {square > 0 ? (
              <View
                pointerEvents="none"
                style={[
                  styles.thumb,
                  {
                    width: thumbSize,
                    height: thumbSize,
                    borderRadius: thumbSize / 2,
                    left: clamp(s * square - thumbSize / 2, -2, square - thumbSize + 2),
                    top: clamp((1 - v) * square - thumbSize / 2, -2, square - thumbSize + 2),
                  },
                ]}
              />
            ) : null}
          </View>

          <View
            style={[styles.hueTrack, { borderColor: palette.line }]}
            onLayout={(event) => setHueTrack(Math.floor(event.nativeEvent.layout.width))}
            {...huePan.panHandlers}
          >
            <LinearGradient
              pointerEvents="none"
              colors={HUE_COLORS}
              locations={[0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            {hueTrack > 0 ? (
              <View
                pointerEvents="none"
                style={[
                  styles.hueThumb,
                  { left: clamp((h / 360) * hueTrack - 7, -2, hueTrack - 12) },
                ]}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    borderRadius: PAPER_RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
  },
  head: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    flex: 1,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  swatch: {
    width: 26,
    height: 20,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  hex: {
    fontFamily: PAPER_BODY_FONT,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  body: {
    paddingBottom: 12,
    gap: 10,
  },
  square: {
    width: '64%',
    alignSelf: 'center',
    aspectRatio: 1,
    borderRadius: PAPER_RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    borderWidth: 2.5,
    borderColor: '#ffffff',
    backgroundColor: 'transparent',
    boxShadow: '0px 1px 4px rgba(0,0,0,0.45)',
  },
  hueTrack: {
    height: 18,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'visible',
  },
  hueThumb: {
    position: 'absolute',
    top: -2,
    width: 14,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#ffffff',
    backgroundColor: 'transparent',
    boxShadow: '0px 1px 4px rgba(0,0,0,0.45)',
  },
})

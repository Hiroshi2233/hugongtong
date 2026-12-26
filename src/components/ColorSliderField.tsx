/* eslint-disable react-hooks/refs -- PanResponder callbacks intentionally read and update refs */
import { useMemo, useRef, useState } from 'react'
import { PanResponder, StyleSheet, Text, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { useTheme } from '../state/ThemeProvider'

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

function hexToRgb(hex: string): [number, number, number] {
  const full = normalizeHex(hex).slice(1)
  const num = Number.parseInt(full, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function ColorSliderField({
  label,
  value,
  onChange,
  colors,
}: {
  label: string
  value: string
  onChange: (hex: string) => void
  colors: { text: string; muted: string; surfaceAlt: string; line: string }
}) {
  const { colors: theme } = useTheme()
  const palette = colors ?? theme
  const rgb = useMemo(() => hexToRgb(value), [value])
  const [width, setWidth] = useState(0)
  const rgbRef = useRef<[number, number, number]>(rgb)
  const widthRef = useRef(0)
  const onChangeRef = useRef(onChange)
  rgbRef.current = rgb
  widthRef.current = width
  onChangeRef.current = onChange

  const responders = useMemo(
    () =>
      [0, 1, 2].map((channel) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: (event) => {
            const w = widthRef.current
            if (!w) return
            const next = [...rgbRef.current] as [number, number, number]
            next[channel] = Math.round(Math.max(0, Math.min(1, event.nativeEvent.locationX / w)) * 255)
            rgbRef.current = next
            onChangeRef.current(rgbToHex(next[0], next[1], next[2]))
          },
          onPanResponderMove: (event) => {
            const w = widthRef.current
            if (!w) return
            const next = [...rgbRef.current] as [number, number, number]
            next[channel] = Math.round(Math.max(0, Math.min(1, event.nativeEvent.locationX / w)) * 255)
            rgbRef.current = next
            onChangeRef.current(rgbToHex(next[0], next[1], next[2]))
          },
        }),
      ),
    [],
  )

  const channels = ['R', 'G', 'B'] as const
  const safeHex = rgbToHex(rgb[0], rgb[1], rgb[2])

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
        <View style={[styles.preview, { backgroundColor: safeHex, borderColor: palette.line }]} />
        <Text style={[styles.hex, { color: palette.text }]}>{safeHex}</Text>
      </View>
      {channels.map((channel, index) => {
        const trackFrom = [...rgb] as [number, number, number]
        const trackTo = [...rgb] as [number, number, number]
        trackFrom[index] = 0
        trackTo[index] = 255
        return (
          <View key={channel} style={styles.row}>
            <Text style={[styles.ch, { color: palette.muted }]}>{channel}</Text>
            <View
              style={[styles.track, { backgroundColor: palette.surfaceAlt }]}
              onLayout={(event) => {
                if (index === 0) setWidth(Math.floor(event.nativeEvent.layout.width))
              }}
              {...responders[index].panHandlers}
            >
              <LinearGradient
                pointerEvents="none"
                colors={[rgbToHex(trackFrom[0], trackFrom[1], trackFrom[2]), rgbToHex(trackTo[0], trackTo[1], trackTo[2])]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.thumb,
                  { left: `${(rgb[index] / 255) * 100}%`, borderColor: palette.line },
                ]}
              />
            </View>
            <Text style={[styles.val, { color: palette.text }]}>{rgb[index]}</Text>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 4,
  },
  label: { flex: 1, fontSize: 10, fontWeight: '700' },
  preview: {
    width: 34,
    height: 22,
    borderRadius: 7,
    borderWidth: 1,
  },
  hex: { fontSize: 10, fontWeight: '800', width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 4,
  },
  ch: { width: 12, fontSize: 9, fontWeight: '800' },
  track: {
    flex: 1,
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  thumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    borderWidth: 2,
    backgroundColor: '#ffffff',
    boxShadow: '0px 1px 3px rgba(0,0,0,0.22)',
  },
  val: { width: 24, textAlign: 'right', fontSize: 9, fontWeight: '700', fontVariant: ['tabular-nums'] },
})

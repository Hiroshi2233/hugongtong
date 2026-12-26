import { useMemo, type ReactNode } from 'react'
import { Minus, Plus, type LucideIcon } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_LABEL_FONT } from '../theme/paper'
import { PressableScale } from './PressableScale'

export function SettingRow({
  icon: Icon,
  tint,
  label,
  sub,
  children,
}: {
  icon: LucideIcon
  tint: string
  label: string
  sub?: string
  children?: ReactNode
}) {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: `${tint}18`, borderColor: `${tint}24` }]}>
        <Icon size={16} color={tint} />
      </View>
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      <View style={styles.value}>{children}</View>
    </View>
  )
}

export function Stepper({
  value,
  min,
  max,
  step = 1,
  unit,
  label,
  onChange,
}: {
  value: number
  min: number
  max: number
  step?: number
  unit: string
  label: string
  onChange: (value: number) => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label}>
      <PressableScale
        scaleTo={0.86}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - step))}
        style={[styles.stepButton, value <= min && styles.stepDisabled]}
        hitSlop={6}
      >
        <Minus size={13} color={colors.muted} />
      </PressableScale>
      <View style={styles.stepValue}>
        <Text style={styles.stepNumber}>{value}</Text>
        <Text style={styles.stepUnit}>{unit}</Text>
      </View>
      <PressableScale
        scaleTo={0.86}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + step))}
        style={[styles.stepButton, value >= max && styles.stepDisabled]}
        hitSlop={6}
      >
        <Plus size={13} color={colors.muted} />
      </PressableScale>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 13,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    icon: {
      width: 34,
      height: 34,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: { flex: 1, minWidth: 0 },
    label: {
      color: colors.text,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13.5,
      fontWeight: '600',
    },
    sub: {
      marginTop: 2,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 10.5,
      lineHeight: 15,
    },
    value: { flexShrink: 0 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    stepButton: {
      width: 28,
      height: 28,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    stepDisabled: { opacity: 0.32 },
    stepValue: {
      minWidth: 40,
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'center',
      gap: 1,
    },
    stepNumber: {
      color: colors.text,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    stepUnit: {
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 9.5,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}
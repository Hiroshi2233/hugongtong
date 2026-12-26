import { useEffect, useMemo, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  Coffee,
  Moon,
  Sun,
  Sunrise,
  Timer,
  type LucideIcon,
} from 'lucide-react-native'
import {
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { SettingRow, Stepper } from '../components/SettingRow'
import { WEEKDAYS } from '../utils/date'
import { courseGroupSizes } from '../utils/schedule'
import type { ThemeColors } from '../theme'
import type { ScheduleSettings } from '../types'

type BlockKey = 'morning' | 'afternoon' | 'evening'

const BLOCKS: {
  key: BlockKey
  label: string
  icon: LucideIcon
  tint: string
  startKey: 'morningStart' | 'afternoonStart' | 'eveningStart'
  countKey: 'morningPeriods' | 'afternoonPeriods' | 'eveningPeriods'
}[] = [
  {
    key: 'morning',
    label: '上午',
    icon: Sunrise,
    tint: '#F97316',
    startKey: 'morningStart',
    countKey: 'morningPeriods',
  },
  {
    key: 'afternoon',
    label: '下午',
    icon: Sun,
    tint: '#EAB308',
    startKey: 'afternoonStart',
    countKey: 'afternoonPeriods',
  },
  {
    key: 'evening',
    label: '晚上',
    icon: Moon,
    tint: '#6366F1',
    startKey: 'eveningStart',
    countKey: 'eveningPeriods',
  },
]

function TimeField({
  value,
  label,
  onCommit,
}: {
  value: string
  label: string
  onCommit: (value: string) => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const [text, setText] = useState(value)

  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onBlur={() => {
        if (/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) onCommit(text)
        else setText(value)
      }}
      maxLength={5}
      placeholder="08:00"
      placeholderTextColor={colors.subtle}
      keyboardType="numbers-and-punctuation"
      style={styles.timeInput}
      accessibilityLabel={label}
    />
  )
}

export default function ScheduleScreen() {
  const { schedule, setSchedule } = useApp()
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState<BlockKey | null>(null)

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true)
    }
  }, [])

  const toggle = (key: BlockKey) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
    setOpen((current) => (current === key ? null : key))
  }

  const patch = (value: Partial<ScheduleSettings>) => setSchedule(value)

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <PressableScale onPress={() => router.back()} style={styles.back} hitSlop={8}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View>
          <Text style={styles.title}>作息时间</Text>
          <Text style={styles.subtitle}>按上午 / 下午 / 晚上分段设置</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.groupTitle}>基础</Text>
        <View style={styles.card}>
          <SettingRow
            icon={Timer}
            tint="#0EA5E9"
            label="每小节课时长"
            sub="一门课内的单节小课"
          >
            <Stepper
              value={schedule.lessonMinutes}
              min={20}
              max={60}
              step={5}
              unit="分"
              label="每小节课时长"
              onChange={(value) => patch({ lessonMinutes: value })}
            />
          </SettingRow>
          <SettingRow
            icon={Coffee}
            tint="#F59E0B"
            label="课间时间"
            sub="同一门课两小节之间的休息"
          >
            <Stepper
              value={schedule.breakMinutes}
              min={0}
              max={30}
              step={5}
              unit="分"
              label="课间时间"
              onChange={(value) => patch({ breakMinutes: value })}
            />
          </SettingRow>
          <SettingRow
            icon={BookOpen}
            tint="#8B5CF6"
            label="两门课之间的间隔"
            sub="上一门课结束到下一门课开始"
          >
            <Stepper
              value={schedule.courseGapMinutes}
              min={0}
              max={60}
              step={5}
              unit="分"
              label="两门课之间的间隔"
              onChange={(value) => patch({ courseGapMinutes: value })}
            />
          </SettingRow>
          <SettingRow
            icon={CalendarDays}
            tint="#6366F1"
            label="每周起始日"
            sub="影响课表列顺序和教学周"
          >
            <View />
          </SettingRow>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.weekRow}
          >
            {WEEKDAYS.map((label, index) => {
              const value = index + 1
              const active = schedule.weekStart === value
              return (
                <PressableScale
                  key={label}
                  onPress={() => patch({ weekStart: value })}
                  style={[styles.weekChip, active && styles.weekChipActive]}
                >
                  <Text style={[styles.weekText, active && styles.weekTextActive]}>
                    {label}
                  </Text>
                </PressableScale>
              )
            })}
          </ScrollView>
        </View>

        <Text style={styles.groupTitle}>分段作息</Text>
        <View style={styles.cardCompact}>
          {BLOCKS.map((block) => {
            const Icon = block.icon
            const expanded = open === block.key
            const start = schedule[block.startKey]
            const count = schedule[block.countKey]
            const groups = courseGroupSizes(count)
            return (
              <View key={block.key} style={styles.acc}>
                <PressableScale style={styles.accHead} onPress={() => toggle(block.key)}>
                  <View style={[styles.accIcon, { backgroundColor: `${block.tint}18` }]}>
                    <Icon size={16} color={block.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.accTitle}>{block.label}</Text>
                    <Text style={styles.accSub}>
                      {start} 开始 · {count} 小节课 · {groups.length} 门课
                    </Text>
                  </View>
                  <ChevronDown
                    size={15}
                    color={colors.subtle}
                    style={{
                      transform: [{ rotate: expanded ? '180deg' : '0deg' }],
                    }}
                  />
                </PressableScale>

                {expanded && (
                  <View style={styles.accBody}>
                    <View style={styles.accRow}>
                      <Text style={styles.accLabel}>开始时间</Text>
                      <TimeField
                        value={start}
                        label={`${block.label}开始时间`}
                        onCommit={(value) => patch({ [block.startKey]: value })}
                      />
                    </View>
                    <View style={styles.accRow}>
                      <Text style={styles.accLabel}>小节课节数</Text>
                      <Stepper
                        value={count}
                        min={block.key === 'morning' ? 1 : 0}
                        max={6}
                        unit="小节"
                        label={`${block.label}小节课节数`}
                        onChange={(value) => patch({ [block.countKey]: value })}
                      />
                    </View>
                    <Text style={styles.groupHint}>
                      {groups.length
                        ? `分为 ${groups.length} 门课：${groups.join(' + ')} 小节`
                        : '当前时段没有安排小节课'}
                    </Text>
                  </View>
                )}
              </View>
            )
          })}
        </View>

        <Text style={styles.note}>
          两小节课合为一门课；同一门课内按课间时间休息，不同课程之间按间隔顺延。节数为奇数时最后一门课按三小节计，晚上三小节即为一门课。
        </Text>
      </ScrollView>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  back: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    boxShadow: '0px 5px 10px rgba(46,36,22,0.06)',
  },
  title: {
    color: colors.text,
    fontSize: 21,
    fontFamily: 'serif',
    fontWeight: '800',
  },
  subtitle: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 10,
    fontFamily: 'serif',
  },
  groupTitle: {
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 22,
    color: colors.muted,
    fontSize: 10.5,
    fontFamily: 'serif',
    fontWeight: '700',
  },
  card: {
    marginHorizontal: 16,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  cardCompact: {
    marginHorizontal: 16,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  weekRow: {
    gap: 6,
    paddingBottom: 10,
  },
  weekChip: {
    minWidth: 42,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  weekChipActive: {
    backgroundColor: colors.indigoSoft,
  },
  weekText: {
    color: colors.muted,
    fontSize: 10,
    fontFamily: 'sans-serif',
  },
  weekTextActive: {
    color: colors.indigo,
    fontWeight: '700',
  },
  acc: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  accHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  accIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accTitle: {
    color: colors.text,
    fontSize: 13,
    fontFamily: 'serif',
    fontWeight: '600',
  },
  accSub: {
    marginTop: 2,
    color: colors.subtle,
    fontSize: 9.5,
    fontFamily: 'sans-serif-medium',
  },
  accBody: {
    paddingBottom: 10,
  },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  accLabel: {
    color: colors.muted,
    fontSize: 11.5,
    fontFamily: 'sans-serif-medium',
  },
  groupHint: {
    marginTop: 2,
    color: colors.subtle,
    fontSize: 9,
    fontFamily: 'sans-serif-medium',
    lineHeight: 14,
  },
  timeInput: {
    width: 82,
    height: 34,
    borderRadius: 9,
    paddingHorizontal: 10,
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    fontSize: 11.5,
    fontFamily: 'sans-serif-medium',
    textAlign: 'center',
  },
  note: {
    marginTop: 16,
    marginHorizontal: 26,
    textAlign: 'center',
    color: colors.subtle,
    fontSize: 9.5,
    fontFamily: 'sans-serif-medium',
    lineHeight: 16,
  },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

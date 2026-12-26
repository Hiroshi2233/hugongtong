import { useEffect, useMemo, useRef } from 'react'
import { PressableScale } from './PressableScale'
import {
  BookOpen,
  Clock3,
  Droplets,
  MapPin,
  Thermometer,
  Umbrella,
  UserRound,
  Wind,
  X,
} from 'lucide-react-native'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { SelectedSession } from '../types'
import type { ThemeColors } from '../theme'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { sessionTime, weeksLabel } from '../utils/course'
import { WEEKDAYS, isoDate, weekdayCN } from '../utils/date'
import { buildPeriodTimes, periodHour } from '../utils/schedule'
import { precipLabel, WEATHER_TEXT } from '../services/weather'
import { WeatherIcon } from './WeatherIcon'

export function CourseSheet({
  data,
  onClose,
}: {
  data: SelectedSession | null
  onClose: () => void
}) {
  const { schedule, weather } = useApp()
  const { colors, courseColors, motion } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const opacity = useSharedValue(0)
  const translateY = useSharedValue(height)
  const closing = useRef(false)

  useEffect(() => {
    if (!data) return
    closing.current = false
    translateY.value = height
    opacity.value = 0
    const timer = setTimeout(() => {
      opacity.value = withTiming(1, {
        duration: motion.duration.base,
        easing: Easing.out(Easing.quad),
      })
      translateY.value = withSpring(0, motion.spring)
    }, 16)
    return () => clearTimeout(timer)
  }, [data, height, motion.duration.base, motion.spring, opacity, translateY])

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }))
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }))

  /* eslint-disable react-hooks/immutability -- Reanimated shared values are mutated through their .value setter */
  const requestClose = () => {
    if (closing.current) return
    closing.current = true
    translateY.value = withTiming(
      height,
      { duration: motion.close, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(onClose)()
      },
    )
    opacity.value = withTiming(0, {
      duration: motion.close,
      easing: Easing.in(Easing.quad),
    })
  }
  /* eslint-enable react-hooks/immutability */

  if (!data) return null

  const { course, session, date } = data
  const color = courseColors[course.colorIndex % courseColors.length]
  const times = buildPeriodTimes(schedule)
  const period = times[Math.min(session.start, times.length) - 1]
  // 只有今天的课才展示天气；没有数据时整块不渲染，也不出现占位符。
  const isToday = isoDate(date) === isoDate(new Date())
  const day = isToday ? weather.getDay(date) : null
  const hour = isToday && period ? weather.getHour(date, periodHour(period)) : null
  const weatherKind = hour?.kind ?? day?.kind ?? null
  const weatherTemp = hour ? `${hour.temp}°` : day ? `${day.high}° / ${day.low}°` : ''
  const weatherDesc = day
    ? `${WEATHER_TEXT[day.kind]} · ${day.low}° ~ ${day.high}°`
    : hour
      ? WEATHER_TEXT[hour.kind]
      : ''
  const weatherWind = hour?.wind ?? day?.wind ?? ''
  const hasWeather = Boolean(weatherKind && weatherTemp)

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={requestClose}
    >
      <View style={[styles.root, { width, height }]}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={styles.fill} onPress={requestClose} />
        </Animated.View>
        <Animated.View
          renderToHardwareTextureAndroid
          style={[styles.sheetWrap, sheetStyle]}
        >
          <Pressable
            style={[
              styles.sheet,
              {
                maxHeight: height * 0.82,
                paddingBottom: 18 + insets.bottom,
              },
            ]}
            onPress={() => undefined}
          >
          <View style={styles.grip} />
          <View style={styles.head}>
            <View style={[styles.accent, { backgroundColor: colors.indigo }]} />
            <View style={[styles.icon, { backgroundColor: color.bg }]}>
              <BookOpen size={20} color={color.text} />
            </View>
            <View style={styles.titleWrap}>
              <Text style={styles.title}>{course.name}</Text>
              <Text style={styles.sub}>
                {course.teacher} · {course.location}
              </Text>
            </View>
            <PressableScale onPress={requestClose} hitSlop={10} style={styles.close}>
              <X size={18} color={colors.muted} />
            </PressableScale>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {hasWeather ? (
              <>
                <Text style={styles.sectionLabel}>这节课的天气</Text>
                <View style={styles.weatherCard}>
                  <View style={styles.weatherMain}>
                    {weatherKind ? <WeatherIcon kind={weatherKind} size={30} /> : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.temp}>{weatherTemp}</Text>
                      {weatherDesc ? <Text style={styles.weatherText}>{weatherDesc}</Text> : null}
                    </View>
                  </View>
                  <View style={styles.metaGrid}>
                    {hour ? (
                      <View style={styles.metaItem}>
                        <Umbrella size={12} color={colors.muted} />
                        <Text style={styles.metaText}>
                          {precipLabel(hour.kind)} {hour.pop}%
                        </Text>
                      </View>
                    ) : null}
                    {day && day.humidity > 0 ? (
                      <View style={styles.metaItem}>
                        <Droplets size={12} color={colors.muted} />
                        <Text style={styles.metaText}>湿度 {day.humidity}%</Text>
                      </View>
                    ) : null}
                    {weatherWind ? (
                      <View style={styles.metaItem}>
                        <Wind size={12} color={colors.muted} />
                        <Text style={styles.metaText}>风力 {weatherWind}</Text>
                      </View>
                    ) : null}
                    {hour ? (
                      <View style={styles.metaItem}>
                        <Thermometer size={12} color={colors.muted} />
                        <Text style={styles.metaText}>
                          体感 {hour.feels ?? hour.temp}°
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </>
            ) : null}

            <View style={styles.infoList}>
              <View style={styles.infoRow}>
                <Clock3 size={16} color={colors.indigo} />
                <View style={styles.infoText}>
                  <Text style={styles.infoLabel}>上课时间</Text>
                  <Text style={styles.infoValue}>
                    {weeksLabel(session.weeks)} · {WEEKDAYS[session.day - 1]} 第
                    {session.start}-{session.end}小节（
                    {period ? sessionTime(session, times) : '--'}）
                  </Text>
                </View>
              </View>
              <View style={styles.infoRow}>
                <MapPin size={16} color={colors.indigo} />
                <View style={styles.infoText}>
                  <Text style={styles.infoLabel}>上课地点</Text>
                  <Text style={styles.infoValue}>{course.location}</Text>
                </View>
              </View>
              <View style={styles.infoRow}>
                <UserRound size={16} color={colors.indigo} />
                <View style={styles.infoText}>
                  <Text style={styles.infoLabel}>任课教师</Text>
                  <Text style={styles.infoValue}>{course.teacher}</Text>
                </View>
              </View>
              <View style={styles.infoRow}>
                <Clock3 size={16} color={colors.indigo} />
                <View style={styles.infoText}>
                  <Text style={styles.infoLabel}>日期</Text>
                  <Text style={styles.infoValue}>
                    {date.getMonth() + 1}月{date.getDate()}日 {weekdayCN(date)}
                  </Text>
                </View>
              </View>
            </View>

            <PressableScale style={styles.button} onPress={requestClose}>
              <Text style={styles.buttonText}>知道了</Text>
            </PressableScale>
          </ScrollView>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.overlay,
  },
  sheetWrap: {
    width: '100%',
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  sheet: {
    width: '100%',
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    boxShadow: '0px 12px 26px rgba(46,36,22,0.2)',
  },
  scroll: {
    flexShrink: 1,
  },
  grip: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: 12,
  },
  accent: {
    width: 4,
    height: 34,
    borderRadius: 2,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontFamily: 'serif',
    fontWeight: '800',
  },
  sub: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 10,
    fontFamily: 'sans-serif-medium',
  },
  close: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  sectionLabel: {
    marginBottom: 8,
    color: colors.muted,
    fontSize: 10.5,
    fontFamily: 'sans-serif-medium',
    fontWeight: '700',
  },
  weatherCard: {
    padding: 15,
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
  },
  weatherMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  temp: {
    color: colors.text,
    fontSize: 22,
    fontFamily: 'sans-serif-medium',
    fontWeight: '800',
  },
  weatherText: {
    marginTop: 2,
    color: colors.muted,
    fontSize: 10,
    fontFamily: 'sans-serif',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    color: colors.muted,
    fontSize: 9.5,
    fontFamily: 'sans-serif-medium',
  },
  infoList: {
    marginTop: 18,
    gap: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoText: {
    flex: 1,
  },
  infoLabel: {
    color: colors.subtle,
    fontSize: 9.5,
    fontFamily: 'sans-serif-medium',
  },
  infoValue: {
    marginTop: 3,
    color: colors.text,
    fontSize: 11.5,
    fontFamily: 'sans-serif-medium',
    lineHeight: 17,
  },
  button: {
    marginTop: 20,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.indigo,
    boxShadow: '0px 6px 12px rgba(34,52,44,0.2)',
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontFamily: 'sans-serif',
    fontWeight: '800',
  },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

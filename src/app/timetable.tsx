import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  MoreHorizontal,
} from 'lucide-react-native'
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import { WeatherIcon } from '../components/WeatherIcon'
import { PressableScale } from '../components/PressableScale'
import { CourseSheet } from '../components/CourseSheet'
import { precipLabel } from '../services/weather'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_LABEL_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import {
  isoDate,
  monthDayRange,
  weekDates,
  weekNumberFor,
  weekdayCN,
  weekdayIndex,
} from '../utils/date'
import { isActive } from '../utils/course'
import { buildPeriodTimes, findLiveAndNext, periodHour } from '../utils/schedule'
import type { SelectedSession } from '../types'

const TIME_WIDTH = 30
const ROW_HEIGHT = 58
const HEADER_HEIGHT = 54
const ROOM_FONT_SIZE = 9.5
const ROOM_LINE_HEIGHT = 13
const WEATHER_ROW_HEIGHT = 14
const WEATHER_POP_ROW_HEIGHT = 12


const WEEK_ROLL_DISTANCE = 26
const WEEK_ROLL_MS = 250
const RANGE_FADE_MS = 150

/** 翻周时周号上下滚动：新数字从翻周方向滚入，旧数字向反方向淡出。 */
function WeekRollNumber({ week, style }: { week: number; style: TextStyle }) {
  const [shown, setShown] = useState(week)
  const [leaving, setLeaving] = useState<number | null>(null)
  const progress = useSharedValue(1)
  const shift = useSharedValue(1)
  const lastRef = useRef(week)

  useEffect(() => {
    const previous = lastRef.current
    if (previous === week) return
    lastRef.current = week
    shift.value = week > previous ? 1 : -1
    setLeaving(previous)
    setShown(week)
    progress.value = 0
    progress.value = withTiming(1, {
      duration: WEEK_ROLL_MS,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    })
  }, [week, progress, shift])

  const entering = useAnimatedStyle(() => ({
    transform: [
      { translateY: (1 - progress.value) * shift.value * WEEK_ROLL_DISTANCE },
    ],
    opacity: interpolate(progress.value, [0, 0.4], [0, 1], Extrapolation.CLAMP),
  }))
  const leavingStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -progress.value * shift.value * WEEK_ROLL_DISTANCE },
    ],
    opacity: interpolate(progress.value, [0.35, 1], [1, 0], Extrapolation.CLAMP),
  }))

  return (
    <View style={rollStyles.clip}>
      <Text allowFontScaling={false} style={[style, rollStyles.ghost]}>
        {shown}
      </Text>
      {leaving !== null ? (
        <Animated.Text
          allowFontScaling={false}
          style={[style, rollStyles.overlay, leavingStyle]}
        >
          {leaving}
        </Animated.Text>
      ) : null}
      <Animated.Text
        allowFontScaling={false}
        style={[style, rollStyles.overlay, entering]}
      >
        {shown}
      </Animated.Text>
    </View>
  )
}

/** 翻周时日期区间交叉淡化：旧的淡出、新的淡入。 */
function RangeCrossFade({ text, style }: { text: string; style: TextStyle }) {
  const [shown, setShown] = useState(text)
  const [leaving, setLeaving] = useState<string | null>(null)
  const progress = useSharedValue(1)
  const lastRef = useRef(text)

  useEffect(() => {
    if (lastRef.current === text) return
    lastRef.current = text
    setLeaving(shown)
    setShown(text)
    progress.value = 0
    progress.value = withTiming(1, {
      duration: RANGE_FADE_MS,
      easing: Easing.inOut(Easing.quad),
    })
  }, [text, shown, progress])

  const enterStyle = useAnimatedStyle(() => ({ opacity: progress.value }))
  const leaveStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }))

  return (
    <View>
      <Animated.Text allowFontScaling={false} style={[style, enterStyle]}>
        {shown}
      </Animated.Text>
      {leaving !== null ? (
        <Animated.Text
          allowFontScaling={false}
          style={[style, rollStyles.overlay, leaveStyle]}
        >
          {leaving}
        </Animated.Text>
      ) : null}
    </View>
  )
}

const rollStyles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  ghost: { opacity: 0 },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    textAlign: 'center',
  },
})

function layoutCourseText(
  name: string,
  room: string,
  width: number,
  height: number,
  reserve: number,
): { fontSize: number; lineHeight: number; spare: number } {
  const roomLines = room
    ? Math.ceil(room.length / Math.max(1, Math.floor(width / ROOM_FONT_SIZE)))
    : 0
  const roomHeight = room ? 3 + roomLines * ROOM_LINE_HEIGHT : 0
  const available = height - 11 - roomHeight - reserve

  let fontSize = 8
  let lineHeight = 11
  for (let size = 10.5; size >= 8; size -= 0.5) {
    const lh = Math.round(size * 1.36 * 10) / 10
    const perLine = Math.max(1, Math.floor(width / size))
    const lines = Math.ceil(name.length / perLine)
    if (lines * lh <= available) {
      fontSize = size
      lineHeight = lh
      break
    }
  }

  const perLine = Math.max(1, Math.floor(width / fontSize))
  const nameHeight = Math.ceil(name.length / perLine) * lineHeight
  const spare = height - 8 - nameHeight - roomHeight - reserve
  return { fontSize, lineHeight, spare }
}

function TimetableScreen() {
  const {
    courses,
    schedule,
    semesterStart,
    student,
    weather,
    ehallSyncing,
    ehallSyncError,
    syncEhallTimetable,
  } = useApp()
  const { ehallLogged } = useUtility()
  const { colors, mode, courseColors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [now, setNow] = useState(() => new Date())
  const weekAnchor = `${semesterStart}|${schedule.weekStart}`
  const [weekView, setWeekView] = useState(() => ({
    anchor: `${semesterStart}|${schedule.weekStart}`,
    week: Math.max(1, weekNumberFor(new Date(), semesterStart, schedule.weekStart)),
  }))
  const [selected, setSelected] = useState<SelectedSession | null>(null)
  const [cardArea, setCardArea] = useState(0)
  const pagerRef = useRef<FlatList<number>>(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])

  const times = useMemo(() => buildPeriodTimes(schedule), [schedule])
  const maxWeek = useMemo(
    () =>
      Math.max(
        24,
        ...courses.flatMap((course) =>
          course.sessions.map((session) => session.weeks.to),
        ),
      ),
    [courses],
  )
  const currentWeek = Math.max(
    1,
    weekNumberFor(now, semesterStart, schedule.weekStart),
  )
  const week = weekView.anchor === weekAnchor ? weekView.week : currentWeek
  const setWeek = (next: number) => setWeekView({ anchor: weekAnchor, week: next })
  const dates = useMemo(
    () => weekDates(week, semesterStart, schedule.weekStart),
    [week, semesterStart, schedule.weekStart],
  )
  const todayIso = isoDate(now)
  const todayStamp = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayOffset = (date: Date) =>
    Math.round(
      (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() - todayStamp) /
        86400000,
    )
  const innerWidth = width - 16
  const cellWidth = (innerWidth - TIME_WIDTH) / 7

  const weekPages = useMemo(
    () => Array.from({ length: maxWeek }, (_, index) => index + 1),
    [maxWeek],
  )
  const goToWeek = (target: number) => {
    const next = Math.min(maxWeek, Math.max(1, target))
    if (next === week) return
    if (pagerRef.current && innerWidth > 0) {
      pagerRef.current.scrollToOffset({
        offset: (next - 1) * innerWidth,
        animated: true,
      })
    } else {
      setWeek(next)
    }
  }
  const syncWeekFromScroll = (
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) => {
    if (innerWidth <= 0) return
    const page = Math.round(event.nativeEvent.contentOffset.x / innerWidth)
    const next = Math.min(maxWeek, Math.max(1, page + 1))
    if (next !== week) setWeek(next)
  }

  useEffect(() => {
    if (innerWidth <= 0) return
    pagerRef.current?.scrollToOffset({
      offset: (Math.min(week, maxWeek) - 1) * innerWidth,
      animated: false,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekAnchor])

  useEffect(() => {
    if (innerWidth <= 0) return
    pagerRef.current?.scrollToOffset({
      offset: (Math.min(week, maxWeek) - 1) * innerWidth,
      animated: false,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxWeek, innerWidth])
  const weekSessions = useMemo(
    () =>
      courses.flatMap((course) =>
        course.sessions
          .filter(
            (session) =>
              session.start <= times.length && isActive(session.weeks, week),
          )
          .map((session) => ({ course, session })),
      ),
    [courses, times.length, week],
  )
  const lastUsedPeriod = weekSessions.reduce(
    (max, { session }) => Math.max(max, Math.min(session.end, times.length)),
    0,
  )
  const visiblePeriods = Math.min(times.length, lastUsedPeriod)
  const bodyHeight = Math.max(ROW_HEIGHT, visiblePeriods * ROW_HEIGHT)

  const focus = useMemo(
    () => findLiveAndNext(courses, semesterStart, times, now, schedule.weekStart),
    [courses, semesterStart, times, now, schedule.weekStart],
  )
  const focusKey = focus.live
    ? `${focus.live.course.id}|${focus.live.session.day}|${focus.live.session.start}`
    : focus.next
      ? `${focus.next.course.id}|${focus.next.session.day}|${focus.next.session.start}`
      : ''
  const focusIso = focus.live
    ? isoDate(focus.live.date)
    : focus.next
      ? isoDate(focus.next.date)
      : ''

  const renderWeekPage = (wk: number) => {
    const pageDates = weekDates(wk, semesterStart, schedule.weekStart)
    const columns = pageDates.map((date, index) => ({
      date,
      day: weekdayIndex(date) + 1,
      index,
    }))
    const columnsByDay = new Map(columns.map((column) => [column.day, column]))
    const pageSessions = courses.flatMap((course) =>
      course.sessions
        .filter(
          (session) => session.start <= times.length && isActive(session.weeks, wk),
        )
        .map((session) => ({ course, session })),
    )
    const lastPeriod = pageSessions.reduce(
      (max, { session }) => Math.max(max, Math.min(session.end, times.length)),
      0,
    )
    const periods = Math.min(times.length, lastPeriod)
    const pageBodyHeight = Math.max(ROW_HEIGHT, periods * ROW_HEIGHT)

    return (
      <View style={{ width: innerWidth }}>
        <View style={styles.headerRow}>
          <View style={{ width: TIME_WIDTH }} />
          {columns.map(({ date }) => {
            const offset = dayOffset(date)
            const day = offset >= 0 && offset <= 2 ? weather.getDay(date) : null
            const isToday = isoDate(date) === todayIso
            return (
              <View key={date.toISOString()} style={[styles.dayHeader, { width: cellWidth }]}>
                <Text
                  allowFontScaling={false}
                  style={[styles.dayName, isToday && styles.dayNameToday]}
                >
                  {weekdayCN(date)}
                </Text>
                <Text
                  allowFontScaling={false}
                  style={[styles.dayNum, isToday && styles.dayNumToday]}
                >
                  {date.getDate()}
                </Text>
                {day ? (
                  <View style={styles.dayWeather}>
                    <View style={styles.dayWeatherIcon}>
                      <WeatherIcon kind={day.kind} size={12} strokeWidth={2.3} />
                    </View>
                    <Text style={styles.dayTemp}>{day.high}°</Text>
                  </View>
                ) : null}
              </View>
            )
          })}
        </View>

        {courses.length === 0 ? (
          <View style={styles.empty}>
            <CloudDownload size={26} color={colors.indigo} />
            <Text style={styles.emptyTitle}>
              {ehallSyncing
                ? '正在同步课表…'
                : student
                  ? '本学期还没有课程'
                  : '还没有同步课表'}
            </Text>
            <Text style={styles.emptyText}>
              {ehallLogged
                ? ehallSyncing
                  ? '正在从办事大厅里的教务系统获取整学期课程，请稍候。'
                  : '课表会从办事大厅里的教务系统自动同步，也可以点击立即同步。'
                : '请先登录湖北工程学院办事大厅，登录后自动同步课表。'}
            </Text>
            <PressableScale
              onPress={() => {
                if (!ehallLogged) {
                  router.push('/hbeu-login')
                  return
                }
                if (!ehallSyncing) syncEhallTimetable()
              }}
              style={styles.emptyButton}
            >
              <Text style={styles.emptyButtonText}>
                {ehallLogged
                  ? ehallSyncing
                    ? '同步中…'
                    : '立即同步'
                  : '去登录办事大厅'}
              </Text>
            </PressableScale>
          </View>
        ) : periods === 0 ? (
          <View style={styles.weekEmpty}>
            <Text style={styles.weekEmptyTitle}>本周暂无课程</Text>
            <Text style={styles.weekEmptyText}>切换周次查看其他安排</Text>
          </View>
        ) : (
          <ScrollView
            style={styles.tableScroll}
            contentContainerStyle={{ height: pageBodyHeight }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ flex: 1 }}>
              {columns.map(({ date, index }) => {
                const isToday = isoDate(date) === todayIso
                return (
                  <View
                    key={`col-${index}`}
                    style={[
                      styles.columnBg,
                      {
                        left: TIME_WIDTH + index * cellWidth,
                        width: cellWidth,
                        backgroundColor: isToday ? colors.todayTint : 'transparent',
                        opacity: isToday ? 0.55 : 0,
                      },
                    ]}
                  />
                )
              })}

              {times.slice(0, periods).map((time, index) => (
                <View
                  key={`row-${index}`}
                  style={[styles.rowLine, { top: index * ROW_HEIGHT }]}
                >
                  <Text allowFontScaling={false} style={styles.periodLabel}>
                    {index + 1}
                  </Text>
                  <Text allowFontScaling={false} style={styles.periodTime}>
                    {time.start}
                  </Text>
                </View>
              ))}

              {courses.flatMap((course) =>
                course.sessions.map((session, sessionIndex) => {
                  if (
                    session.start > times.length ||
                    !isActive(session.weeks, wk)
                  ) {
                    return null
                  }
                  const column = columnsByDay.get(session.day)
                  if (!column) return null
                  const cappedEnd = Math.min(session.end, times.length)
                  const top = (session.start - 1) * ROW_HEIGHT + 2
                  const spanHeight = (cappedEnd - session.start + 1) * ROW_HEIGHT - 4
                  const color =
                    courseColors[course.colorIndex % courseColors.length]
                  const sessionKey = `${course.id}|${session.day}|${session.start}`
                  const isFocus =
                    focusKey === sessionKey && focusIso === isoDate(column.date)
                  const period = times[session.start - 1]
                  const isTodayColumn = isoDate(column.date) === todayIso
                  const wx =
                    period && isTodayColumn
                      ? weather.getHour(column.date, periodHour(period))
                      : null
                  const endPeriod = times[cappedEnd - 1]
                  let ended = false
                  if (endPeriod) {
                    const [eh, em] = endPeriod.end.split(':').map(Number)
                    const endAt = new Date(column.date)
                    endAt.setHours(eh, em, 0, 0)
                    ended = endAt.getTime() < now.getTime()
                  }
                  let reserve = 0
                  if (!ended && wx && spanHeight >= 70) {
                    reserve =
                      wx.pop >= 30 && spanHeight >= 96
                        ? WEATHER_ROW_HEIGHT + WEATHER_POP_ROW_HEIGHT
                        : WEATHER_ROW_HEIGHT
                  }
                  const { spare, ...nameStyle } = layoutCourseText(
                    course.name,
                    course.location,
                    Math.max(1, cellWidth - 10),
                    spanHeight,
                    reserve,
                  )

                  return (
                    <PressableScale
                      key={`${course.id}-${sessionIndex}`}
                      onPress={() =>
                        setSelected({ course, session, date: column.date })
                      }
                      style={[
                        styles.block,
                        {
                          left: TIME_WIDTH + column.index * cellWidth + 0.5,
                          top,
                          width: cellWidth - 1,
                          height: spanHeight,
                          borderColor: isFocus
                            ? focus.live
                              ? colors.green
                              : colors.indigo
                            : 'transparent',
                        },
                      ]}
                    >
                      <View
                        pointerEvents="none"
                        style={[
                          styles.blockFill,
                          { backgroundColor: color.bg, opacity: ended ? 0.4 : 1 },
                        ]}
                      />
                      <Text
                        allowFontScaling={false}
                        textBreakStrategy="simple"
                        style={[
                          styles.blockName,
                          nameStyle,
                          { color: ended ? colors.muted : color.text },
                        ]}
                      >
                        {course.name}
                      </Text>
                      {course.location ? (
                        <Text
                          allowFontScaling={false}
                          textBreakStrategy="simple"
                          style={[
                            styles.blockRoom,
                            { color: ended ? colors.subtle : color.text },
                          ]}
                        >
                          {course.location}
                        </Text>
                      ) : null}
                      {!ended &&
                        wx &&
                        (reserve >= WEATHER_ROW_HEIGHT ||
                          spare >= WEATHER_ROW_HEIGHT) && (
                          <View style={styles.blockWeather}>
                            <View style={styles.blockWeatherIcon}>
                              <WeatherIcon
                                kind={wx.kind}
                                size={11}
                                strokeWidth={2.4}
                                color={color.text}
                              />
                            </View>
                            <Text
                              allowFontScaling={false}
                              style={[styles.blockTemp, { color: color.text }]}
                            >
                              {wx.pop >= 30 && reserve < WEATHER_POP_ROW_HEIGHT * 2
                                ? `${wx.pop}%`
                                : `${wx.temp}°`}
                            </Text>
                          </View>
                        )}
                      {!ended &&
                        wx &&
                        wx.pop >= 30 &&
                        (reserve >= WEATHER_ROW_HEIGHT + WEATHER_POP_ROW_HEIGHT ||
                          spare >=
                            WEATHER_ROW_HEIGHT + WEATHER_POP_ROW_HEIGHT) && (
                          <Text
                            allowFontScaling={false}
                            style={[styles.blockPop, { color: color.text }]}
                          >
                            {precipLabel(wx.kind)} {wx.pop}%
                          </Text>
                        )}
                      {ended && (
                        <Text allowFontScaling={false} style={styles.endedText}>
                          已结束
                        </Text>
                      )}
                      </PressableScale>
                  )
                }),
              )}
            </View>
          </ScrollView>
        )}
      </View>
    )
  }

  return (
    <View style={[styles.root, { backgroundColor: 'transparent', paddingBottom: Math.max(insets.bottom, 8) + 20 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.routeHeader, { paddingTop: insets.top + 6 }]}>
        <PressableScale
          scaleTo={0.86}
          onPress={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/(tabs)/today')
          }}
          style={styles.routeBack}
          accessibilityLabel="返回"
        >
          <ChevronLeft size={17} color={colors.text} />
          <Text style={styles.routeBackText}>返回</Text>
        </PressableScale>
        <Text style={styles.routeTitle}>课表</Text>
        <PressableScale
          scaleTo={0.92}
          onPress={() => router.push('/class-guard')}
          style={styles.routeMore}
          accessibilityLabel="更多"
        >
          <Text style={styles.routeMoreText}>更多</Text>
          <MoreHorizontal size={15} color={colors.text} />
        </PressableScale>
      </View>
      <View style={[styles.weekBar, { paddingTop: 2 }]}>
        <View style={styles.weekNavGroup}>
          <PressableScale
            onPress={() => goToWeek(week - 1)}
            style={styles.navButton}
            hitSlop={8}
          >
            <ChevronLeft size={20} color={colors.text} />
          </PressableScale>
          <View style={styles.weekCenter}>
            <View style={styles.weekTitleRow}>
              <Text allowFontScaling={false} style={styles.weekTitle}>
                第
              </Text>
              <View style={styles.weekNumberWrap}>
                <WeekRollNumber week={week} style={styles.weekTitle} />
              </View>
              <Text allowFontScaling={false} style={styles.weekTitle}>
                周
              </Text>
            </View>
            <RangeCrossFade text={monthDayRange(dates)} style={styles.weekSub} />
          </View>
          <PressableScale
            onPress={() => goToWeek(week + 1)}
            style={styles.navButton}
            hitSlop={8}
          >
            <ChevronRight size={20} color={colors.text} />
          </PressableScale>
        </View>

        <View style={styles.rightGroup}>
          {week !== currentWeek ? (
            <PressableScale onPress={() => goToWeek(currentWeek)} style={styles.todayPill} hitSlop={6}>
              <Text style={styles.todayPillText}>回到本周</Text>
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => router.push('/import')}
            style={styles.importButton}
          >
            <CloudDownload size={14} color={colors.onAccent} />
            <Text style={styles.importButtonText}>导入</Text>
          </PressableScale>
        </View>
      </View>

      {ehallSyncError ? (
        <PressableScale
          onPress={() => router.push('/hbeu-login')}
          style={styles.syncErrorBar}
        >
          <Text style={styles.syncErrorBarText} numberOfLines={2}>
            {ehallSyncError}
          </Text>
          <Text style={styles.syncErrorBarAction}>重新登录</Text>
        </PressableScale>
      ) : null}


      <View
        style={styles.cardArea}
        onLayout={(event) => setCardArea(event.nativeEvent.layout.height)}
      >
        <View
          style={[
            styles.card,
            cardArea > 0
              ? {
                  height:
                    courses.length === 0 || visiblePeriods === 0
                      ? Math.max(0, cardArea - 16)
                      : Math.min(
                          Math.max(0, cardArea - 16),
                          HEADER_HEIGHT + bodyHeight,
                        ),
                }
              : { flex: 1 },
          ]}
        >
        <FlatList
            ref={pagerRef}
            data={weekPages}
            keyExtractor={(item) => String(item)}
            renderItem={({ item }) => renderWeekPage(item)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            bounces={false}
            scrollEventThrottle={16}
            onScroll={syncWeekFromScroll}
            onMomentumScrollEnd={syncWeekFromScroll}
            getItemLayout={(_, index) => ({
              length: innerWidth,
              offset: innerWidth * index,
              index,
            })}
            initialScrollIndex={Math.max(0, Math.min(week - 1, weekPages.length - 1))}
            style={{ width: innerWidth }}
          />
        </View>
      </View>

      <CourseSheet data={selected} onClose={() => setSelected(null)} />
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  root: { flex: 1 },
  routeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  routeBack: {
    minWidth: 62,
    height: 34,
    paddingHorizontal: 9,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  routeBackText: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 12,
    fontWeight: '600',
  },
  routeTitle: {
    color: colors.text,
    fontFamily: 'serif',
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
  },
  routeMore: {
    minWidth: 62,
    height: 34,
    paddingHorizontal: 9,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  routeMoreText: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 12,
    fontWeight: '600',
  },
  weekBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  weekNavGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  weekCenter: {
    minWidth: 92,
    alignItems: 'center',
  },
  weekTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weekNumberWrap: {
    paddingHorizontal: 3,
  },
  navButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  weekTitle: {
    color: colors.text,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '700',
  },
  weekSub: {
    marginTop: 2,
    color: colors.muted,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 10.5,
    fontWeight: '600',
  },
  todayPill: {
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.indigoSoft,
    flexShrink: 0,
  },
  todayPillText: {
    color: colors.indigo,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 10.5,
    fontWeight: '700',
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  importButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.indigo,
    flexShrink: 0,
  },
  importButtonText: {
    color: colors.onAccent,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  syncErrorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 2,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: colors.redSoft,
  },
  syncErrorBarText: {
    flex: 1,
    color: colors.red,
    fontSize: 9.5,
    fontFamily: 'sans-serif',
    lineHeight: 14,
  },
  syncErrorBarAction: {
    color: colors.red,
    fontSize: 9.5,
    fontFamily: 'sans-serif',
    fontWeight: '800',
  },
  cardArea: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  card: {
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
    boxShadow: '0px 8px 18px rgba(0,0,0,0.06)',
  },
  headerRow: {
    flexDirection: 'row',
    height: HEADER_HEIGHT,
    backgroundColor: colors.surfaceAlt,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  dayHeader: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayName: {
    color: colors.muted,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 10,
    fontWeight: '600',
  },
  dayNameToday: {
    color: colors.indigo,
  },
  dayNum: {
    marginTop: 1,
    color: colors.text,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dayNumToday: {
    color: colors.indigo,
  },
  dayWeather: {
    height: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 1,
  },
  dayWeatherIcon: {
    width: 13,
    height: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dayTemp: {
    color: colors.subtle,
    fontSize: 8.5,
    fontFamily: 'sans-serif-medium',
  },
  tableScroll: {
    flex: 1,
  },
  columnBg: {
    position: 'absolute',
    top: 0,
    bottom: 0,
  },
  rowLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW_HEIGHT,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    justifyContent: 'center',
  },
  periodLabel: {
    width: TIME_WIDTH,
    textAlign: 'center',
    color: colors.muted,
    fontSize: 10,
    fontFamily: 'sans-serif-medium',
    fontWeight: '600',
  },
  periodTime: {
    width: TIME_WIDTH,
    textAlign: 'center',
    marginTop: 2,
    color: colors.subtle,
    fontSize: 8.5,
    fontFamily: 'sans-serif-medium',
  },
  block: {
    position: 'absolute',
    minHeight: 48,
    paddingVertical: 4,
    paddingHorizontal: 3,
    borderRadius: 10,
    borderWidth: 1.25,
    overflow: 'hidden',
  },
  blockFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 7,
  },
  blockName: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 14.3,
    includeFontPadding: false,
  },
  blockRoom: {
    marginTop: 3,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 9.5,
    lineHeight: 13,
    opacity: 0.82,
    includeFontPadding: false,
  },
  blockWeather: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
    minHeight: 13,
  },
  blockWeatherIcon: {
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  blockTemp: {
    fontSize: 8.5,
    fontFamily: 'sans-serif-medium',
    fontWeight: '700',
    includeFontPadding: false,
  },
  blockPop: {
    marginTop: 1,
    fontSize: 8,
    fontFamily: 'sans-serif',
    lineHeight: 10.5,
    fontWeight: '600',
    opacity: 0.85,
    includeFontPadding: false,
  },
  endedText: {
    marginTop: 3,
    color: colors.subtle,
    fontSize: 8,
    fontFamily: 'sans-serif',
    fontWeight: '600',
    includeFontPadding: false,
  },
  weekEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
  },
  weekEmptyTitle: {
    color: colors.text,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 16,
    fontWeight: '700',
  },
  weekEmptyText: {
    marginTop: 4,
    color: colors.muted,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 11.5,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyTitle: {
    marginTop: 10,
    color: colors.text,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 18,
    fontWeight: '700',
  },
  emptyText: {
    marginTop: 5,
    color: colors.muted,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 14,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: colors.indigoSoft,
  },
  emptyButtonText: {
    color: colors.indigo,
    fontSize: 10.5,
    fontFamily: 'sans-serif',
    fontWeight: '700',
  },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

export default memo(TimetableScreen)

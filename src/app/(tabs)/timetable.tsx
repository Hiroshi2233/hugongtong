import { useEffect, useMemo, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ChevronLeft,
  ChevronRight,
  CloudDownload,
} from 'lucide-react-native'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '../../state/AppProvider'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import { WeatherIcon } from '../../components/WeatherIcon'
import { CourseSheet } from '../../components/CourseSheet'
import { precipLabel } from '../../services/weather'
import type { ThemeColors } from '../../theme'
import {
  isoDate,
  monthDayRange,
  weekDates,
  weekNumberFor,
  weekdayCN,
  weekdayIndex,
} from '../../utils/date'
import { isActive } from '../../utils/course'
import { buildPeriodTimes, findLiveAndNext, periodHour } from '../../utils/schedule'
import type { SelectedSession } from '../../types'

const TIME_WIDTH = 30
const ROW_HEIGHT = 58
const HEADER_HEIGHT = 54
const ROOM_FONT_SIZE = 9.5
const ROOM_LINE_HEIGHT = 13
const WEATHER_ROW_HEIGHT = 14
const WEATHER_POP_ROW_HEIGHT = 12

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

export default function TimetableScreen() {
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
  const dateColumns = useMemo(
    () =>
      dates.map((date, index) => ({
        date,
        day: weekdayIndex(date) + 1,
        index,
      })),
    [dates],
  )
  const byDay = useMemo(
    () => new Map(dateColumns.map((column) => [column.day, column])),
    [dateColumns],
  )
  const todayIso = isoDate(now)
  const innerWidth = width - 16
  const cellWidth = (innerWidth - TIME_WIDTH) / 7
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

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.weekBar, { paddingTop: insets.top + 10 }]}>
        <View style={styles.weekNavGroup}>
          <Pressable
            onPress={() => setWeek(Math.max(1, week - 1))}
            style={styles.navButton}
            hitSlop={8}
          >
            <ChevronLeft size={20} color={colors.text} />
          </Pressable>
          <View style={styles.weekCenter}>
            <Text style={styles.weekTitle}>第 {week} 周</Text>
            <Text style={styles.weekSub}>{monthDayRange(dates)}</Text>
          </View>
          <Pressable
            onPress={() => setWeek(Math.min(maxWeek, week + 1))}
            style={styles.navButton}
            hitSlop={8}
          >
            <ChevronRight size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.rightGroup}>
          {week !== currentWeek ? (
            <Pressable onPress={() => setWeek(currentWeek)} style={styles.todayPill} hitSlop={6}>
              <Text style={styles.todayPillText}>回到本周</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push('/import')}
            style={({ pressed }) => [
              styles.importButton,
              pressed && { opacity: 0.82 },
            ]}
          >
            <CloudDownload size={14} color={colors.onAccent} />
            <Text style={styles.importButtonText}>导入</Text>
          </Pressable>
        </View>
      </View>

      {ehallSyncError ? (
        <Pressable
          onPress={() => router.push('/hbeu-login')}
          style={styles.syncErrorBar}
        >
          <Text style={styles.syncErrorBarText} numberOfLines={2}>
            {ehallSyncError}
          </Text>
          <Text style={styles.syncErrorBarAction}>重新登录</Text>
        </Pressable>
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
        <View style={styles.headerRow}>
          <View style={{ width: TIME_WIDTH }} />
          {dateColumns.map(({ date }) => {
            const day = weather.getDay(date)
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
                <View style={styles.dayWeather}>
                  {day ? (
                    <>
                      <View style={styles.dayWeatherIcon}>
                        <WeatherIcon kind={day.kind} size={12} strokeWidth={2.3} />
                      </View>
                      <Text style={styles.dayTemp}>{day.high}°</Text>
                    </>
                  ) : null}
                </View>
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
            <Pressable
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
            </Pressable>
          </View>
        ) : visiblePeriods === 0 ? (
          <View style={styles.weekEmpty}>
            <Text style={styles.weekEmptyTitle}>本周暂无课程</Text>
            <Text style={styles.weekEmptyText}>切换周次查看其他安排</Text>
          </View>
        ) : (
          <ScrollView
            style={styles.tableScroll}
            contentContainerStyle={{ height: bodyHeight }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ flex: 1 }}>
              {dateColumns.map(({ date, index }) => {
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
                      },
                    ]}
                  />
                )
              })}

              {times.slice(0, visiblePeriods).map((time, index) => (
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
                    !isActive(session.weeks, week)
                  ) {
                    return null
                  }
                  const column = byDay.get(session.day)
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
                  const wx = period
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
                    <Pressable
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
                      </Pressable>
                  )
                }),
              )}
            </View>
          </ScrollView>
        )}
        </View>
      </View>

      <CourseSheet data={selected} onClose={() => setSelected(null)} />
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  weekBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 10,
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
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  weekTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  weekSub: {
    marginTop: 2,
    color: colors.muted,
    fontSize: 10.5,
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
    fontSize: 9.5,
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
    fontSize: 10.5,
    fontWeight: '800',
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
    lineHeight: 14,
  },
  syncErrorBarAction: {
    color: colors.red,
    fontSize: 9.5,
    fontWeight: '800',
  },
  cardArea: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  card: {
    borderRadius: 18,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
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
    fontSize: 10,
    fontWeight: '600',
  },
  dayNameToday: {
    color: colors.indigo,
  },
  dayNum: {
    marginTop: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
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
    fontWeight: '600',
  },
  periodTime: {
    width: TIME_WIDTH,
    textAlign: 'center',
    marginTop: 2,
    color: colors.subtle,
    fontSize: 8.5,
  },
  block: {
    position: 'absolute',
    minHeight: 48,
    paddingVertical: 4,
    paddingHorizontal: 3,
    borderRadius: 8,
    borderWidth: 1.5,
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
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 14.3,
    includeFontPadding: false,
  },
  blockRoom: {
    marginTop: 3,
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
    fontWeight: '700',
    includeFontPadding: false,
  },
  blockPop: {
    marginTop: 1,
    fontSize: 8,
    lineHeight: 10.5,
    fontWeight: '600',
    opacity: 0.85,
    includeFontPadding: false,
  },
  endedText: {
    marginTop: 3,
    color: colors.subtle,
    fontSize: 8,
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
    fontSize: 12,
    fontWeight: '700',
  },
  weekEmptyText: {
    marginTop: 4,
    color: colors.subtle,
    fontSize: 9.5,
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
    fontSize: 13,
    fontWeight: '700',
  },
  emptyText: {
    marginTop: 5,
    color: colors.subtle,
    fontSize: 10,
    lineHeight: 16,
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
    fontWeight: '700',
  },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

import AsyncStorage from '@react-native-async-storage/async-storage'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  Library,
  Monitor,
  Search,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import {
  GlassSegmented,
  GlassSurface,
  PaperLedger,
  PaperPageHeader,
  PaperSectionHeader,
} from '../../components/PaperUI'
import { TabBlurTarget } from '../../components/TabBlurTarget'
import { PressableScale } from '../../components/PressableScale'
import { Sheet } from '../../components/ui'
import {
  buildHbeuAppUrl,
  DESKTOP_SERVICE_APPS,
  EHALL_SERVICE_APPS,
  EXTRA_SERVICE_APPS,
  HBEU_APPS_FALLBACK,
  toHbeuServiceApps,
  type ServiceApp,
} from '../../services/apps'
import { fetchHbeuApps, ONECARD_SSO_URL } from '../../services/hbeu'
import { EHALL_JW_SSO_URL } from '../../services/jwxt'
import { LIBRARY_APPS, readLibraryLogin } from '../../services/library'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import type { ThemeColors } from '../../theme'
import {
  PAPER_BODY_FONT,
  PAPER_LABEL_FONT,
  PAPER_RADIUS,
  PAPER_SERIF_FONT,
  PAPER_SPACE,
} from '../../theme/paper'

type ServiceTab = 'ehall' | 'library'

const FREQUENT_KEY = 'hgt.services.frequent.v1'
const MAX_FREQUENT = 8

const FREQUENT_IDS = [
  'ehall-jwgl',
  'ehall-card',
  'ehall-leave',
  'ehall-exam',
  'ehall-score',
  'ehall-holiday',
  'deepseek',
  'ehall-home',
]

function matchesQuery(app: ServiceApp, query: string) {
  const key = query.trim().toLowerCase()
  if (!key) return true
  return (
    app.name.toLowerCase().includes(key) ||
    app.desc.toLowerCase().includes(key) ||
    app.category.toLowerCase().includes(key)
  )
}

function openWeb(url: string, title: string, options?: { geo?: boolean }) {
  router.push({
    pathname: '/webview',
    params: { url, title, ...(options?.geo ? { geo: '1' } : {}) },
  })
}

function ServicesScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { hbeu, ehallLogged } = useUtility()
  const unifiedLogged = ehallLogged || Boolean(hbeu)
  const [tab, setTab] = useState<ServiceTab>('ehall')
  const [query, setQuery] = useState('')
  const [serviceApps, setServiceApps] = useState<ServiceApp[]>(() =>
    toHbeuServiceApps(HBEU_APPS_FALLBACK),
  )
  const [appsLoading, setAppsLoading] = useState(true)
  const [showHbeu, setShowHbeu] = useState(false)
  const [showDesktop, setShowDesktop] = useState(false)
  const [libraryLogged, setLibraryLogged] = useState(false)
  const [frequentIds, setFrequentIds] = useState<string[]>(FREQUENT_IDS)
  const [frequentSheetOpen, setFrequentSheetOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    void AsyncStorage.getItem(FREQUENT_KEY).then((raw) => {
      if (cancelled || !raw) return
      try {
        const parsed = JSON.parse(raw) as unknown
        if (!Array.isArray(parsed)) return
        const clean = parsed.filter(
          (id): id is string =>
            typeof id === 'string' && EHALL_SERVICE_APPS.some((app) => app.id === id),
        )
        if (clean.length) setFrequentIds(clean.slice(0, MAX_FREQUENT))
      } catch {
        /* 忽略损坏的常用顺序 */
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      let active = true
      const startTimer = setTimeout(() => {
        void readLibraryLogin().then((logged) => {
          if (active) setLibraryLogged(logged)
        })
      }, 250)
      return () => {
        active = false
        clearTimeout(startTimer)
      }
    }, []),
  )

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setAppsLoading(true)
      try {
        const items = await fetchHbeuApps(hbeu)
        if (cancelled) return
        const mapped = toHbeuServiceApps(items)
        setServiceApps(mapped.length ? mapped : toHbeuServiceApps(HBEU_APPS_FALLBACK))
      } catch {
        if (!cancelled) setServiceApps(toHbeuServiceApps(HBEU_APPS_FALLBACK))
      } finally {
        if (!cancelled) setAppsLoading(false)
      }
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [hbeu])

  const launch = (app: ServiceApp) => {
    if (app.category === '图书馆') {
      if (app.requiresLogin !== false && !libraryLogged) {
        appAlert(
          '需要登录图书馆',
          '图书馆应用需要先通过学校统一身份认证登录（账号密码与一卡通一致），登录一次后即可直接使用全部图书馆应用。',
          [
            { text: '取消', style: 'cancel' },
            { text: '去登录', onPress: () => router.push('/library-login') },
          ],
        )
        return
      }
      openWeb(app.url, app.name)
      return
    }
    if (app.requiresLogin && !unifiedLogged) {
      appAlert(
        '需要登录统一身份认证',
        '统一身份认证即办事大厅账号，登录一次后会自动带入办事大厅及各服务入口的登录态，请先完成登录。',
        [
          { text: '取消', style: 'cancel' },
          { text: '去登录', onPress: () => router.push('/hbeu-login') },
        ],
      )
      return
    }
    if (app.nativeRoute) {
      router.push(app.nativeRoute)
      return
    }
    if (app.id === 'ehall-exam' || app.id === 'ehall-score') {
      router.push({
        pathname: '/webview',
        params: {
          url: EHALL_JW_SSO_URL,
          jwxtTarget: app.url,
          title: app.name,
        },
      })
      return
    }
    if (app.source === 'hbeu') {
      const url = buildHbeuAppUrl(app, hbeu?.access_token)
      if (!url) {
        appAlert('暂不可用', '该服务暂未配置手机端入口，请稍后重试。')
        return
      }
      if (!hbeu?.access_token) {
        router.push({
          pathname: '/webview',
          params: {
            url: ONECARD_SSO_URL,
            title: app.name,
            closeOnToken: '1',
            afterTokenUrl: buildHbeuAppUrl(app, '__HGT_TOKEN__'),
            afterTokenTitle: app.name,
            ...(app.needsLocation ? { afterTokenGeo: '1' } : {}),
          },
        })
        return
      }
      openWeb(url, app.name, { geo: app.needsLocation })
      return
    }
    openWeb(app.url, app.name, { geo: app.needsLocation })
  }

  const filteredEhall = useMemo(
    () => EHALL_SERVICE_APPS.filter((app) => matchesQuery(app, query)),
    [query],
  )
  const filteredLibrary = useMemo(
    () => LIBRARY_APPS.filter((app) => matchesQuery(app, query)),
    [query],
  )
  const saveFrequent = useCallback((next: string[]) => {
    setFrequentIds(next)
    void AsyncStorage.setItem(FREQUENT_KEY, JSON.stringify(next)).catch(() => undefined)
  }, [])

  const frequentApps = useMemo(
    () =>
      frequentIds
        .map((id) => EHALL_SERVICE_APPS.find((app) => app.id === id))
        .filter((app): app is ServiceApp => Boolean(app)),
    [frequentIds],
  )
  const frequentExtraApps = useMemo(
    () => EHALL_SERVICE_APPS.filter((app) => !frequentIds.includes(app.id)),
    [frequentIds],
  )
  const moveFrequent = useCallback(
    (id: string, delta: number) => {
      const index = frequentIds.indexOf(id)
      const target = index + delta
      if (index < 0 || target < 0 || target >= frequentIds.length) return
      const next = [...frequentIds]
      ;[next[index], next[target]] = [next[target], next[index]]
      saveFrequent(next)
    },
    [frequentIds, saveFrequent],
  )
  const removeFrequent = useCallback(
    (id: string) => {
      if (frequentIds.length <= 1) return
      saveFrequent(frequentIds.filter((item) => item !== id))
    },
    [frequentIds, saveFrequent],
  )
  const addFrequent = useCallback(
    (id: string) => {
      if (frequentIds.includes(id) || frequentIds.length >= MAX_FREQUENT) return
      saveFrequent([...frequentIds, id])
    },
    [frequentIds, saveFrequent],
  )
  const resetFrequent = useCallback(() => {
    saveFrequent([...FREQUENT_IDS])
  }, [saveFrequent])
  const learningApps = useMemo(
    () => filteredEhall.filter((app) => app.category === '学习'),
    [filteredEhall],
  )
  const lifeApps = useMemo(
    () => filteredEhall.filter((app) => app.category === '生活'),
    [filteredEhall],
  )
  const serviceGroupApps = useMemo(
    () => filteredEhall.filter((app) => app.category === '办事'),
    [filteredEhall],
  )
  const totalServices =
    EHALL_SERVICE_APPS.length + LIBRARY_APPS.length + EXTRA_SERVICE_APPS.length

  const renderDirectoryRows = (apps: ServiceApp[]) => {
    if (!apps.length) {
      return (
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyText, { color: colors.muted }]}>没有匹配的服务</Text>
        </View>
      )
    }
    return apps.map((app, index) => {
      const Icon = app.icon
      const needsLogin =
        app.requiresLogin && (app.category === '图书馆' ? !libraryLogged : !unifiedLogged)
      return (
        <PressableScale
          key={app.id}
          scaleTo={0.985}
          onPress={() => launch(app)}
          style={[
            styles.dirRow,
            index === apps.length - 1 && styles.dirRowLast,
            { borderBottomColor: colors.line },
          ]}
        >
          <View style={[styles.dirIcon, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}>
            <Icon size={17} color={colors.indigo} strokeWidth={2.05} />
          </View>
          <View style={styles.dirMain}>
            <View style={styles.dirTitleRow}>
              <Text style={[styles.dirTitle, { color: colors.text }]} numberOfLines={1}>
                {app.name}
              </Text>
              {needsLogin ? (
                <View style={[styles.loginBadge, { backgroundColor: colors.indigoSoft }]}>
                  <Text style={[styles.loginBadgeText, { color: colors.indigo }]}>需登录</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.dirSub, { color: colors.muted }]} numberOfLines={1}>
              {app.desc}
            </Text>
          </View>
          <ChevronRight size={15} color={colors.subtle} />
        </PressableScale>
      )
    })
  }

  return (
    <View style={[styles.root, { backgroundColor: 'transparent' }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.content, { paddingTop: insets.top + 6 }]}>
          <PaperPageHeader
            micro={`校园黄页 · ${totalServices} 项`}
            title="服务"
            subtitle="按类别找服务，常用的排在前面"
            right={
              <GlassSurface blur={false} style={styles.headGlass} contentStyle={styles.headGlassContent}>
                <Bookmark size={20} color={colors.indigo} />
              </GlassSurface>
            }
          />

          <GlassSurface style={styles.searchShell} contentStyle={styles.searchContent} intensity={18}>
            <Search size={17} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="搜索教务、图书馆、一卡通…"
              placeholderTextColor={colors.subtle}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
            />
            {query ? (
              <PressableScale scaleTo={0.9} onPress={() => setQuery('')} hitSlop={8}>
                <Text style={[styles.clearText, { color: colors.indigo }]}>清除</Text>
              </PressableScale>
            ) : null}
          </GlassSurface>

          <GlassSegmented
            options={[
              { value: 'ehall', label: '办事大厅' },
              { value: 'library', label: '图书馆' },
            ]}
            value={tab}
            onChange={setTab}
            style={{ marginTop: 12 }}
          />

          {tab === 'ehall' ? (
            <>
              <PaperSectionHeader title="常用" note="长按可调整" />
              <View style={styles.quickGrid}>
                {frequentApps.map((app) => {
                  const Icon = app.icon
                  return (
                    <PressableScale
                      key={app.id}
                      onPress={() => launch(app)}
                      onLongPress={() => setFrequentSheetOpen(true)}
                      delayLongPress={320}
                      scaleTo={0.93}
                      style={styles.quickItem}
                    >
                      <View style={[styles.quickIcon, { borderColor: colors.line, backgroundColor: colors.surface }]}>
                        <Icon size={18} color={colors.indigo} />
                      </View>
                      <Text style={[styles.quickLabel, { color: colors.text }]} numberOfLines={1}>
                        {app.name}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>

              {query ? (
                <>
                  <PaperSectionHeader title="搜索结果" note={`${filteredEhall.length} 项`} />
                  <PaperLedger>{renderDirectoryRows(filteredEhall)}</PaperLedger>
                </>
              ) : (
                <>
                  <PaperSectionHeader title="学习与教务" note={`${learningApps.length} 个入口`} />
                  <PaperLedger>{renderDirectoryRows(learningApps)}</PaperLedger>
                  <PaperSectionHeader title="校园生活" note={`${lifeApps.length} 个入口`} />
                  <PaperLedger>{renderDirectoryRows(lifeApps)}</PaperLedger>
                  <PaperSectionHeader title="办事与信息" note={`${serviceGroupApps.length} 个入口`} />
                  <PaperLedger>{renderDirectoryRows(serviceGroupApps)}</PaperLedger>
                </>
              )}

              <PaperSectionHeader title="更多校内服务" note={`${EXTRA_SERVICE_APPS.length} 项`} />
              <PaperLedger>{renderDirectoryRows(EXTRA_SERVICE_APPS)}</PaperLedger>

              <PaperSectionHeader title="一卡通校园服务" note={`${serviceApps.length} 项`} />
              <PaperLedger>
                <PressableScale
                  scaleTo={0.985}
                  onPress={() => setShowHbeu((value) => !value)}
                  style={[styles.collapseRow, { borderBottomColor: colors.line }]}
                >
                  <View style={[styles.dirIcon, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}>
                    <LayoutGrid size={17} color={colors.indigo} />
                  </View>
                  <View style={styles.dirMain}>
                    <Text style={[styles.dirTitle, { color: colors.text }]}>卡包 · 账单 · 日程</Text>
                    <Text style={[styles.dirSub, { color: colors.muted }]}>
                      动态读取学校一卡通服务
                    </Text>
                  </View>
                  {appsLoading ? (
                    <ActivityIndicator size="small" color={colors.indigo} />
                  ) : showHbeu ? (
                    <ChevronUp size={17} color={colors.muted} />
                  ) : (
                    <ChevronDown size={17} color={colors.muted} />
                  )}
                </PressableScale>
                {showHbeu ? (
                  <Animated.View
                    entering={FadeIn.duration(170)}
                    exiting={FadeOut.duration(120)}
                    style={{ backgroundColor: colors.surfaceAlt }}
                  >
                    {serviceApps.length ? (
                      renderDirectoryRows(serviceApps)
                    ) : (
                      <View style={styles.emptyBox}>
                        <Text style={[styles.emptyText, { color: colors.muted }]}>
                          {appsLoading ? '正在读取一卡通校园服务…' : '暂无一卡通校园服务'}
                        </Text>
                      </View>
                    )}
                  </Animated.View>
                ) : null}
              </PaperLedger>

              <PaperSectionHeader title="电脑版网站" note={`${DESKTOP_SERVICE_APPS.length} 项`} />
              <PaperLedger>
                <PressableScale
                  scaleTo={0.985}
                  onPress={() => setShowDesktop((value) => !value)}
                  style={styles.collapseRow}
                >
                  <View style={[styles.dirIcon, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}>
                    <Monitor size={17} color={colors.indigo} />
                  </View>
                  <View style={styles.dirMain}>
                    <Text style={[styles.dirTitle, { color: colors.text }]}>其他校内网站</Text>
                    <Text style={[styles.dirSub, { color: colors.muted }]}>手机显示可能不完整</Text>
                  </View>
                  {showDesktop ? (
                    <ChevronUp size={17} color={colors.muted} />
                  ) : (
                    <ChevronDown size={17} color={colors.muted} />
                  )}
                </PressableScale>
                {showDesktop ? (
                  <Animated.View
                    entering={FadeIn.duration(170)}
                    exiting={FadeOut.duration(120)}
                    style={{ backgroundColor: colors.surfaceAlt }}
                  >
                    {renderDirectoryRows(DESKTOP_SERVICE_APPS)}
                  </Animated.View>
                ) : null}
              </PaperLedger>
            </>
          ) : (
            <>
              {!libraryLogged ? (
                <PressableScale
                  scaleTo={0.985}
                  onPress={() => router.push('/library-login')}
                  style={[
                    styles.libraryLogin,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  <View style={[styles.dirIcon, { backgroundColor: colors.indigoSoft, borderColor: colors.line }]}>
                    <Library size={18} color={colors.indigo} />
                  </View>
                  <View style={styles.dirMain}>
                    <Text style={[styles.dirTitle, { color: colors.text }]}>登录图书馆</Text>
                    <Text style={[styles.dirSub, { color: colors.muted }]} numberOfLines={2}>
                      使用学校统一身份认证登录一次，即可使用全部图书馆应用
                    </Text>
                  </View>
                  <ChevronRight size={15} color={colors.indigo} />
                </PressableScale>
              ) : null}
              <PaperSectionHeader
                title="图书馆 · 全部应用"
                note={`${filteredLibrary.length} 项`}
              />
              <PaperLedger>{renderDirectoryRows(filteredLibrary)}</PaperLedger>
            </>
          )}
        </View>
      </ScrollView>

      <Sheet
        visible={frequentSheetOpen}
        onClose={() => setFrequentSheetOpen(false)}
        title="调整常用服务"
        subtitle={`最多 ${MAX_FREQUENT} 个 · 用上下按钮调整顺序`}
      >
        {frequentApps.map((app, index) => {
          const Icon = app.icon
          return (
            <View key={app.id} style={[styles.freqRow, { borderBottomColor: colors.line }]}>
              <View style={[styles.freqIcon, { backgroundColor: colors.surfaceAlt }]}>
                <Icon size={15} color={colors.indigo} />
              </View>
              <Text style={[styles.freqName, { color: colors.text }]} numberOfLines={1}>
                {app.name}
              </Text>
              <PressableScale
                onPress={() => moveFrequent(app.id, -1)}
                disabled={index === 0}
                style={styles.freqBtn}
                accessibilityLabel="上移"
              >
                <ChevronUp size={16} color={index === 0 ? colors.subtle : colors.indigo} />
              </PressableScale>
              <PressableScale
                onPress={() => moveFrequent(app.id, 1)}
                disabled={index === frequentApps.length - 1}
                style={styles.freqBtn}
                accessibilityLabel="下移"
              >
                <ChevronDown
                  size={16}
                  color={
                    index === frequentApps.length - 1 ? colors.subtle : colors.indigo
                  }
                />
              </PressableScale>
              <PressableScale
                onPress={() => removeFrequent(app.id)}
                disabled={frequentApps.length <= 1}
                style={styles.freqRemove}
              >
                <Text style={[styles.freqRemoveText, { color: colors.muted }]}>移除</Text>
              </PressableScale>
            </View>
          )
        })}

        {frequentExtraApps.length ? (
          <>
            <Text style={[styles.freqSubTitle, { color: colors.muted }]}>添加常用</Text>
            {frequentExtraApps.map((app) => {
              const Icon = app.icon
              const full = frequentIds.length >= MAX_FREQUENT
              return (
                <PressableScale
                  key={app.id}
                  onPress={() => addFrequent(app.id)}
                  disabled={full}
                  scaleTo={0.98}
                  style={[
                    styles.freqRow,
                    { borderBottomColor: colors.line, opacity: full ? 0.45 : 1 },
                  ]}
                >
                  <View style={[styles.freqIcon, { backgroundColor: colors.surfaceAlt }]}>
                    <Icon size={15} color={colors.indigo} />
                  </View>
                  <Text style={[styles.freqName, { color: colors.text }]} numberOfLines={1}>
                    {app.name}
                  </Text>
                  <Text style={[styles.freqAddText, { color: colors.indigo }]}>添加</Text>
                </PressableScale>
              )
            })}
          </>
        ) : null}

        <PressableScale onPress={resetFrequent} style={styles.freqReset}>
          <Text style={[styles.freqResetText, { color: colors.muted }]}>恢复默认</Text>
        </PressableScale>
      </Sheet>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    freqRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    freqIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    freqName: { flex: 1, minWidth: 0, fontFamily: PAPER_LABEL_FONT, fontSize: 13, fontWeight: '600' },
    freqBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    freqRemove: { paddingHorizontal: 8, paddingVertical: 6 },
    freqRemoveText: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '600' },
    freqSubTitle: {
      marginTop: 14,
      marginBottom: 4,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 11.5,
      fontWeight: '700',
    },
    freqAddText: { fontFamily: PAPER_LABEL_FONT, fontSize: 12, fontWeight: '700' },
    freqReset: { alignItems: 'center', paddingVertical: 12, marginTop: 8 },
    freqResetText: { fontFamily: PAPER_LABEL_FONT, fontSize: 12, fontWeight: '600' },
    content: { paddingHorizontal: PAPER_SPACE.lg },
    headGlass: { marginTop: 8, width: 40, height: 40, borderRadius: 20 },
    headGlassContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    searchShell: { marginTop: PAPER_SPACE.md, borderRadius: PAPER_RADIUS.md },
    searchContent: {
      height: 44,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    searchInput: { flex: 1, minWidth: 0, padding: 0, fontFamily: PAPER_BODY_FONT, fontSize: 13.5, fontWeight: '500' },
    clearText: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '700' },
    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
    quickItem: { width: '25%', alignItems: 'center', gap: 6, paddingVertical: 2 },
    quickIcon: {
      width: 38,
      height: 38,
      borderRadius: 14,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickLabel: { maxWidth: 78, fontFamily: PAPER_LABEL_FONT, fontSize: 11, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
    dirRow: {
      minHeight: 56,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    dirRowLast: { borderBottomWidth: 0 },
    dirIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    dirMain: { flex: 1, minWidth: 0 },
    dirTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dirTitle: { fontFamily: PAPER_SERIF_FONT, fontSize: 14.5, lineHeight: 19, fontWeight: '700' },
    dirSub: { marginTop: 2, fontFamily: PAPER_BODY_FONT, fontSize: 11.5, lineHeight: 15 },
    loginBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999 },
    loginBadgeText: { fontFamily: PAPER_LABEL_FONT, fontSize: 10, fontWeight: '700' },
    emptyBox: { paddingVertical: 22, alignItems: 'center' },
    emptyText: { fontFamily: PAPER_BODY_FONT, fontSize: 12 },
    collapseRow: {
      minHeight: 56,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    libraryLogin: {
      marginTop: PAPER_SPACE.md,
      padding: 12,
      borderRadius: PAPER_RADIUS.md,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

const ServicesScreenMemo = memo(ServicesScreen)

export default function ServicesTabScreen() {
  return (
    <TabBlurTarget name="services">
      <ServicesScreenMemo />
    </TabBlurTarget>
  )
}
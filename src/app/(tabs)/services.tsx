import { useCallback, useEffect, useMemo, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  Library,
  Monitor,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import { Segmented } from '../../components/ui'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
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
import type { ThemeColors } from '../../theme'

type ServiceTab = 'ehall' | 'library'

function openWeb(url: string, title: string, options?: { geo?: boolean }) {
  router.push({
    pathname: '/webview',
    params: { url, title, ...(options?.geo ? { geo: '1' } : {}) },
  })
}

export default function ServicesScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const { hbeu, ehallLogged } = useUtility()
  const unifiedLogged = ehallLogged || Boolean(hbeu)
  const [tab, setTab] = useState<ServiceTab>('ehall')
  const [serviceApps, setServiceApps] = useState<ServiceApp[]>(() =>
    toHbeuServiceApps(HBEU_APPS_FALLBACK),
  )
  const [appsLoading, setAppsLoading] = useState(true)
  const [showHbeu, setShowHbeu] = useState(false)
  const [showDesktop, setShowDesktop] = useState(false)
  const [libraryLogged, setLibraryLogged] = useState(false)

  useFocusEffect(
    useCallback(() => {
      let active = true
      void readLibraryLogin().then((logged) => {
        if (active) setLibraryLogged(logged)
      })
      return () => {
        active = false
      }
    }, []),
  )

  const itemWidth = Math.max(90, Math.floor((width - 28 - 20) / 3))
  const embeddedItemWidth = Math.max(84, Math.floor((width - 28 - 22 - 20) / 3))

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

  const launchById = (id: string) => {
    const app = EHALL_SERVICE_APPS.find((item) => item.id === id)
    if (app) launch(app)
  }

  const jwglApp = EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-jwgl')
  const examApp = EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-exam')
  const scoreApp = EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-score')
  const hallApp = EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-home')
  const cardApp = EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-card')
  const miniApps = [
    EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-leave'),
    EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-holiday'),
    EHALL_SERVICE_APPS.find((item) => item.id === 'ehall-secondclass'),
    EHALL_SERVICE_APPS.find((item) => item.id === 'deepseek'),
  ].filter((item): item is ServiceApp => Boolean(item))

  const renderGrid = (apps: ServiceApp[], widthOverride = itemWidth) => (
    <View style={styles.grid}>
      {apps.map((app) => {
        const Icon = app.icon
        return (
          <Pressable
            key={app.id}
            onPress={() => launch(app)}
            style={({ pressed }) => [
              styles.appCard,
              { width: widthOverride, backgroundColor: colors.surface, borderColor: colors.line },
              pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] },
            ]}
          >
            <View style={[styles.appIcon, { backgroundColor: app.bg }]}>
              <Icon size={21} color={app.color} strokeWidth={2.1} />
            </View>
            <Text style={styles.appName} numberOfLines={1}>
              {app.name}
            </Text>
            <Text style={styles.appDesc} numberOfLines={2}>
              {app.desc}
            </Text>
            {app.requiresLogin && (app.category === '图书馆' ? !libraryLogged : !unifiedLogged) ? (
              <View style={[styles.appBadge, { backgroundColor: colors.indigoSoft }]}>
                <Text style={[styles.appBadgeText, { color: colors.indigo }]}>需登录</Text>
              </View>
            ) : null}
          </Pressable>
        )
      })}
    </View>
  )

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 88 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ paddingTop: insets.top + 16 }}>
          <View style={styles.topRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.topEyebrow}>SERVICE HUB</Text>
              <Text style={styles.topTitle}>服务大厅</Text>
            </View>
          </View>

          <View style={styles.body}>
            <Segmented<ServiceTab>
              options={[
                { value: 'ehall', label: '办事大厅', icon: LayoutGrid },
                { value: 'library', label: '图书馆', icon: Library },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === 'library' ? (
              <View>
                {!libraryLogged ? (
                  <Pressable
                    onPress={() => router.push('/library-login')}
                    style={({ pressed }) => [
                      styles.libraryLoginCard,
                      { backgroundColor: colors.surface, borderColor: colors.line },
                      pressed && { opacity: 0.86, transform: [{ scale: 0.99 }] },
                    ]}
                  >
                    <View style={[styles.libraryLoginIcon, { backgroundColor: colors.indigoSoft }]}>
                      <Library size={19} color={colors.indigo} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.libraryLoginTitle}>登录图书馆</Text>
                      <Text style={styles.libraryLoginSub} numberOfLines={2}>
                        使用学校统一身份认证（与一卡通一致）登录一次即可使用全部图书馆应用
                      </Text>
                    </View>
                    <View style={[styles.libraryLoginBtn, { backgroundColor: colors.indigo }]}>
                      <Text style={[styles.libraryLoginBtnText, { color: colors.onAccent }]}>
                        去登录
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>图书馆 · 全部应用</Text>
                  <Text style={styles.sectionCount}>{LIBRARY_APPS.length} 项</Text>
                </View>
                {renderGrid(LIBRARY_APPS)}
              </View>
            ) : (
              <>
                <View style={styles.bentoRow}>
                  <Pressable
                    onPress={() => launchById('ehall-jwgl')}
                    style={({ pressed }) => [
                      styles.bentoMain,
                      pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                    ]}
                  >
                    <LinearGradient
                      colors={colors.hero}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.bentoMainGradient}
                    >
                      <View style={styles.bentoBlob} />
                      <Text style={styles.bentoKicker}>教务服务</Text>
                      <Text style={styles.bentoTitle}>{jwglApp?.name || '教务系统'}</Text>
                      <Text style={styles.bentoSub}>成绩 · 考试 · 课表</Text>
                      <View style={{ flex: 1 }} />
                      <Pressable
                        onPress={(event) => {
                          event.stopPropagation()
                          launchById('ehall-exam')
                        }}
                        style={({ pressed }) => [
                          styles.bentoAction,
                          pressed && { opacity: 0.75 },
                        ]}
                      >
                        <View style={styles.bentoActionIcon}>
                          {examApp ? <examApp.icon size={15} color="#fff" /> : null}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.bentoActionTitle}>考试查询</Text>
                          <Text style={styles.bentoActionSub}>时间与考场</Text>
                        </View>
                        <ChevronRight size={13} color="rgba(255,255,255,0.8)" />
                      </Pressable>
                      <Pressable
                        onPress={(event) => {
                          event.stopPropagation()
                          launchById('ehall-score')
                        }}
                        style={({ pressed }) => [
                          styles.bentoAction,
                          pressed && { opacity: 0.75 },
                        ]}
                      >
                        <View style={styles.bentoActionIcon}>
                          {scoreApp ? <scoreApp.icon size={15} color="#fff" /> : null}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.bentoActionTitle}>学生成绩查询</Text>
                          <Text style={styles.bentoActionSub}>成绩与绩点</Text>
                        </View>
                        <ChevronRight size={13} color="rgba(255,255,255,0.8)" />
                      </Pressable>
                    </LinearGradient>
                  </Pressable>

                  <View style={styles.bentoSide}>
                    <Pressable
                      onPress={() => launchById('ehall-home')}
                      style={({ pressed }) => [
                        styles.bentoSideCard,
                        { backgroundColor: colors.indigoSoft, borderColor: colors.line },
                        pressed && { opacity: 0.82, transform: [{ scale: 0.98 }] },
                      ]}
                    >
                      <View style={[styles.bentoSideIcon, { backgroundColor: colors.surface }]}>
                        {hallApp ? <hallApp.icon size={17} color={colors.indigo} /> : null}
                      </View>
                      <View>
                        <Text style={styles.bentoSideTitle}>办事大厅</Text>
                        <Text style={styles.bentoSideSub}>统一认证入口</Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => launchById('ehall-card')}
                      style={({ pressed }) => [
                        styles.bentoSideCard,
                        { backgroundColor: colors.skySoft, borderColor: colors.line },
                        pressed && { opacity: 0.82, transform: [{ scale: 0.98 }] },
                      ]}
                    >
                      <View style={[styles.bentoSideIcon, { backgroundColor: colors.surface }]}>
                        {cardApp ? <cardApp.icon size={17} color={colors.sky} /> : null}
                      </View>
                      <View>
                        <Text style={styles.bentoSideTitle}>{cardApp?.name || '一卡通'}</Text>
                        <Text style={styles.bentoSideSub}>余额 · 账单</Text>
                      </View>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.miniRow}>
                  {miniApps.map((app) => {
                    const Icon = app.icon
                    return (
                      <Pressable
                        key={app.id}
                        onPress={() => launch(app)}
                        style={({ pressed }) => [
                          styles.miniCard,
                          { backgroundColor: colors.surface, borderColor: colors.line },
                          pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        <View style={[styles.miniIcon, { backgroundColor: app.bg }]}>
                          <Icon size={16} color={app.color} />
                        </View>
                        <Text style={styles.miniLabel} numberOfLines={1}>
                          {app.name}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>

                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>常用入口</Text>
                  <Text style={styles.sectionCount}>{EXTRA_SERVICE_APPS.length} 项</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.extraRow}
                >
                  {EXTRA_SERVICE_APPS.map((app) => {
                    const Icon = app.icon
                    return (
                      <Pressable
                        key={app.id}
                        onPress={() => launch(app)}
                        style={({ pressed }) => [
                          styles.extraChip,
                          { backgroundColor: colors.surface, borderColor: colors.line },
                          pressed && { opacity: 0.78, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        <View style={[styles.extraIcon, { backgroundColor: app.bg }]}>
                          <Icon size={15} color={app.color} />
                        </View>
                        <Text style={styles.extraName} numberOfLines={1}>
                          {app.name}
                        </Text>
                      </Pressable>
                    )
                  })}
                </ScrollView>

                <View
                  style={[
                    styles.collapseCard,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  <Pressable
                    onPress={() => setShowHbeu((v) => !v)}
                    style={styles.collapseHead}
                  >
                    <View style={[styles.collapseIcon, { backgroundColor: colors.surfaceAlt }]}>
                      <LayoutGrid size={16} color={colors.muted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.collapseTitle}>
                        一卡通校园服务（{serviceApps.length}）
                      </Text>
                      <Text style={styles.collapseSub}>卡包 · 账单 · 日程</Text>
                    </View>
                    {appsLoading ? (
                      <ActivityIndicator size="small" color={colors.indigo} />
                    ) : showHbeu ? (
                      <ChevronUp size={17} color={colors.muted} />
                    ) : (
                      <ChevronDown size={17} color={colors.muted} />
                    )}
                  </Pressable>
                  {showHbeu ? (
                    <View style={[styles.collapseBody, { backgroundColor: colors.background }]}>
                      {serviceApps.length ? (
                        renderGrid(serviceApps, embeddedItemWidth)
                      ) : appsLoading ? (
                        <View style={styles.loadingBox}>
                          <ActivityIndicator size="small" color={colors.indigo} />
                          <Text style={styles.loadingText}>正在读取一卡通校园服务应用…</Text>
                        </View>
                      ) : (
                        <View style={styles.emptySmall}>
                          <Text style={styles.emptyText}>暂无一卡通校园服务</Text>
                        </View>
                      )}
                    </View>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.collapseCard,
                    { backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  <Pressable
                    onPress={() => setShowDesktop((v) => !v)}
                    style={styles.collapseHead}
                  >
                    <View style={[styles.collapseIcon, { backgroundColor: colors.surfaceAlt }]}>
                      <Monitor size={16} color={colors.muted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.collapseTitle}>
                        电脑版网站（{DESKTOP_SERVICE_APPS.length}）
                      </Text>
                      <Text style={styles.collapseSub}>其他校内网站 · 手机显示可能不完整</Text>
                    </View>
                    {showDesktop ? (
                      <ChevronUp size={17} color={colors.muted} />
                    ) : (
                      <ChevronDown size={17} color={colors.muted} />
                    )}
                  </Pressable>
                  {showDesktop ? (
                    <View style={[styles.desktopList, { borderTopColor: colors.line }]}>
                      {DESKTOP_SERVICE_APPS.map((app) => {
                        const Icon = app.icon
                        return (
                          <Pressable
                            key={app.id}
                            onPress={() => launch(app)}
                            style={({ pressed }) => [
                              styles.desktopRow,
                              { borderBottomColor: colors.line },
                              pressed && { opacity: 0.7 },
                            ]}
                          >
                            <View style={[styles.desktopRowIcon, { backgroundColor: app.bg }]}>
                              <Icon size={16} color={app.color} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.desktopRowName} numberOfLines={1}>
                                {app.name}
                              </Text>
                              <Text style={styles.desktopRowDesc} numberOfLines={1}>
                                {app.desc}
                              </Text>
                            </View>
                            <View style={[styles.pcBadge, { backgroundColor: colors.surfaceAlt }]}>
                              <Text style={styles.pcBadgeText}>电脑版</Text>
                            </View>
                            <ChevronRight size={15} color={colors.subtle} />
                          </Pressable>
                        )
                      })}
                    </View>
                  ) : null}
                </View>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingBottom: 12,
    },
    topEyebrow: {
      color: colors.muted,
      fontSize: 8.5,
      fontWeight: '800',
      letterSpacing: 2,
      marginBottom: 3,
    },
    topTitle: { color: colors.text, fontSize: 23, fontWeight: '800', letterSpacing: 0.2 },
    topBadge: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { paddingHorizontal: 14 },
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 16,
      marginBottom: 8,
      marginHorizontal: 2,
    },
    sectionTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
    sectionCount: { color: colors.muted, fontSize: 9, fontWeight: '700' },
    bentoRow: { flexDirection: 'row', gap: 9, marginTop: 12, alignItems: 'stretch' },
    bentoMain: {
      flex: 1.16,
      borderRadius: 22,
      overflow: 'hidden',
      shadowColor: colors.shadow,
      shadowOpacity: 0.16,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 4,
    },
    bentoMainGradient: { minHeight: 248, padding: 14, flex: 1 },
    bentoBlob: {
      position: 'absolute',
      width: 140,
      height: 140,
      borderRadius: 70,
      right: -48,
      top: -54,
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    bentoKicker: {
      color: 'rgba(255,255,255,0.68)',
      fontSize: 8.5,
      fontWeight: '800',
      letterSpacing: 0.4,
    },
    bentoTitle: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 3 },
    bentoSub: { color: 'rgba(255,255,255,0.76)', fontSize: 8.5, marginTop: 3 },
    bentoAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 9,
      marginTop: 7,
      borderRadius: 14,
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    bentoActionIcon: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    bentoActionTitle: { color: '#fff', fontSize: 10, fontWeight: '800' },
    bentoActionSub: { color: 'rgba(255,255,255,0.68)', fontSize: 7.5, marginTop: 1 },
    bentoSide: { flex: 0.84, gap: 9 },
    bentoSideCard: {
      flex: 1,
      borderRadius: 19,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 12,
      justifyContent: 'space-between',
      minHeight: 110,
    },
    bentoSideIcon: {
      width: 32,
      height: 32,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bentoSideTitle: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    bentoSideSub: { color: colors.muted, fontSize: 8, marginTop: 2 },
    miniRow: { flexDirection: 'row', gap: 7, marginTop: 9 },
    miniCard: {
      flex: 1,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      paddingVertical: 10,
      paddingHorizontal: 5,
      alignItems: 'center',
      shadowColor: colors.shadow,
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 1,
    },
    miniIcon: {
      width: 29,
      height: 29,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 5,
    },
    miniLabel: { color: colors.text, fontSize: 8, fontWeight: '800' },
    extraRow: { gap: 8, paddingRight: 4 },
    extraChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      height: 36,
      borderRadius: 13,
      borderWidth: StyleSheet.hairlineWidth,
    },
    extraIcon: {
      width: 23,
      height: 23,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    extraName: { color: colors.text, fontSize: 9.5, fontWeight: '800' },
    collapseCard: {
      marginTop: 12,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: 'hidden',
    },
    collapseHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 13,
    },
    collapseIcon: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    collapseTitle: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    collapseSub: { marginTop: 2, color: colors.muted, fontSize: 8.5 },
    collapseBody: { paddingHorizontal: 11, paddingTop: 11, paddingBottom: 9 },
    desktopList: {
      paddingHorizontal: 12,
      paddingBottom: 4,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    desktopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    desktopRowIcon: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    desktopRowName: { color: colors.text, fontSize: 10.5, fontWeight: '700' },
    desktopRowDesc: { marginTop: 2, color: colors.subtle, fontSize: 8.5 },
    pcBadge: {
      paddingHorizontal: 6,
      height: 20,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pcBadgeText: { color: colors.muted, fontSize: 7.5, fontWeight: '700' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
    appCard: {
      alignItems: 'center',
      paddingVertical: 13,
      paddingHorizontal: 6,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      shadowColor: colors.shadow,
      shadowOpacity: 0.04,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 1,
    },
    appIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    appName: {
      marginTop: 7,
      color: colors.text,
      fontSize: 11,
      fontWeight: '800',
      textAlign: 'center',
    },
    appDesc: {
      marginTop: 2,
      color: colors.subtle,
      fontSize: 8,
      lineHeight: 12,
      textAlign: 'center',
    },
    appBadge: {
      marginTop: 5,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    appBadgeText: { fontSize: 7.5, fontWeight: '800' },
    libraryLoginCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      padding: 13,
      marginTop: 12,
      marginBottom: 2,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      shadowColor: colors.shadow,
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 5 },
      elevation: 2,
    },
    libraryLoginIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    libraryLoginTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
    libraryLoginSub: { marginTop: 3, color: colors.muted, fontSize: 8.5, lineHeight: 13 },
    libraryLoginBtn: { paddingHorizontal: 11, height: 30, borderRadius: 10, justifyContent: 'center' },
    libraryLoginBtnText: { fontSize: 9.5, fontWeight: '800' },
    loadingBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 22,
    },
    loadingText: { color: colors.muted, fontSize: 10 },
    emptySmall: { alignItems: 'center', paddingVertical: 16 },
    emptyText: { color: colors.subtle, fontSize: 10.5 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

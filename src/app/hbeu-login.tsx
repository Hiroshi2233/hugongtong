import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ChevronLeft, RefreshCw, ShieldCheck } from 'lucide-react-native'
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  WebView,
  type WebViewMessageEvent,
  type WebViewNavigation,
} from 'react-native-webview'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import {
  parseWebDialog,
  resolveWebDialog,
  WebDialogModal,
  type WebDialogRequest,
} from '../components/AppDialog'
import { EHALL_HOME_URL, ONECARD_SSO_URL } from '../services/hbeu'
import { clearWebViewCacheIfDue } from '../services/webviewCache'
import { LOGIN_SKIPPED_KEY } from '../services/storage'
import type { ThemeColors } from '../theme'

const EHALL_READY_JS = String.raw`(function(){
  function post(msg) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(msg);
        return true;
      }
    } catch (e) {}
    return false;
  }
  function isLoginPath(path) {
    return /^\/(?:login|caslogin|logout|auth)(?:\/|$)/i.test(path || '');
  }
  function checkRemember() {
    try {
      var host = (window.location.hostname || '').toLowerCase();
      if (host.indexOf('authserver.hbeu.edu.cn') === -1 && host.indexOf('ehall.hbeu.edu.cn') === -1) return;
      var box = document.getElementById('rememberMe') ||
        document.querySelector('input[name="rememberMe"]') ||
        document.querySelector('input[type="checkbox"][id*="remember" i]');
      if (box && !box.checked) {
        box.checked = true;
        try { box.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
        try { box.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
      }
    } catch (e) {}
  }
  function check() {
    try {
      checkRemember();
      var host = (window.location.hostname || '').toLowerCase();
      if (host !== 'ehall.hbeu.edu.cn') return;
      var path = window.location.pathname || '';
      if (isLoginPath(path)) return;
      var href = window.location.href || '';
      if (/authserver\.hbeu\.edu\.cn|\/authserver\//i.test(href)) return;
      var ready = document.readyState;
      if (ready === 'loading') return;
      post('hgt-ehall-ready:' + href);
    } catch (e) {}
  }
  setInterval(checkRemember, 700);
  try {
    var originalPush = history.pushState;
    history.pushState = function () {
      originalPush.apply(history, arguments);
      setTimeout(check, 50);
    };
    var originalReplace = history.replaceState;
    history.replaceState = function () {
      originalReplace.apply(history, arguments);
      setTimeout(check, 50);
    };
  } catch (e) {}
  setInterval(check, 600);
  window.addEventListener('load', check);
  document.addEventListener('DOMContentLoaded', check);
  setTimeout(check, 80);
})();true;`

function isEhallLoggedUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.hostname.toLowerCase() !== 'ehall.hbeu.edu.cn') return false
    if (/^\/(?:login|caslogin|logout|auth)(?:\/|$)/i.test(parsed.pathname)) return false
    return true
  } catch {
    return false
  }
}

export default function HbeuLoginScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { ehallLogged, loginEhall } = useUtility()
  const params = useLocalSearchParams<{ next?: string; setup?: string }>()
  const nextOneCard = params.next === 'onecard'
  const setupMode = params.setup === '1'
  const webRef = useRef<WebView<Record<string, unknown>>>(null)
  const handled = useRef(false)
  const [loading, setLoading] = useState(true)
  const [progress, setProgress] = useState(0)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loginKey, setLoginKey] = useState(0)
  const [webDialog, setWebDialog] = useState<WebDialogRequest | null>(null)

  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setLoading(false), 12000)
    return () => clearTimeout(timer)
  }, [loading])

  useEffect(() => {
    if (nextOneCard && ehallLogged && !handled.current) {
      router.replace({
        pathname: '/webview',
        params: { url: ONECARD_SSO_URL, title: '一卡通校园服务', closeOnToken: '1' },
      })
    }
  }, [ehallLogged, nextOneCard])

  const finishEhallLogin = useCallback(async () => {
    if (handled.current) return
    handled.current = true
    setSaving(true)
    setError(null)
    try {
      await loginEhall()
      await AsyncStorage.removeItem(LOGIN_SKIPPED_KEY).catch(() => undefined)
      if (nextOneCard) {
        router.replace({
          pathname: '/webview',
          params: { url: ONECARD_SSO_URL, title: '一卡通校园服务', closeOnToken: '1' },
        })
        return
      }
      setDone(true)
      if (setupMode) {
        setTimeout(() => router.replace('/(tabs)/today'), 550)
        return
      }
      setTimeout(() => {
        if (router.canGoBack()) router.back()
        else router.replace('/(tabs)/today')
      }, 650)
    } catch (err) {
      handled.current = false
      setSaving(false)
      const message =
        err instanceof Error && /[\u4e00-\u9fa5]/.test(err.message)
          ? err.message
          : '无法保存统一认证登录状态，请重试。'
      setError(message)
    }
  }, [loginEhall, nextOneCard, setupMode])

  const skipSetup = useCallback(async () => {
    await AsyncStorage.setItem(LOGIN_SKIPPED_KEY, '1').catch(() => undefined)
    router.replace('/(tabs)/today')
  }, [])

  const onNavigationStateChange = useCallback(
    (nav: WebViewNavigation) => {
      if (done || handled.current) return
      if (!nav.loading && isEhallLoggedUrl(nav.url)) {
        void finishEhallLogin()
      }
    },
    [done, finishEhallLogin],
  )

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const data = event.nativeEvent.data || ''
      const dialog = parseWebDialog(data)
      if (dialog) {
        setWebDialog(dialog)
        return
      }
      if (data.startsWith('hgt-ehall-ready:')) {
        void finishEhallLogin()
      }
    },
    [finishEhallLogin],
  )

  const restartLogin = () => {
    handled.current = false
    setWebDialog(null)
    setError(null)
    setSaving(false)
    setDone(false)
    setProgress(0)
    setLoading(true)
    setLoginKey((n) => n + 1)
  }

  const closeWebDialog = useCallback(
    (confirmed: boolean, value = '') => {
      const current = webDialog
      setWebDialog(null)
      if (current) resolveWebDialog(webRef, current.id, confirmed, value)
    },
    [webDialog],
  )

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        {setupMode ? (
          <View style={styles.iconPlaceholder} />
        ) : (
          <PressableScale onPress={() => router.back()} hitSlop={10} style={styles.iconButton}>
            <ChevronLeft size={21} color={colors.text} />
          </PressableScale>
        )}
        <View style={styles.titleWrap}>
          <Text style={styles.title}>{setupMode ? '登录湖北工程学院办事大厅' : '统一身份认证'}</Text>
          <Text style={styles.subtitle}>湖北工程学院 · 统一身份认证</Text>
        </View>
        {setupMode ? (
          <PressableScale
            onPress={() => void skipSetup()}
            disabled={saving || done}
            hitSlop={8}
            style={[styles.skipButton, (saving || done) && { opacity: 0.4 }]}
          >
            <Text style={styles.skipButtonText}>跳过</Text>
          </PressableScale>
        ) : null}
        <PressableScale onPress={restartLogin} hitSlop={10} style={styles.iconButton}>
          <RefreshCw size={18} color={colors.text} />
        </PressableScale>
      </View>

      <View style={styles.banner}>
        <ShieldCheck size={14} color={colors.indigo} />
        <Text style={styles.bannerText}>
          使用湖北工程学院办事大厅（统一身份认证）账号登录。登录一次后，课表、水电费 / 一卡通、服务大厅会自动使用办事大厅登录态，无需重复登录；电动车充电页需单独导入令牌。账号信息仅保存在本机。
          {setupMode ? ' 暂不登录可点右上角“跳过”，之后在“我的”或对应功能里再登录。' : ''}
        </Text>
      </View>

      {error && !saving && !done ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <PressableScale onPress={restartLogin} style={styles.errorButton}>
            <Text style={styles.errorButtonText}>重试</Text>
          </PressableScale>
        </View>
      ) : null}

      {progress > 0 && progress < 100 ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: `${progress}%` }]} />
        </View>
      ) : null}

      <View style={styles.body}>
        <WebView<Record<string, unknown>>
          key={loginKey}
          ref={webRef}
          source={{ uri: EHALL_HOME_URL }}
          style={styles.web}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          setSupportMultipleWindows={false}
          injectedJavaScriptBeforeContentLoaded={EHALL_READY_JS}
          injectedJavaScript={EHALL_READY_JS}
          onNavigationStateChange={onNavigationStateChange}
          onMessage={onMessage}
          onLoadStart={() => {
            setError(null)
          }}
          onLoadProgress={({ nativeEvent }) => {
            setProgress(nativeEvent.progress * 100)
            if (nativeEvent.progress >= 1) setLoading(false)
          }}
          onLoadEnd={() => {
            setLoading(false)
            webRef.current?.injectJavaScript(EHALL_READY_JS)
            void clearWebViewCacheIfDue(webRef)
          }}
          onError={({ nativeEvent }) => {
            setLoading(false)
            setError(nativeEvent.description || '登录页加载失败，请检查网络')
          }}
          onHttpError={({ nativeEvent }) => {
            if (nativeEvent.statusCode >= 400 && !handled.current) {
              setSaving(false)
              setError(
                `统一认证登录页返回错误（${nativeEvent.statusCode}），请点击“重试”重新登录。`,
              )
            }
          }}
        />
        {loading && !saving ? (
          <View style={styles.loadingPill}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.loadingText}>正在打开办事大厅…</Text>
          </View>
        ) : null}
        {saving || done ? (
          <View style={styles.overlay}>
            <View style={styles.overlayCard}>
              <ActivityIndicator size="large" color={colors.indigo} />
              <Text style={styles.overlayTitle}>
                {done ? '登录成功' : nextOneCard ? '认证成功，正在打开一卡通…' : '正在完成登录…'}
              </Text>
              <Text style={styles.overlayText}>
                {done
                  ? setupMode
                    ? '已登录办事大厅，正在进入并同步课表…'
                    : '已登录办事大厅，正在返回…'
                  : nextOneCard
                    ? '正在通过办事大厅登录态进入一卡通校园服务'
                    : '正在保存办事大厅统一认证登录态'}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
      <WebDialogModal
        request={webDialog}
        onCancel={() => closeWebDialog(false)}
        onConfirm={(value) => closeWebDialog(true, value)}
      />
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingBottom: 10,
    },
    skipButton: {
      height: 30,
      paddingHorizontal: 11,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    skipButtonText: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: 'sans-serif',
      fontWeight: '700',
    },
    iconButton: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    iconPlaceholder: {
      width: 36,
      height: 36,
    },
    titleWrap: { flex: 1, minWidth: 0 },
    title: { color: colors.text, fontSize: 14.5, fontWeight: '800' },
    subtitle: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    banner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginHorizontal: 14,
      marginBottom: 8,
      padding: 10,
      borderRadius: 13,
      backgroundColor: colors.indigoSoft,
    },
    bannerText: { flex: 1, color: colors.indigo, fontSize: 9.5, lineHeight: 15 },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: 14,
      marginBottom: 8,
      padding: 11,
      borderRadius: 13,
      backgroundColor: colors.redSoft,
    },
    errorText: { flex: 1, color: colors.red, fontSize: 10.5, lineHeight: 16 },
    errorButton: {
      paddingHorizontal: 12,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.red,
    },
    errorButtonText: { color: colors.onAccent, fontSize: 10.5, fontWeight: '700' },
    progressTrack: { height: 2.5, backgroundColor: colors.line },
    progressBar: { height: '100%', backgroundColor: colors.indigo },
    body: { flex: 1, backgroundColor: '#FFFFFF' },
    web: { flex: 1, backgroundColor: '#FFFFFF' },
    loadingPill: {
      position: 'absolute',
      top: 12,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 13,
      height: 34,
      borderRadius: 999,
      backgroundColor: colors.surface,
      boxShadow: '0px 4px 12px rgba(46,36,22,0.14)',
    },
    loadingText: { color: colors.muted, fontSize: 10.5, fontWeight: '600' },
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.overlay,
    },
    overlayCard: {
      width: 230,
      alignItems: 'center',
      padding: 22,
      borderRadius: 22,
      backgroundColor: colors.surface,
    },
    overlayTitle: { marginTop: 12, color: colors.text, fontSize: 14, fontWeight: '800' },
    overlayText: {
      marginTop: 5,
      color: colors.muted,
      fontSize: 10,
      fontFamily: 'sans-serif',
      lineHeight: 15,
      textAlign: 'center',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Library,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView, type WebViewNavigation } from 'react-native-webview'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import {
  LIBRARY_LIBSP_BRIDGE_URL,
  LIBRARY_LOGIN_URL,
  LIBRARY_USER_AGENT,
  saveLibraryLogin,
} from '../services/library'

function isLibraryLoggedUrl(url: string): boolean {
  if (!url) return false
  if (/^https?:\/\/(?:i|www|mooc)\.chaoxing\.com/i.test(url)) return true
  if (
    /^https?:\/\/[^/]*\.chaoxing\.com/i.test(url) &&
    !/lsp-s\.chaoxing\.com|passport2?\.chaoxing\.com|login_auth/i.test(url)
  ) {
    return true
  }
  if (/^https?:\/\/[^/]*\.libsp\.com/i.test(url) && !/\/sso\/login/i.test(url)) {
    return true
  }
  return false
}

// Runs inside the libsp pages; reports once jwt/jwtHeader cookies really exist.
const LIBSP_AUTH_PROBE_JS = `(function(){
  try {
    if (!/^https?:\/\/[^/]*\.libsp\.com/i.test(location.href)) return;
    if (window.__hgtLibspProbe) return;
    window.__hgtLibspProbe = 1;
    var tries = 0;
    var report = function(ok) {
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'hgt-libsp-auth', ok: ok }));
      } catch (e) {}
    };
    var readCookie = function(name) {
      var c = document.cookie || '';
      var m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      if (!m || !m[1]) return '';
      try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    };
    var hasAuth = function() {
      try {
        return !!(readCookie('jwt') && readCookie('jwtHeader'));
      } catch (e) { return false; }
    };
    var timer = setInterval(function() {
      tries += 1;
      if (hasAuth()) {
        clearInterval(timer);
        report(true);
      } else if (tries >= 35) {
        clearInterval(timer);
        report(false);
      }
    }, 400);
  } catch (e) {}
})(); true;`

export default function LibraryLoginScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const webRef = useRef<WebView<Record<string, unknown>>>(null)
  const doneRef = useRef(false)
  const chaoxingDoneRef = useRef(false)
  const libspReadyRef = useRef(false)
  const bridgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const libspTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [stage, setStage] = useState<'guide' | 'web'>('guide')
  const [syncNote, setSyncNote] = useState('学校统一身份认证 · 手机版')
  const [loading, setLoading] = useState(true)
  const [canGoBack, setCanGoBack] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    return () => {
      if (bridgeTimerRef.current) clearTimeout(bridgeTimerRef.current)
      if (libspTimerRef.current) clearTimeout(libspTimerRef.current)
    }
  }, [])

  const finish = () => {
    if (doneRef.current) return
    doneRef.current = true
    if (bridgeTimerRef.current) clearTimeout(bridgeTimerRef.current)
    if (libspTimerRef.current) clearTimeout(libspTimerRef.current)
    setSuccess(true)
    void saveLibraryLogin(true).then(() => {
      // Give the WebView a moment to finish persisting libsp cookies before leaving.
      setTimeout(() => {
        if (router.canGoBack()) router.back()
        else router.replace('/(tabs)/services')
      }, 900)
    })
  }

  const armLibspFallback = (ms = 16000) => {
    if (libspTimerRef.current) clearTimeout(libspTimerRef.current)
    libspTimerRef.current = setTimeout(() => finish(), ms)
  }

  const armLibspProbe = () => {
    webRef.current?.injectJavaScript(LIBSP_AUTH_PROBE_JS)
  }

  const onWebMessage = (event: { nativeEvent: { data: string } }) => {
    if (doneRef.current) return
    try {
      const data = JSON.parse(event.nativeEvent.data || '{}') as {
        type?: string
        ok?: boolean
      }
      if (data.type !== 'hgt-libsp-auth' || !data.ok) return
      if (libspReadyRef.current) return
      libspReadyRef.current = true
      if (libspTimerRef.current) clearTimeout(libspTimerRef.current)
      setSyncNote('登录成功，正在保存登录态…')
      libspTimerRef.current = setTimeout(() => finish(), 700)
    } catch {
      /* 忽略非本流程的消息 */
    }
  }

  const onNavigation = (nav: WebViewNavigation) => {
    setCanGoBack(Boolean(nav.canGoBack))
    if (doneRef.current) return
    const navUrl = nav.url || ''
    const onLibsp = /^https?:\/\/[^/]*\.libsp\.com/i.test(navUrl)
    if (!chaoxingDoneRef.current) {
      if (!nav.loading && isLibraryLoggedUrl(navUrl)) {
        chaoxingDoneRef.current = true
        setSyncNote('正在同步图书借阅与推荐账户…')
        if (onLibsp) {
          armLibspFallback(16000)
          armLibspProbe()
        } else {
          bridgeTimerRef.current = setTimeout(() => {
            webRef.current?.injectJavaScript(
              `window.location.href=${JSON.stringify(LIBRARY_LIBSP_BRIDGE_URL)}; true;`,
            )
            armLibspFallback(16000)
          }, 300)
        }
      }
      return
    }
    if (onLibsp && !nav.loading) armLibspProbe()
  }

  const openWeb = () => {
    setError(null)
    setLoading(true)
    setStage('web')
  }

  const statusBarStyle = mode === 'dark' ? 'light' : 'dark'

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={statusBarStyle} />
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.line,
            paddingTop: insets.top + 8,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            if (stage === 'web' && canGoBack && webRef.current && !success) {
              webRef.current.goBack()
              return
            }
            if (stage === 'web' && !success) {
              setStage('guide')
              setCanGoBack(false)
              return
            }
            router.back()
          }}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>登录图书馆</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {success
              ? '登录成功，正在返回…'
              : stage === 'guide'
                ? '使用学校统一身份认证（与一卡通一致）'
                : syncNote}
          </Text>
        </View>
        {stage === 'web' ? (
          <Pressable
            onPress={() => {
              setError(null)
              setLoading(true)
              webRef.current?.reload()
            }}
            hitSlop={10}
            style={styles.iconBtn}
          >
            <RefreshCw size={18} color={colors.text} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.iconBtn}>
          <X size={19} color={colors.text} />
        </Pressable>
      </View>

      {stage === 'guide' ? (
        <ScrollView
          contentContainerStyle={{
            padding: 18,
            paddingBottom: insets.bottom + 30,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.guideCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <View style={[styles.guideIcon, { backgroundColor: colors.indigoSoft }]}>
              <Library size={28} color={colors.indigo} />
            </View>
            <Text style={styles.guideTitle}>湖北工程学院图书馆</Text>
            <Text style={styles.guideDesc}>
              登录一次后，即可在 App 内直接使用电子证、借阅、检索、座位预约、维普等图书馆应用。
            </Text>

            <View style={[styles.step, { backgroundColor: colors.surfaceAlt }]}>
              <View style={[styles.stepNo, { backgroundColor: colors.indigo }]}>
                <Text style={[styles.stepNoText, { color: colors.onAccent }]}>1</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>使用学校统一身份认证登录</Text>
                <Text style={styles.stepDesc}>
                  进入官方手机版认证页，输入学号/工号、密码及验证码；账号密码与一卡通一致。
                </Text>
              </View>
            </View>
            <View style={[styles.step, { backgroundColor: colors.surfaceAlt }]}>
              <View style={[styles.stepNo, { backgroundColor: colors.green }]}>
                <Text style={[styles.stepNoText, { color: colors.onAccent }]}>2</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>登录态仅保存在本机</Text>
                <Text style={styles.stepDesc}>
                  登录由学校官方页面完成，作者不会收集或上传您的账号密码；可随时在“我的”退出。
                </Text>
              </View>
            </View>

            <Pressable
              onPress={openWeb}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: colors.indigo },
                pressed && { opacity: 0.86, transform: [{ scale: 0.99 }] },
              ]}
            >
              <ShieldCheck size={17} color={colors.onAccent} />
              <Text style={[styles.primaryBtnText, { color: colors.onAccent }]}>
                去统一身份认证登录
              </Text>
              <ChevronRight size={16} color={colors.onAccent} style={{ marginLeft: 'auto' }} />
            </Pressable>
          </View>

          <View style={styles.tips}>
            <Text style={styles.tipsText}>
              为什么不用图书馆“读者绑定”页面？该页面依赖微信授权，在微信外无法完成登录；
              因此 App 使用学校统一身份认证完成图书馆单点登录。
            </Text>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.webWrap}>
          <WebView<Record<string, unknown>>
            ref={webRef}
            source={{ uri: LIBRARY_LOGIN_URL }}
            style={{ flex: 1 }}
            originWhitelist={['*']}
            userAgent={LIBRARY_USER_AGENT}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            cacheEnabled={false}
            mixedContentMode="compatibility"
            setSupportMultipleWindows={false}
            injectedJavaScript={LIBSP_AUTH_PROBE_JS}
            onMessage={onWebMessage}
            onLoadStart={() => {
              setLoading(true)
              setError(null)
            }}
            onLoadEnd={() => {
              setLoading(false)
              if (chaoxingDoneRef.current && !doneRef.current) armLibspProbe()
            }}
            onNavigationStateChange={onNavigation}
            onError={() => {
              setLoading(false)
              setError('无法连接统一身份认证服务，请检查网络后重试。')
            }}
          />
          {loading && !success ? (
            <View style={[styles.overlay, { backgroundColor: colors.background }]}>
              <ActivityIndicator size="small" color={colors.indigo} />
              <Text style={[styles.overlayText, { color: colors.muted }]}>
                正在打开手机版统一身份认证…
              </Text>
            </View>
          ) : null}
          {error ? (
            <View style={[styles.overlay, { backgroundColor: colors.background }]}>
              <Text style={[styles.errorText, { color: colors.red }]}>{error}</Text>
              <Pressable
                onPress={() => {
                  setError(null)
                  setLoading(true)
                  webRef.current?.reload()
                }}
                style={[styles.retryBtn, { backgroundColor: colors.indigo }]}
              >
                <Text style={[styles.retryText, { color: colors.onAccent }]}>重新加载</Text>
              </Pressable>
            </View>
          ) : null}
          {success ? (
            <View style={[styles.overlay, { backgroundColor: colors.background }]}>
              <CheckCircle2 size={34} color={colors.green} />
              <Text style={styles.successText}>图书馆登录成功</Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 10,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    title: { color: colors.text, fontSize: 16.5, fontWeight: '800' },
    sub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    guideCard: {
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 18,
      shadowColor: colors.shadow,
      shadowOpacity: 0.07,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
      elevation: 3,
    },
    guideIcon: {
      width: 54,
      height: 54,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginTop: 4,
    },
    guideTitle: {
      marginTop: 12,
      color: colors.text,
      fontSize: 18,
      fontWeight: '800',
      textAlign: 'center',
    },
    guideDesc: {
      marginTop: 7,
      marginBottom: 15,
      color: colors.muted,
      fontSize: 10.5,
      lineHeight: 17,
      textAlign: 'center',
    },
    step: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 11,
      borderRadius: 16,
      marginBottom: 8,
    },
    stepNo: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNoText: { fontSize: 10, fontWeight: '800' },
    stepTitle: { color: colors.text, fontSize: 11, fontWeight: '800' },
    stepDesc: { marginTop: 3, color: colors.muted, fontSize: 9.5, lineHeight: 15 },
    primaryBtn: {
      marginTop: 8,
      height: 48,
      borderRadius: 15,
      paddingHorizontal: 15,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    primaryBtnText: { fontSize: 13, fontWeight: '800' },
    tips: { marginTop: 14, paddingHorizontal: 8 },
    tipsText: { color: colors.subtle, fontSize: 9.5, lineHeight: 16, textAlign: 'center' },
    webWrap: { flex: 1 },
    overlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingHorizontal: 24,
    },
    overlayText: { fontSize: 12 },
    errorText: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
    retryBtn: { marginTop: 4, paddingHorizontal: 18, height: 36, borderRadius: 10, justifyContent: 'center' },
    retryText: { fontSize: 12, fontWeight: '800' },
    successText: { color: colors.text, fontSize: 13, fontWeight: '800' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

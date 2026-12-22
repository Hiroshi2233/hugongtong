import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'

const LAST_CLEAR_KEY = 'hgt.webview.cache.lastClear.v1'
const FORCE_CLEAR_KEY = 'hgt.webview.cache.forceClear.v1'
const CLEAR_INTERVAL_MS = 15 * 24 * 60 * 60 * 1000

interface CacheClearable {
  clearCache: (includeDiskFiles: boolean) => void
}

let clearing = false

/** 手动清理缓存时调用：下次 WebView 加载完成后立即清理网页 HTTP 缓存。 */
export async function requestWebViewCacheClear(): Promise<void> {
  try {
    await AsyncStorage.setItem(FORCE_CLEAR_KEY, '1')
  } catch {
    /* 忽略存储失败 */
  }
}

/** 每半个月在 WebView 加载完成后清理一次网页 HTTP 缓存，避免浏览缓存持续累积。 */
export async function clearWebViewCacheIfDue(ref: {
  current: CacheClearable | null
}): Promise<void> {
  if (clearing || !ref.current) return
  clearing = true
  try {
    const [lastRaw, force] = await Promise.all([
      AsyncStorage.getItem(LAST_CLEAR_KEY),
      AsyncStorage.getItem(FORCE_CLEAR_KEY),
    ])
    const last = Number(lastRaw ?? 0)
    const due =
      force === '1' ||
      !Number.isFinite(last) ||
      Date.now() - last >= CLEAR_INTERVAL_MS
    if (!due || !ref.current) return
    // Android 连同磁盘 HTTP 缓存一起清理（不影响 Cookie / localStorage）；
    // iOS 仅清理内存缓存，避免清掉站点本地存储导致网页退出登录。
    ref.current.clearCache(Platform.OS === 'android')
    await AsyncStorage.setItem(LAST_CLEAR_KEY, String(Date.now()))
    if (force === '1') await AsyncStorage.removeItem(FORCE_CLEAR_KEY)
  } catch {
    /* 清理失败不阻塞页面 */
  } finally {
    clearing = false
  }
}

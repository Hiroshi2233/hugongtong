import * as Application from 'expo-application'
import * as FileSystem from 'expo-file-system/legacy'
import * as IntentLauncher from 'expo-intent-launcher'
import { sha256 } from 'js-sha256'
import { toByteArray } from 'base64-js'
import { Platform } from 'react-native'
import { UPDATE_BASE_URL } from '../config'
import { clearCachedUpdateApks } from './cache'

export interface UpdateManifest {
  versionCode: number
  versionName: string
  apkUrl: string
  sha256: string
  size: number
  notes: string
  force?: boolean
  publishedAt: number
}

export interface UpdateCheckResult {
  currentVersionName: string
  currentVersionCode: number
  latest: UpdateManifest | null
  available: boolean
}

function currentVersionCode(): number {
  const raw = Application.nativeBuildVersion
  const parsed = raw ? Number.parseInt(raw, 10) : NaN
  return Number.isFinite(parsed) ? parsed : 1
}

export function currentAppVersion(): { name: string; code: number } {
  return {
    name: Application.nativeApplicationVersion ?? '1.0.0',
    code: currentVersionCode(),
  }
}

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const current = currentAppVersion()
  if (!UPDATE_BASE_URL) {
    return {
      currentVersionName: current.name,
      currentVersionCode: current.code,
      latest: null,
      available: false,
    }
  }
  const params = new URLSearchParams({
    platform: Platform.OS,
    versionCode: String(current.code),
    package: Application.applicationId ?? '',
    t: String(Date.now()),
  })
  const res = await fetch(`${UPDATE_BASE_URL.replace(/\/$/, '')}/version.json?${params.toString()}`, {
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
  })
  if (!res.ok) throw new Error(`更新服务返回 ${res.status}`)
  const data = (await res.json()) as UpdateManifest & {
    latest?: UpdateManifest | null
  }
  const direct = data as UpdateManifest
  let latest: UpdateManifest | null = null
  if (data.latest) {
    latest = data.latest
  } else if (typeof direct.versionCode === 'number' && typeof direct.apkUrl === 'string') {
    latest = direct
  }
  const available = Boolean(latest && latest.versionCode > current.code)
  return {
    currentVersionName: current.name,
    currentVersionCode: current.code,
    latest: available ? latest : null,
    available,
  }
}

function resolveUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url
  const origin = UPDATE_BASE_URL.match(/^https?:\/\/[^/]+/)?.[0] ?? UPDATE_BASE_URL
  if (url.startsWith('/')) return `${origin}${url}`
  return `${UPDATE_BASE_URL.replace(/\/$/, '')}/${url}`
}

export async function downloadUpdate(
  manifest: UpdateManifest,
  onProgress?: (percent: number) => void,
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error('应用内安装更新仅支持 Android')
  }
  const directory = `${FileSystem.cacheDirectory}updates/`
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true })
  clearCachedUpdateApks()
  const target = `${directory}hugongtong-${manifest.versionCode}.apk`
  const existing = await FileSystem.getInfoAsync(target)
  if (existing.exists) await FileSystem.deleteAsync(existing.uri, { idempotent: true })

  let result: FileSystem.FileSystemDownloadResult | undefined
  try {
    const download = FileSystem.createDownloadResumable(
      resolveUrl(manifest.apkUrl),
      target,
      {},
      (progress) => {
        const total = progress.totalBytesExpectedToWrite
        if (total > 0) {
          onProgress?.(Math.min(99, Math.round((progress.totalBytesWritten / total) * 100)))
        }
      },
    )
    result = await download.downloadAsync()
  } catch (err) {
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined)
    throw err
  }
  if (!result) {
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => undefined)
    throw new Error('更新下载失败')
  }

  onProgress?.(100)
  if (manifest.sha256) {
    const valid = await verifySha256(result.uri, manifest.sha256)
    if (!valid) {
      await FileSystem.deleteAsync(result.uri, { idempotent: true })
      throw new Error('安装包校验失败，请重新下载')
    }
  }
  return result.uri
}

async function verifySha256(fileUri: string, expected: string): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(fileUri)
  if (!info.exists) return false
  const hash = sha256.create()
  const chunkSize = 2 * 1024 * 1024
  let position = 0
  while (position < info.size) {
    const length = Math.min(chunkSize, info.size - position)
    const base64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
      position,
      length,
    })
    hash.update(toByteArray(base64))
    position += length
  }
  return hash.hex().toLowerCase() === expected.toLowerCase()
}

export async function installUpdate(fileUri: string): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('应用内安装更新仅支持 Android')
  }
  const contentUri = await FileSystem.getContentUriAsync(fileUri)
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1,
    extra: {},
  })
}
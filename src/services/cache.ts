import * as FileSystem from 'expo-file-system/legacy'

const CACHE_LIMIT_BYTES = 80 * 1024 * 1024
const CACHE_KEEP_BYTES = 40 * 1024 * 1024
const STALE_AGE_MS = 7 * 24 * 60 * 60 * 1000

interface CachedFile {
  uri: string
  size: number
  modified: number
}

async function readFiles(directory: string): Promise<CachedFile[]> {
  const names = await FileSystem.readDirectoryAsync(directory)
  const files = await Promise.all(
    names.map(async (name) => {
      const uri = `${directory}${name}`
      const info = await FileSystem.getInfoAsync(uri)
      if (!info.exists || info.isDirectory) return null
      return {
        uri,
        size: info.size ?? 0,
        modified: (info.modificationTime ?? 0) * 1000,
      }
    }),
  )
  return files.filter((file): file is CachedFile => Boolean(file))
}

/**
 * 启动时清理更新安装包等可再生成的缓存：过期文件直接删除，
 * 总量超过上限时从最旧的开始删，保留最近一次安装包。
 */
export async function cleanupAppCache(): Promise<void> {
  const root = FileSystem.cacheDirectory
  if (!root) return

  const files: CachedFile[] = []
  try {
    const updates = `${root}updates/`
    const info = await FileSystem.getInfoAsync(updates)
    if (info.exists) files.push(...(await readFiles(updates)))
  } catch {
    /* 缓存目录不存在时无需清理 */
  }

  try {
    const rootFiles = await readFiles(root)
    files.push(
      ...rootFiles.filter((file) => /\.apk$/i.test(file.uri)),
    )
  } catch {
    /* 忽略目录读取失败 */
  }

  const unique = new Map<string, CachedFile>()
  for (const file of files) unique.set(file.uri, file)
  const sorted = [...unique.values()].sort((a, b) => a.modified - b.modified)
  if (!sorted.length) return

  const now = Date.now()
  const removals = new Set<string>()
  let total = sorted.reduce((sum, file) => sum + file.size, 0)

  for (const file of sorted) {
    if (now - file.modified <= STALE_AGE_MS) continue
    removals.add(file.uri)
    total -= file.size
  }

  if (total > CACHE_LIMIT_BYTES) {
    for (const file of sorted) {
      if (total <= CACHE_KEEP_BYTES) break
      if (removals.has(file.uri)) continue
      removals.add(file.uri)
      total -= file.size
    }
  }

  await Promise.all(
    [...removals].map((uri) =>
      FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined),
    ),
  )
}

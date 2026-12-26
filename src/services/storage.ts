import * as SecureStore from 'expo-secure-store'

export const LOGIN_SKIPPED_KEY = 'hgt.login.skipped.v1'

export async function loadJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export async function saveJson(key: string, value: unknown): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, JSON.stringify(value))
  } catch {
    /* 存储失败时不影响当前会话 */
  }
}

export async function removeKey(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key).catch(() => undefined)
}

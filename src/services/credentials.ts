import * as SecureStore from 'expo-secure-store'

const KEY = 'zhike.jwxt.login.v2'

export interface CustomLoginSecrets {
  url: string
  username: string
  password: string
}

export interface JwxtLoginSecrets {
  active: 'custom'
  custom?: CustomLoginSecrets
}

export async function loadJwxtSecrets(): Promise<JwxtLoginSecrets | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<JwxtLoginSecrets> & {
      hbeu?: unknown
    }
    const custom =
      parsed.custom &&
      typeof parsed.custom.url === 'string' &&
      typeof parsed.custom.username === 'string' &&
      typeof parsed.custom.password === 'string'
        ? parsed.custom
        : undefined
    if (!custom) {
      if (parsed.hbeu) await SecureStore.deleteItemAsync(KEY).catch(() => undefined)
      return null
    }
    return { active: 'custom', custom }
  } catch {
    return null
  }
}

export async function saveJwxtSecrets(
  value: JwxtLoginSecrets,
): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(value))
}

export async function clearJwxtSecrets(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined)
}

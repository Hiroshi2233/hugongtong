import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { AppState, Appearance } from 'react-native'
import {
  darkCourseColors,
  getThemePalette,
  lightCourseColors,
  THEME_PALETTES,
  type CourseColor,
  type ThemeColors,
  type ThemeMode,
  type ThemeModeSetting,
  type ThemePalette,
  type ThemePaletteId,
} from '../theme'

const THEME_KEY = 'hgt.theme.v2'
const LEGACY_THEME_KEY = 'zhike.theme.v1'

interface ThemeContextValue {
  mode: ThemeMode
  modeSetting: ThemeModeSetting
  ready: boolean
  paletteId: ThemePaletteId
  palette: ThemePalette
  palettes: ThemePalette[]
  colors: ThemeColors
  courseColors: CourseColor[]
  setPalette: (id: ThemePaletteId) => void
  setModeSetting: (setting: ThemeModeSetting) => void
  setMode: (mode: ThemeMode) => void
  toggle: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [systemScheme, setSystemScheme] = useState<ThemeMode>(() =>
    Appearance.getColorScheme() === 'dark' ? 'dark' : 'light',
  )
  const [modeSetting, setModeSettingState] = useState<ThemeModeSetting>('system')
  const [paletteId, setPaletteIdState] = useState<ThemePaletteId>('fresh')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const readSystemScheme = () => {
      const next: ThemeMode = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light'
      setSystemScheme(next)
    }
    const appearanceSub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme === 'dark' ? 'dark' : 'light')
    })
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') readSystemScheme()
    })
    readSystemScheme()
    return () => {
      appearanceSub.remove()
      appStateSub.remove()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_KEY)
        if (!cancelled && stored) {
          const parsed = JSON.parse(stored) as {
            paletteId?: ThemePaletteId
            modeSetting?: ThemeModeSetting
          }
          if (parsed.modeSetting === 'system' || parsed.modeSetting === 'light' || parsed.modeSetting === 'dark') {
            setModeSettingState(parsed.modeSetting)
          }
          if (THEME_PALETTES.some((item) => item.id === parsed.paletteId)) {
            setPaletteIdState(parsed.paletteId as ThemePaletteId)
          }
        } else if (!cancelled) {
          const legacy = await AsyncStorage.getItem(LEGACY_THEME_KEY)
          if (!cancelled && (legacy === 'light' || legacy === 'dark')) {
            setModeSettingState(legacy)
          }
        }
      } catch {
        /* 主题读取失败时使用默认主题 */
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const persist = useCallback((nextPalette: ThemePaletteId, nextMode: ThemeModeSetting) => {
    void AsyncStorage.setItem(
      THEME_KEY,
      JSON.stringify({ paletteId: nextPalette, modeSetting: nextMode }),
    ).catch(() => undefined)
  }, [])

  const setPalette = useCallback(
    (id: ThemePaletteId) => {
      if (!THEME_PALETTES.some((item) => item.id === id)) return
      setPaletteIdState(id)
      persist(id, modeSetting)
    },
    [modeSetting, persist],
  )

  const setModeSetting = useCallback(
    (setting: ThemeModeSetting) => {
      setModeSettingState(setting)
      persist(paletteId, setting)
    },
    [paletteId, persist],
  )

  const setMode = useCallback(
    (next: ThemeMode) => {
      setModeSetting(next)
    },
    [setModeSetting],
  )

  const mode: ThemeMode =
    modeSetting === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : modeSetting

  const toggle = useCallback(() => {
    setModeSetting(mode === 'dark' ? 'light' : 'dark')
  }, [mode, setModeSetting])

  const value = useMemo<ThemeContextValue>(() => {
    const palette = getThemePalette(paletteId)
    return {
      mode,
      modeSetting,
      ready,
      paletteId,
      palette,
      palettes: THEME_PALETTES,
      colors: mode === 'dark' ? palette.dark : palette.light,
      courseColors: mode === 'dark' ? darkCourseColors : lightCourseColors,
      setPalette,
      setModeSetting,
      setMode,
      toggle,
    }
  }, [mode, modeSetting, paletteId, ready, setPalette, setMode, setModeSetting, toggle])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used within ThemeProvider')
  return context
}

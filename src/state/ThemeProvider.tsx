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
  ACCENT_OPTIONS,
  DEFAULT_DARK_PALETTE_ID,
  DEFAULT_LIGHT_PALETTE_ID,
  DEFAULT_PALETTE_ID,
  GLASS_LEVELS,
  MOTION_LEVELS,
  RADIUS_LEVELS,
  THEME_PALETTES,
  applyAccent,
  buildGlassTokens,
  darkCourseColors,
  getMotionTokens,
  getRadiusTokens,
  getThemePalette,
  lightCourseColors,
  migratePaletteId,
  type CourseColor,
  type GlassLevel,
  type GlassTokens,
  type MotionLevel,
  type MotionTokens,
  type RadiusLevel,
  type RadiusTokens,
  type ThemeAccentId,
  type ThemeColors,
  type ThemeMode,
  type ThemeModeSetting,
  type ThemePalette,
  type ThemePaletteId,
} from '../theme'

const THEME_KEY = 'hgt.theme.v4'
const PREVIOUS_THEME_KEY = 'hgt.theme.v3'
const LEGACY_THEME_KEY = 'zhike.theme.v1'

interface AppearanceSettings {
  paletteId: ThemePaletteId
  modeSetting: ThemeModeSetting
  accentId: ThemeAccentId
  glassLevel: GlassLevel
  radiusLevel: RadiusLevel
  motionLevel: MotionLevel
  fluidEnabled: boolean
}

const DEFAULT_SETTINGS: AppearanceSettings = {
  paletteId: DEFAULT_PALETTE_ID,
  modeSetting: 'system',
  accentId: 'theme',
  glassLevel: 'balanced',
  radiusLevel: 'round',
  motionLevel: 'standard',
  fluidEnabled: true,
}

interface ThemeContextValue {
  mode: ThemeMode
  modeSetting: ThemeModeSetting
  ready: boolean
  paletteId: ThemePaletteId
  palette: ThemePalette
  palettes: ThemePalette[]
  colors: ThemeColors
  courseColors: CourseColor[]
  glass: GlassTokens
  radius: RadiusTokens
  motion: MotionTokens
  accentId: ThemeAccentId
  accentOptions: typeof ACCENT_OPTIONS
  glassLevel: GlassLevel
  radiusLevel: RadiusLevel
  motionLevel: MotionLevel
  fluidEnabled: boolean
  setPalette: (id: ThemePaletteId) => void
  setModeSetting: (setting: ThemeModeSetting) => void
  setMode: (mode: ThemeMode) => void
  toggle: () => void
  setAccentId: (id: ThemeAccentId) => void
  setGlassLevel: (level: GlassLevel) => void
  setRadiusLevel: (level: RadiusLevel) => void
  setMotionLevel: (level: MotionLevel) => void
  setFluidEnabled: (enabled: boolean) => void
  resetAppearance: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function normalizeSettings(input: Partial<AppearanceSettings> | null | undefined): AppearanceSettings {
  const next: AppearanceSettings = { ...DEFAULT_SETTINGS }
  if (!input || typeof input !== 'object') return next
  const migrated = migratePaletteId(input.paletteId)
  if (migrated) next.paletteId = migrated
  if (input.modeSetting === 'system' || input.modeSetting === 'light' || input.modeSetting === 'dark') {
    next.modeSetting = input.modeSetting
  }
  if (
    input.accentId === 'theme' ||
    ACCENT_OPTIONS.some((item) => item.id === input.accentId)
  ) {
    next.accentId = input.accentId as ThemeAccentId
  }
  if (GLASS_LEVELS.some((item) => item.id === input.glassLevel)) {
    next.glassLevel = input.glassLevel as GlassLevel
  }
  if (RADIUS_LEVELS.some((item) => item.id === input.radiusLevel)) {
    next.radiusLevel = input.radiusLevel as RadiusLevel
  }
  if (MOTION_LEVELS.some((item) => item.id === input.motionLevel)) {
    next.motionLevel = input.motionLevel as MotionLevel
  }
  next.fluidEnabled = true
  if (next.modeSetting === 'light' || next.modeSetting === 'dark') {
    const theme = getThemePalette(next.paletteId)
    if (theme.kind !== next.modeSetting) {
      next.paletteId = next.modeSetting === 'dark' ? DEFAULT_DARK_PALETTE_ID : DEFAULT_LIGHT_PALETTE_ID
    }
  }
  return next
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [systemScheme, setSystemScheme] = useState<ThemeMode>(() =>
    Appearance.getColorScheme() === 'dark' ? 'dark' : 'light',
  )
  const [settings, setSettings] = useState<AppearanceSettings>(DEFAULT_SETTINGS)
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
          setSettings(normalizeSettings(JSON.parse(stored) as Partial<AppearanceSettings>))
        } else if (!cancelled) {
          const previous = await AsyncStorage.getItem(PREVIOUS_THEME_KEY)
          if (previous) {
            const parsed = JSON.parse(previous) as { paletteId?: string; modeSetting?: ThemeModeSetting }
            setSettings(
              normalizeSettings({
                paletteId: DEFAULT_PALETTE_ID,
                modeSetting: parsed.modeSetting ?? 'system',
              }),
            )
          } else {
            const legacy = await AsyncStorage.getItem(LEGACY_THEME_KEY)
            if (!cancelled && (legacy === 'light' || legacy === 'dark')) {
              setSettings(normalizeSettings({ modeSetting: legacy }))
            }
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

  const updateSettings = useCallback((patch: Partial<AppearanceSettings>) => {
    setSettings((prev) => {
      const next = normalizeSettings({ ...prev, ...patch })
      void AsyncStorage.setItem(THEME_KEY, JSON.stringify(next)).catch(() => undefined)
      return next
    })
  }, [])

  const setPalette = useCallback(
    (id: ThemePaletteId) => {
      const theme = THEME_PALETTES.find((item) => item.id === id)
      if (!theme) return
      updateSettings({ paletteId: id, modeSetting: theme.kind })
    },
    [updateSettings],
  )

  const setModeSetting = useCallback(
    (setting: ThemeModeSetting) => {
      updateSettings((() => {
        if (setting === 'system') return { modeSetting: 'system' }
        const current = getThemePalette(settings.paletteId)
        const fallbackId =
          setting === 'dark' ? DEFAULT_DARK_PALETTE_ID : DEFAULT_LIGHT_PALETTE_ID
        return {
          modeSetting: setting,
          paletteId: current.kind === setting ? current.id : fallbackId,
        }
      })())
    },
    [settings.paletteId, updateSettings],
  )

  const setMode = useCallback(
    (next: ThemeMode) => {
      setModeSetting(next)
    },
    [setModeSetting],
  )

  const effectiveMode: ThemeMode =
    settings.modeSetting === 'system' ? systemScheme : settings.modeSetting

  const storedTheme = getThemePalette(settings.paletteId)
  const effectiveTheme =
    storedTheme.kind === effectiveMode
      ? storedTheme
      : getThemePalette(
          effectiveMode === 'dark' ? DEFAULT_DARK_PALETTE_ID : DEFAULT_LIGHT_PALETTE_ID,
        )

  const toggle = useCallback(() => {
    setModeSetting(effectiveMode === 'dark' ? 'light' : 'dark')
  }, [effectiveMode, setModeSetting])

  const setAccentId = useCallback(
    (id: ThemeAccentId) => updateSettings({ accentId: id }),
    [updateSettings],
  )
  const setGlassLevel = useCallback(
    (level: GlassLevel) => updateSettings({ glassLevel: level }),
    [updateSettings],
  )
  const setRadiusLevel = useCallback(
    (level: RadiusLevel) => updateSettings({ radiusLevel: level }),
    [updateSettings],
  )
  const setMotionLevel = useCallback(
    (level: MotionLevel) => updateSettings({ motionLevel: level }),
    [updateSettings],
  )
  const setFluidEnabled = useCallback(
    (enabled: boolean) => updateSettings({ fluidEnabled: enabled }),
    [updateSettings],
  )
  const resetAppearance = useCallback(() => {
    const next = normalizeSettings(DEFAULT_SETTINGS)
    setSettings(next)
    void AsyncStorage.setItem(THEME_KEY, JSON.stringify(next)).catch(() => undefined)
  }, [])

  const value = useMemo<ThemeContextValue>(() => {
    const glass = buildGlassTokens(settings.glassLevel, effectiveMode, effectiveTheme.colors)
    const radius = getRadiusTokens(settings.radiusLevel)
    const motion = getMotionTokens(settings.motionLevel, settings.fluidEnabled)
    const accented = applyAccent(
      effectiveTheme.colors,
      settings.accentId,
      effectiveTheme,
      effectiveMode,
    )
    const colors: ThemeColors = {
      ...accented,
      ...(settings.accentId !== 'theme'
        ? { sky: accented.indigo, skySoft: accented.indigoSoft }
        : null),
      glass: glass.surface,
      glassStrong: glass.strong,
      glassBorder: glass.border,
      glassHighlight: glass.highlight,
      navBg: glass.navBg,
      navBorder: glass.navBorder,
    }
    return {
      mode: effectiveMode,
      modeSetting: settings.modeSetting,
      ready,
      paletteId: effectiveTheme.id,
      palette: effectiveTheme,
      palettes: THEME_PALETTES,
      colors,
      courseColors: effectiveMode === 'dark' ? darkCourseColors : lightCourseColors,
      glass,
      radius,
      motion,
      accentId: settings.accentId,
      accentOptions: ACCENT_OPTIONS,
      glassLevel: settings.glassLevel,
      radiusLevel: settings.radiusLevel,
      motionLevel: settings.motionLevel,
      fluidEnabled: settings.fluidEnabled,
      setPalette,
      setModeSetting,
      setMode,
      toggle,
      setAccentId,
      setGlassLevel,
      setRadiusLevel,
      setMotionLevel,
      setFluidEnabled,
      resetAppearance,
    }
  }, [
    effectiveMode,
    effectiveTheme,
    ready,
    resetAppearance,
    setAccentId,
    setFluidEnabled,
    setGlassLevel,
    setMode,
    setModeSetting,
    setMotionLevel,
    setPalette,
    setRadiusLevel,
    settings.accentId,
    settings.fluidEnabled,
    settings.glassLevel,
    settings.modeSetting,
    settings.motionLevel,
    settings.radiusLevel,
    toggle,
  ])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used within ThemeProvider')
  return context
}

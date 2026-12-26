export type ThemeMode = 'light' | 'dark'
export type ThemeModeSetting = 'system' | ThemeMode
export type ThemePaletteId = 'paper' | 'paperNight' | 'ocean' | 'inkjade'
export type LegacyThemePaletteId = 'fresh' | 'warm' | 'ink' | 'neon' | 'mist'
export type ThemeAccentId =
  | 'theme'
  | 'teal'
  | 'blue'
  | 'violet'
  | 'pink'
  | 'orange'
  | 'gold'
  | 'cyan'
  | 'slate'
export type GlassLevel = 'clear' | 'balanced' | 'frosted'
export type RadiusLevel = 'soft' | 'round' | 'pill'
export type MotionLevel = 'light' | 'standard' | 'bouncy'

export interface ThemeColors {
  background: string
  canvas: [string, string, string]
  surface: string
  surfaceAlt: string
  text: string
  muted: string
  subtle: string
  line: string
  indigo: string
  indigoSoft: string
  green: string
  greenSoft: string
  amber: string
  red: string
  redSoft: string
  sky: string
  skySoft: string
  onAccent: string
  overlay: string
  shadow: string
  todayTint: string
  hero: [string, string, string]
  accent: string
  accentSoft: string
  glass: string
  glassStrong: string
  glassBorder: string
  glassHighlight: string
  navBg: string
  navBorder: string
  glow1: string
  glow2: string
  heroShadow: string
}

export interface CourseColor {
  bg: string
  text: string
  bar: string
}

export interface ThemePalette {
  id: ThemePaletteId
  name: string
  en: string
  tagline: string
  kind: ThemeMode
  defaultAccent: ThemeAccentId
  swatches: string[]
  preview: {
    bg: string
    surface: string
    hero: [string, string, string]
    accent: string
    text: string
  }
  colors: ThemeColors
}

export interface AccentVariant {
  color: string
  soft: string
  on: string
  grad: [string, string]
}

export interface AccentOption {
  id: Exclude<ThemeAccentId, 'theme'>
  name: string
  swatch: string
  light: AccentVariant
  dark: AccentVariant
}

export const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'teal',
    name: '青碧',
    swatch: '#0f8f86',
    light: { color: '#0f8f86', soft: '#dff4f0', on: '#ffffff', grad: ['#13a096', '#0c857e'] },
    dark: { color: '#35c7a8', soft: 'rgba(53,199,168,0.16)', on: '#04140f', grad: ['#35c7a8', '#0f766e'] },
  },
  {
    id: 'blue',
    name: '靛蓝',
    swatch: '#2563eb',
    light: { color: '#2563eb', soft: '#dbeafe', on: '#ffffff', grad: ['#3b82f6', '#2563eb'] },
    dark: { color: '#60a5fa', soft: 'rgba(96,165,250,0.18)', on: '#051426', grad: ['#60a5fa', '#2563eb'] },
  },
  {
    id: 'violet',
    name: '暮紫',
    swatch: '#7c3aed',
    light: { color: '#7c3aed', soft: '#ede9fe', on: '#ffffff', grad: ['#8b5cf6', '#7c3aed'] },
    dark: { color: '#a78bfa', soft: 'rgba(167,139,250,0.18)', on: '#100a24', grad: ['#a78bfa', '#6d28d9'] },
  },
  {
    id: 'pink',
    name: '樱粉',
    swatch: '#c44d86',
    light: { color: '#c44d86', soft: '#fbe4ef', on: '#ffffff', grad: ['#dc7ba0', '#c44d86'] },
    dark: { color: '#f472b6', soft: 'rgba(244,114,182,0.18)', on: '#240915', grad: ['#f472b6', '#be185d'] },
  },
  {
    id: 'orange',
    name: '暖橙',
    swatch: '#b85f2d',
    light: { color: '#b85f2d', soft: '#fde8d4', on: '#fffaf4', grad: ['#e29b3b', '#b85f2d'] },
    dark: { color: '#fb923c', soft: 'rgba(251,146,60,0.18)', on: '#1f0d02', grad: ['#fb923c', '#c2410c'] },
  },
  {
    id: 'gold',
    name: '琥珀',
    swatch: '#ca8a04',
    light: { color: '#b45309', soft: '#fef3c7', on: '#ffffff', grad: ['#d97706', '#b45309'] },
    dark: { color: '#fbbf24', soft: 'rgba(251,191,36,0.18)', on: '#1f1602', grad: ['#fbbf24', '#d97706'] },
  },
  {
    id: 'cyan',
    name: '湖青',
    swatch: '#0e7490',
    light: { color: '#0e7490', soft: '#cffafe', on: '#ffffff', grad: ['#0891b2', '#0e7490'] },
    dark: { color: '#35c7df', soft: 'rgba(53,199,223,0.16)', on: '#051a22', grad: ['#35c7df', '#4b9fe8'] },
  },
  {
    id: 'slate',
    name: '石墨',
    swatch: '#475569',
    light: { color: '#475569', soft: '#e2e8f0', on: '#ffffff', grad: ['#64748b', '#475569'] },
    dark: { color: '#94a3b8', soft: 'rgba(148,163,184,0.18)', on: '#0b1118', grad: ['#94a3b8', '#475569'] },
  },
]

export const GLASS_LEVELS: { id: GlassLevel; name: string }[] = [
  { id: 'clear', name: '通透' },
  { id: 'balanced', name: '均衡' },
  { id: 'frosted', name: '磨砂' },
]

export const RADIUS_LEVELS: { id: RadiusLevel; name: string }[] = [
  { id: 'soft', name: '柔和' },
  { id: 'round', name: '圆润' },
  { id: 'pill', name: '胶囊' },
]

export const MOTION_LEVELS: { id: MotionLevel; name: string }[] = [
  { id: 'light', name: '轻盈' },
  { id: 'standard', name: '标准' },
  { id: 'bouncy', name: 'Q 弹' },
]

export interface GlassTokens {
  level: GlassLevel
  surface: string
  strong: string
  border: string
  highlight: string
  navBg: string
  navBorder: string
}

export interface RadiusTokens {
  level: RadiusLevel
  sm: number
  md: number
  lg: number
  xl: number
  card: number
  sheet: number
  button: number
}

export interface SpringPreset {
  damping: number
  stiffness: number
  mass: number
}

export interface MotionTokens {
  level: MotionLevel
  fluid: boolean
  spring: SpringPreset
  springSoft: SpringPreset
  springSnappy: SpringPreset
  duration: { fast: number; base: number; slow: number }
  close: number
  stagger: number
  pressScale: number
}

const SPRING_PRESETS: Record<
  MotionLevel,
  {
    spring: SpringPreset
    soft: SpringPreset
    snappy: SpringPreset
    durations: { fast: number; base: number; slow: number }
    close: number
    stagger: number
    pressScale: number
  }
> = {
  light: {
    spring: { damping: 22, stiffness: 230, mass: 0.9 },
    soft: { damping: 24, stiffness: 190, mass: 0.95 },
    snappy: { damping: 20, stiffness: 260, mass: 0.9 },
    durations: { fast: 110, base: 190, slow: 280 },
    close: 150,
    stagger: 18,
    pressScale: 0.975,
  },
  standard: {
    spring: { damping: 20, stiffness: 240, mass: 0.9 },
    soft: { damping: 20, stiffness: 220, mass: 0.9 },
    snappy: { damping: 18, stiffness: 260, mass: 0.9 },
    durations: { fast: 140, base: 230, slow: 330 },
    close: 170,
    stagger: 24,
    pressScale: 0.96,
  },
  bouncy: {
    spring: { damping: 17, stiffness: 260, mass: 0.85 },
    soft: { damping: 17, stiffness: 230, mass: 0.85 },
    snappy: { damping: 16, stiffness: 280, mass: 0.85 },
    durations: { fast: 150, base: 250, slow: 350 },
    close: 180,
    stagger: 28,
    pressScale: 0.95,
  },
}

export function getMotionTokens(level: MotionLevel, fluid: boolean): MotionTokens {
  const preset = SPRING_PRESETS[level] ?? SPRING_PRESETS.standard
  return {
    level,
    fluid,
    spring: preset.spring,
    springSoft: preset.soft,
    springSnappy: preset.snappy,
    duration: preset.durations,
    close: preset.close,
    stagger: preset.stagger,
    pressScale: preset.pressScale,
  }
}

const RADIUS_PRESETS: Record<RadiusLevel, Omit<RadiusTokens, 'level'>> = {
  soft: { sm: 8, md: 12, lg: 16, xl: 20, card: 18, sheet: 24, button: 12 },
  round: { sm: 10, md: 14, lg: 18, xl: 22, card: 22, sheet: 30, button: 14 },
  pill: { sm: 12, md: 16, lg: 20, xl: 26, card: 26, sheet: 34, button: 22 },
}

export function getRadiusTokens(level: RadiusLevel): RadiusTokens {
  return { level, ...(RADIUS_PRESETS[level] ?? RADIUS_PRESETS.round) }
}

function parseRgb(value: string): [number, number, number] | null {
  const rgba = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])]
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (!hex) return null
  const num = Number.parseInt(hex[1], 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function withAlpha(value: string, alpha: number): string {
  const rgb = parseRgb(value)
  if (!rgb) return value
  const clamped = Math.max(0, Math.min(1, alpha))
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Number(clamped.toFixed(3))})`
}


export function buildGlassTokens(
  level: GlassLevel,
  kind: ThemeMode,
  colors: ThemeColors,
): GlassTokens {
  const isDark = kind === 'dark'
  const ladder = isDark
    ? { clear: 0.06, balanced: 0.13, frosted: 0.24 }
    : { clear: 0.09, balanced: 0.17, frosted: 0.29 }
  const surfaceAlpha = ladder[level]
  const strongAlpha = Math.min(0.52, surfaceAlpha + 0.10)
  const borderAlpha =
    level === 'clear'
      ? isDark
        ? 0.16
        : 0.56
      : level === 'frosted'
        ? isDark
          ? 0.26
          : 0.76
        : isDark
          ? 0.20
          : 0.66
  const navAlpha = Math.min(0.48, surfaceAlpha + 0.04)
  return {
    level,
    surface: withAlpha(colors.glass, surfaceAlpha),
    strong: withAlpha(colors.glassStrong, strongAlpha),
    border: withAlpha(colors.glassBorder, borderAlpha),
    highlight: withAlpha(
      isDark ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.94)',
      isDark ? 0.24 : 0.86,
    ),
    navBg: withAlpha(colors.navBg, navAlpha),
    navBorder: withAlpha(colors.navBorder, borderAlpha),
  }
}

export function applyAccent(
  colors: ThemeColors,
  accentId: ThemeAccentId,
  palette: ThemePalette,
  kind: ThemeMode,
): ThemeColors {
  if (accentId === 'theme') return colors
  const option =
    ACCENT_OPTIONS.find((item) => item.id === accentId) ??
    ACCENT_OPTIONS.find((item) => item.id === palette.defaultAccent) ??
    ACCENT_OPTIONS[0]
  const variant = kind === 'dark' ? option.dark : option.light
  return {
    ...colors,
    indigo: variant.color,
    indigoSoft: variant.soft,
    sky: variant.color,
    skySoft: variant.soft,
    accent: variant.color,
    accentSoft: variant.soft,
    onAccent: variant.on,
    todayTint: variant.soft,
  }
}

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'paper',
    name: '湖工纸本',
    en: 'Huguang Paper',
    tagline: '默认 · 暖纸墨色 · 浅色',
    kind: 'light',
    defaultAccent: 'teal',
    swatches: ['#F6F2E9', '#2F5D50', '#B66A35', '#23221E'],
    preview: {
      bg: '#F6F2E9',
      surface: '#FFFCF5',
      hero: ['#264D42', '#2F5D50', '#3A6657'],
      accent: '#2F5D50',
      text: '#23221E',
    },
    colors: {
      background: '#F6F2E9',
      canvas: ['#FAF7F0', '#F6F2E9', '#EEE7D9'],
      surface: 'rgba(255,252,245,0.78)',
      surfaceAlt: 'rgba(239,233,220,0.66)',
      text: '#23221E',
      muted: '#6E675B',
      subtle: '#9B9386',
      line: 'rgba(112,98,80,0.18)',
      indigo: '#2F5D50',
      indigoSoft: '#E3ECE6',
      green: '#2F5D50',
      greenSoft: '#E3ECE6',
      amber: '#B66A35',
      red: '#B54B3C',
      redSoft: '#F5E5E1',
      sky: '#5E8179',
      skySoft: '#E7EFEB',
      onAccent: '#F8F4EB',
      overlay: 'rgba(20,30,24,0.36)',
      shadow: '#213A31',
      todayTint: '#E9F0EA',
      hero: ['#264D42', '#2F5D50', '#3A6657'],
      accent: '#2F5D50',
      accentSoft: '#E3ECE6',
      glass: 'rgba(255,252,245,0.58)',
      glassStrong: 'rgba(255,252,245,0.74)',
      glassBorder: 'rgba(255,255,255,0.70)',
      glassHighlight: 'rgba(255,255,255,0.92)',
      navBg: 'rgba(255,252,245,0.62)',
      navBorder: 'rgba(255,255,255,0.76)',
      glow1: 'rgba(47,93,80,0.08)',
      glow2: 'rgba(182,106,53,0.07)',
      heroShadow: 'rgba(32,58,49,0.20)',
    },
  },
  {
    id: 'paperNight',
    name: '夜读纸本',
    en: 'Paper Night',
    tagline: '默认 · 炭纸米白 · 深色',
    kind: 'dark',
    defaultAccent: 'teal',
    swatches: ['#171614', '#23211D', '#8DB8A5', '#F0ECE2'],
    preview: {
      bg: '#171614',
      surface: '#23211D',
      hero: ['#23483E', '#2A5448', '#335E51'],
      accent: '#8DB8A5',
      text: '#F0ECE2',
    },
    colors: {
      background: '#171614',
      canvas: ['#1D1B18', '#171614', '#131210'],
      surface: 'rgba(35,33,29,0.76)',
      surfaceAlt: 'rgba(43,40,34,0.64)',
      text: '#F0ECE2',
      muted: '#B3AB9B',
      subtle: '#80796C',
      line: 'rgba(255,255,255,0.11)',
      indigo: '#8DB8A5',
      indigoSoft: 'rgba(141,184,165,0.16)',
      green: '#8DB8A5',
      greenSoft: 'rgba(141,184,165,0.16)',
      amber: '#D49A5A',
      red: '#DB7A6B',
      redSoft: 'rgba(219,122,107,0.16)',
      sky: '#8AB0A6',
      skySoft: 'rgba(138,176,166,0.16)',
      onAccent: '#10231C',
      overlay: 'rgba(0,0,0,0.50)',
      shadow: '#000000',
      todayTint: 'rgba(141,184,165,0.12)',
      hero: ['#23483E', '#2A5448', '#335E51'],
      accent: '#8DB8A5',
      accentSoft: 'rgba(141,184,165,0.16)',
      glass: 'rgba(35,33,29,0.52)',
      glassStrong: 'rgba(35,33,29,0.72)',
      glassBorder: 'rgba(255,255,255,0.14)',
      glassHighlight: 'rgba(255,255,255,0.20)',
      navBg: 'rgba(35,33,29,0.66)',
      navBorder: 'rgba(255,255,255,0.16)',
      glow1: 'rgba(141,184,165,0.06)',
      glow2: 'rgba(212,154,90,0.06)',
      heroShadow: 'rgba(0,0,0,0.40)',
    },
  },
  {
    id: 'ocean',
    name: '海盐蓝绿',
    en: 'Ocean Mist',
    tagline: '清冷 · 海盐蓝调 · 浅色',
    kind: 'light',
    defaultAccent: 'teal',
    swatches: ['#F1F5F4', '#2F6F7A', '#4E7F94', '#1F2A2C'],
    preview: {
      bg: '#F1F5F4',
      surface: '#FAFDFC',
      hero: ['#2C6470', '#2F6F7A', '#3A7F86'],
      accent: '#2F6F7A',
      text: '#1F2A2C',
    },
    colors: {
      background: '#F1F5F4',
      canvas: ['#F7FAF9', '#F1F5F4', '#E7EFEF'],
      surface: 'rgba(250,253,252,0.78)',
      surfaceAlt: 'rgba(226,238,237,0.66)',
      text: '#1F2A2C',
      muted: '#5F7377',
      subtle: '#93A6A9',
      line: 'rgba(60,96,102,0.18)',
      indigo: '#2F6F7A',
      indigoSoft: '#DFEDEE',
      green: '#2F7A68',
      greenSoft: '#DFEEEA',
      amber: '#B0733A',
      red: '#B54B3C',
      redSoft: '#F5E5E1',
      sky: '#4E7F94',
      skySoft: '#E3EEF3',
      onAccent: '#F7FBFA',
      overlay: 'rgba(18,32,34,0.36)',
      shadow: '#22434A',
      todayTint: '#E7F1F1',
      hero: ['#2C6470', '#2F6F7A', '#3A7F86'],
      accent: '#2F6F7A',
      accentSoft: '#DFEDEE',
      glass: 'rgba(250,253,252,0.58)',
      glassStrong: 'rgba(250,253,252,0.74)',
      glassBorder: 'rgba(255,255,255,0.70)',
      glassHighlight: 'rgba(255,255,255,0.92)',
      navBg: 'rgba(250,253,252,0.62)',
      navBorder: 'rgba(255,255,255,0.76)',
      glow1: 'rgba(47,111,122,0.08)',
      glow2: 'rgba(78,127,148,0.07)',
      heroShadow: 'rgba(32,64,72,0.20)',
    },
  },
  {
    id: 'inkjade',
    name: '墨玉流光',
    en: 'Ink Jade',
    tagline: '深色 · 墨玉青瓷 · 克制冷峻',
    kind: 'dark',
    defaultAccent: 'teal',
    swatches: ['#12181A', '#1C2427', '#86C3B0', '#EDF2F0'],
    preview: {
      bg: '#12181A',
      surface: '#1C2427',
      hero: ['#1E3A38', '#254A45', '#2C5A52'],
      accent: '#86C3B0',
      text: '#EDF2F0',
    },
    colors: {
      background: '#12181A',
      canvas: ['#171E21', '#12181A', '#0E1315'],
      surface: 'rgba(28,36,39,0.76)',
      surfaceAlt: 'rgba(36,46,49,0.64)',
      text: '#EDF2F0',
      muted: '#A9B6B3',
      subtle: '#77857F',
      line: 'rgba(255,255,255,0.11)',
      indigo: '#86C3B0',
      indigoSoft: 'rgba(134,195,176,0.16)',
      green: '#86C3B0',
      greenSoft: 'rgba(134,195,176,0.16)',
      amber: '#D2A25E',
      red: '#DB7A6B',
      redSoft: 'rgba(219,122,107,0.16)',
      sky: '#8AB0AE',
      skySoft: 'rgba(138,176,174,0.16)',
      onAccent: '#0E241E',
      overlay: 'rgba(0,0,0,0.50)',
      shadow: '#000000',
      todayTint: 'rgba(134,195,176,0.12)',
      hero: ['#1E3A38', '#254A45', '#2C5A52'],
      accent: '#86C3B0',
      accentSoft: 'rgba(134,195,176,0.16)',
      glass: 'rgba(28,36,39,0.52)',
      glassStrong: 'rgba(28,36,39,0.72)',
      glassBorder: 'rgba(255,255,255,0.14)',
      glassHighlight: 'rgba(255,255,255,0.20)',
      navBg: 'rgba(28,36,39,0.66)',
      navBorder: 'rgba(255,255,255,0.16)',
      glow1: 'rgba(134,195,176,0.06)',
      glow2: 'rgba(210,162,94,0.06)',
      heroShadow: 'rgba(0,0,0,0.40)',
    },
  },
]

export const DEFAULT_PALETTE_ID: ThemePaletteId = 'paper'
export const DEFAULT_LIGHT_PALETTE_ID: ThemePaletteId = 'paper'
export const DEFAULT_DARK_PALETTE_ID: ThemePaletteId = 'paperNight'

export const LEGACY_PALETTE_MIGRATION: Record<LegacyThemePaletteId, ThemePaletteId> = {
  fresh: 'ocean',
  warm: 'paper',
  ink: 'inkjade',
  neon: 'paperNight',
  mist: 'ocean',
}

export function migratePaletteId(id: string | undefined | null): ThemePaletteId | null {
  if (!id) return null
  if (THEME_PALETTES.some((theme) => theme.id === id)) return id as ThemePaletteId
  if (id in LEGACY_PALETTE_MIGRATION) return LEGACY_PALETTE_MIGRATION[id as LegacyThemePaletteId]
  return null
}

export function getThemePalette(id: ThemePaletteId): ThemePalette {
  return THEME_PALETTES.find((palette) => palette.id === id) ?? THEME_PALETTES[0]
}

export const OCEAN_COLORS: ThemeColors = THEME_PALETTES[0].colors
export const AURORA_COLORS: ThemeColors = THEME_PALETTES.find((item) => item.id === 'inkjade')!.colors

export const lightColors: ThemeColors = OCEAN_COLORS
export const darkColors: ThemeColors = AURORA_COLORS

export const lightCourseColors: CourseColor[] = [
  { bg: '#DCE8E0', text: '#24463C', bar: '#3C6B5B' },
  { bg: '#F0E2D5', text: '#6B3F26', bar: '#B66A35' },
  { bg: '#E4E0EC', text: '#473D60', bar: '#71608F' },
  { bg: '#E7E4D2', text: '#5A5226', bar: '#8E7C38' },
  { bg: '#DDE6E8', text: '#2D4A51', bar: '#507A83' },
  { bg: '#F1DFDE', text: '#6A3633', bar: '#A6574F' },
  { bg: '#E5E8DC', text: '#3F4A34', bar: '#667953' },
  { bg: '#EFE5CF', text: '#634B22', bar: '#A47A37' },
]

export const darkCourseColors: CourseColor[] = [
  { bg: '#25382F', text: '#D8E9DF', bar: '#78A68F' },
  { bg: '#3D2C20', text: '#F0DDD0', bar: '#C68B5E' },
  { bg: '#2F2A3D', text: '#E4DEF1', bar: '#9B87BC' },
  { bg: '#37351F', text: '#ECE7C9', bar: '#B5A55F' },
  { bg: '#24363B', text: '#D8E7EA', bar: '#7CA6AF' },
  { bg: '#3B2828', text: '#EEDBDA', bar: '#C27A71' },
  { bg: '#2C3629', text: '#DEE7D7', bar: '#8EA87A' },
  { bg: '#3B3221', text: '#EDE1C7', bar: '#C29856' },
]

export const colors = lightColors
export const COURSE_COLORS = lightCourseColors

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
}

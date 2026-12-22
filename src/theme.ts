export type ThemeMode = 'light' | 'dark'
export type ThemeModeSetting = 'system' | ThemeMode
export type ThemePaletteId = 'fresh' | 'warm' | 'ink' | 'neon' | 'mist'

export interface ThemeColors {
  background: string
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
}

export interface CourseColor {
  bg: string
  text: string
  bar: string
}

export interface ThemePalette {
  id: ThemePaletteId
  name: string
  tagline: string
  preview: {
    lightBg: string
    lightSurface: string
    lightAccent: string
    darkBg: string
    darkSurface: string
    darkAccent: string
  }
  light: ThemeColors
  dark: ThemeColors
}

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'fresh',
    name: '清新蓝绿',
    tagline: '清爽通透 · 日常默认',
    preview: {
      lightBg: '#f4f7fb',
      lightSurface: '#ffffff',
      lightAccent: '#0d9488',
      darkBg: '#08111c',
      darkSurface: '#111d2c',
      darkAccent: '#2dd4bf',
    },
    light: {
      background: '#f4f7fb',
      surface: '#ffffff',
      surfaceAlt: '#eef4fa',
      text: '#0f172a',
      muted: '#64748b',
      subtle: '#94a3b8',
      line: '#e4edf6',
      indigo: '#2563eb',
      indigoSoft: '#e0ecff',
      green: '#0d9488',
      greenSoft: '#d9f5f0',
      amber: '#d97706',
      red: '#dc2626',
      redSoft: '#fee2e2',
      sky: '#0284c7',
      skySoft: '#e0f2fe',
      onAccent: '#ffffff',
      overlay: 'rgba(9,20,38,0.42)',
      shadow: '#1e3a5f',
      todayTint: '#eff6ff',
      hero: ['#0284c7', '#0891b2', '#0d9488'],
    },
    dark: {
      background: '#08111c',
      surface: '#111d2c',
      surfaceAlt: '#172638',
      text: '#eef6ff',
      muted: '#9db1c8',
      subtle: '#6f879f',
      line: '#1e3145',
      indigo: '#60a5fa',
      indigoSoft: '#173252',
      green: '#2dd4bf',
      greenSoft: '#113d3a',
      amber: '#fbbf24',
      red: '#f87171',
      redSoft: '#3b1f25',
      sky: '#38bdf8',
      skySoft: '#123247',
      onAccent: '#04121f',
      overlay: 'rgba(0,0,0,0.68)',
      shadow: '#000000',
      todayTint: '#0f2133',
      hero: ['#075985', '#0e7490', '#0f766e'],
    },
  },
  {
    id: 'warm',
    name: '暖阳奶油',
    tagline: '奶油底色 · 温暖生活感',
    preview: {
      lightBg: '#fbf5ec',
      lightSurface: '#fffdf8',
      lightAccent: '#c2410c',
      darkBg: '#1b1410',
      darkSurface: '#261c16',
      darkAccent: '#fb923c',
    },
    light: {
      background: '#fbf5ec',
      surface: '#fffdf8',
      surfaceAlt: '#f7eee1',
      text: '#33251b',
      muted: '#8a7565',
      subtle: '#b09c8c',
      line: '#eee2d2',
      indigo: '#c2410c',
      indigoSoft: '#ffedd5',
      green: '#4d7c0f',
      greenSoft: '#ecfccb',
      amber: '#b45309',
      red: '#b91c1c',
      redSoft: '#fee2e2',
      sky: '#b45309',
      skySoft: '#fef3c7',
      onAccent: '#fffaf2',
      overlay: 'rgba(45,28,15,0.44)',
      shadow: '#7c4a25',
      todayTint: '#fdf3e4',
      hero: ['#ea580c', '#f59e0b', '#f97316'],
    },
    dark: {
      background: '#1b1410',
      surface: '#261c16',
      surfaceAlt: '#33261d',
      text: '#fbf1e8',
      muted: '#c4ac99',
      subtle: '#967f6e',
      line: '#3d2e23',
      indigo: '#fb923c',
      indigoSoft: '#4a2c17',
      green: '#a3e635',
      greenSoft: '#2b3a14',
      amber: '#fbbf24',
      red: '#f87171',
      redSoft: '#452022',
      sky: '#fdba74',
      skySoft: '#46301c',
      onAccent: '#1b1410',
      overlay: 'rgba(0,0,0,0.68)',
      shadow: '#000000',
      todayTint: '#2e2219',
      hero: ['#9a3412', '#c2410c', '#d97706'],
    },
  },
  {
    id: 'ink',
    name: '素墨黑白',
    tagline: '黑白墨水 · 钴蓝点睛',
    preview: {
      lightBg: '#f4f4f1',
      lightSurface: '#ffffff',
      lightAccent: '#2447f9',
      darkBg: '#0e0e0d',
      darkSurface: '#181817',
      darkAccent: '#8ea2ff',
    },
    light: {
      background: '#f4f4f1',
      surface: '#ffffff',
      surfaceAlt: '#f1f1ee',
      text: '#151515',
      muted: '#6f6f69',
      subtle: '#a3a39c',
      line: '#e4e4df',
      indigo: '#2447f9',
      indigoSoft: '#eef1ff',
      green: '#171717',
      greenSoft: '#efefec',
      amber: '#5b5b56',
      red: '#c0392b',
      redSoft: '#fbeceb',
      sky: '#2447f9',
      skySoft: '#eef1ff',
      onAccent: '#ffffff',
      overlay: 'rgba(0,0,0,0.45)',
      shadow: '#000000',
      todayTint: '#f0f2fb',
      hero: ['#111111', '#1f1f1f', '#2d2d2d'],
    },
    dark: {
      background: '#0e0e0d',
      surface: '#181817',
      surfaceAlt: '#222220',
      text: '#f5f5f2',
      muted: '#b4b4ad',
      subtle: '#7d7d76',
      line: '#2c2c29',
      indigo: '#8ea2ff',
      indigoSoft: '#232a4d',
      green: '#e7e7e2',
      greenSoft: '#2b2b28',
      amber: '#d4d4cc',
      red: '#ff8a80',
      redSoft: '#3d2220',
      sky: '#8ea2ff',
      skySoft: '#232a4d',
      onAccent: '#0e0e0d',
      overlay: 'rgba(0,0,0,0.7)',
      shadow: '#000000',
      todayTint: '#1b1b19',
      hero: ['#0a0a0a', '#1c1c1b', '#2e2e2b'],
    },
  },
  {
    id: 'neon',
    name: '深空霓虹',
    tagline: '深空底色 · 荧青电蓝',
    preview: {
      lightBg: '#eef4fb',
      lightSurface: '#ffffff',
      lightAccent: '#0284c7',
      darkBg: '#050914',
      darkSurface: '#0d1627',
      darkAccent: '#34d399',
    },
    light: {
      background: '#eef4fb',
      surface: '#ffffff',
      surfaceAlt: '#e7eff8',
      text: '#0b1b2b',
      muted: '#586f86',
      subtle: '#8ba1b6',
      line: '#dbe6f2',
      indigo: '#0284c7',
      indigoSoft: '#dff2ff',
      green: '#059669',
      greenSoft: '#d7f7eb',
      amber: '#d97706',
      red: '#e11d48',
      redSoft: '#ffe4e6',
      sky: '#0ea5e9',
      skySoft: '#e0f2fe',
      onAccent: '#ffffff',
      overlay: 'rgba(4,12,24,0.46)',
      shadow: '#0b2540',
      todayTint: '#e8f3fd',
      hero: ['#0f766e', '#0e7490', '#1d4ed8'],
    },
    dark: {
      background: '#050914',
      surface: '#0d1627',
      surfaceAlt: '#132036',
      text: '#e6f2ff',
      muted: '#8da6c4',
      subtle: '#617b9b',
      line: '#1a2b44',
      indigo: '#38bdf8',
      indigoSoft: '#0c334d',
      green: '#34d399',
      greenSoft: '#0d3d33',
      amber: '#fbbf24',
      red: '#fb7185',
      redSoft: '#451a2b',
      sky: '#38bdf8',
      skySoft: '#0c334d',
      onAccent: '#04121f',
      overlay: 'rgba(0,0,0,0.72)',
      shadow: '#000000',
      todayTint: '#0b1a2c',
      hero: ['#065f46', '#0e7490', '#1e40af'],
    },
  },
  {
    id: 'mist',
    name: '雾紫薄荷',
    tagline: '雾紫柔光 · 薄荷点缀',
    preview: {
      lightBg: '#f7f5fb',
      lightSurface: '#ffffff',
      lightAccent: '#7c3aed',
      darkBg: '#100e1a',
      darkSurface: '#1a1729',
      darkAccent: '#a78bfa',
    },
    light: {
      background: '#f7f5fb',
      surface: '#ffffff',
      surfaceAlt: '#f0eef8',
      text: '#221d33',
      muted: '#766f8c',
      subtle: '#a69fba',
      line: '#e8e4f2',
      indigo: '#7c3aed',
      indigoSoft: '#ede9fe',
      green: '#0d9488',
      greenSoft: '#ccfbf1',
      amber: '#d97706',
      red: '#e11d48',
      redSoft: '#ffe4e6',
      sky: '#0d9488',
      skySoft: '#ccfbf1',
      onAccent: '#ffffff',
      overlay: 'rgba(20,12,40,0.44)',
      shadow: '#3b2b63',
      todayTint: '#f3f0fb',
      hero: ['#6d28d9', '#7c3aed', '#0d9488'],
    },
    dark: {
      background: '#100e1a',
      surface: '#1a1729',
      surfaceAlt: '#242038',
      text: '#f1edff',
      muted: '#ada6c7',
      subtle: '#7d7699',
      line: '#2f2a46',
      indigo: '#a78bfa',
      indigoSoft: '#2d2352',
      green: '#2dd4bf',
      greenSoft: '#123c3b',
      amber: '#fbbf24',
      red: '#fb7185',
      redSoft: '#451a2b',
      sky: '#5eead4',
      skySoft: '#123c3b',
      onAccent: '#100e1a',
      overlay: 'rgba(0,0,0,0.7)',
      shadow: '#000000',
      todayTint: '#1e1a31',
      hero: ['#4c1d95', '#5b21b6', '#0f766e'],
    },
  },
]

export function getThemePalette(id: ThemePaletteId): ThemePalette {
  return THEME_PALETTES.find((palette) => palette.id === id) ?? THEME_PALETTES[0]
}

/** 兼容旧引用：默认清新蓝绿主题 */
export const lightColors: ThemeColors = THEME_PALETTES[0].light
export const darkColors: ThemeColors = THEME_PALETTES[0].dark

export const lightCourseColors: CourseColor[] = [
  { bg: '#eef0ff', text: '#4338ca', bar: '#6366f1' },
  { bg: '#e9fbf3', text: '#047857', bar: '#10b981' },
  { bg: '#fff6ea', text: '#b45309', bar: '#f59e0b' },
  { bg: '#fdeff6', text: '#be185d', bar: '#ec4899' },
  { bg: '#eaf3ff', text: '#1d4ed8', bar: '#3b82f6' },
  { bg: '#f4efff', text: '#6d28d9', bar: '#8b5cf6' },
  { bg: '#fefce8', text: '#a16207', bar: '#eab308' },
  { bg: '#e9faf8', text: '#0f766e', bar: '#14b8a6' },
]

export const darkCourseColors: CourseColor[] = [
  { bg: '#242545', text: '#C7C9FF', bar: '#818CF8' },
  { bg: '#15352C', text: '#7DE3BC', bar: '#34D399' },
  { bg: '#3A2B17', text: '#FCD38D', bar: '#FBBF24' },
  { bg: '#3A1F2B', text: '#F9A8C5', bar: '#F472B6' },
  { bg: '#1B2B45', text: '#A9C7FF', bar: '#60A5FA' },
  { bg: '#2C2347', text: '#CDB6FF', bar: '#A78BFA' },
  { bg: '#333019', text: '#F4DB7A', bar: '#FACC15' },
  { bg: '#173330', text: '#8FE0D6', bar: '#2DD4BF' },
]

/** 亮色主题别名，保留给还未迁移到主题上下文的模块。 */
export const colors = lightColors
export const COURSE_COLORS = lightCourseColors

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
}

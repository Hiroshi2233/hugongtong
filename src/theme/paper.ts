export const PAPER_SPACE = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const

export const PAPER_RADIUS = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 30,
  pill: 999,
} as const

export const PAPER_TYPE = {
  hero: 30,
  display: 28,
  title: 20,
  subtitle: 17,
  card: 16,
  body: 14,
  label: 12,
  caption: 11,
  micro: 10,
} as const

// 内嵌的思源宋体子集：android/app/src/main/assets/fonts/PaperSerif.otf（RN 按 <族名>.otf / <族名>_bold.otf 取字形）。
// 以前写成 Android 通用族名 'serif'，国产 ROM 没有中文衬线字形时会整体回退成系统黑体。
export const PAPER_FONT = {
  display: 'PaperSerif',
  body: 'sans-serif',
  label: 'sans-serif-medium',
  numeric: 'sans-serif-medium',
  mono: 'monospace',
} as const

export const PAPER_SERIF_FONT = PAPER_FONT.display
export const PAPER_BODY_FONT = PAPER_FONT.body
export const PAPER_LABEL_FONT = PAPER_FONT.label
export const PAPER_NUMERIC_FONT = PAPER_FONT.numeric
export interface RichTextStyle {
  bold?: boolean
  italic?: boolean
  size?: number
  color?: string
  link?: string
}

export interface RichTextSpan {
  text: string
  style: RichTextStyle
}

const TOKEN_RE = /\[(\/?)(b|i|size|color|link)(?:=([^\]\n]*))?\]/gi

export function normalizeHexColor(value: string): string | undefined {
  const raw = value.trim()
  if (/^#[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase()
  }
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase()
  return undefined
}

function normalizeLink(value: string): string | undefined {
  const raw = value.trim()
  return /^https?:\/\/[^\s\]]+$/i.test(raw) ? raw : undefined
}

function sameStyle(a: RichTextStyle, b: RichTextStyle): boolean {
  return (
    !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    a.size === b.size &&
    a.color === b.color &&
    a.link === b.link
  )
}

/**
 * 解析公告正文的轻量样式标记：
 * [b]加粗[/b] [i]斜体[/i] [size=18]字号[/size]
 * [color=#e11d48]颜色[/color] [link=https://...]链接文字[/link]
 * 未闭合或不支持的标记按普通文字原样显示。
 */
export function parseRichText(input: string): RichTextSpan[] {
  const text = input ?? ''
  const spans: RichTextSpan[] = []
  const stack: { tag: string; prev: RichTextStyle }[] = []
  let style: RichTextStyle = {}

  const push = (chunk: string) => {
    if (!chunk) return
    const last = spans[spans.length - 1]
    if (last && sameStyle(last.style, style)) {
      last.text += chunk
    } else {
      spans.push({ text: chunk, style: { ...style } })
    }
  }

  let lastIndex = 0
  let match: RegExpExecArray | null
  TOKEN_RE.lastIndex = 0
  while ((match = TOKEN_RE.exec(text))) {
    push(text.slice(lastIndex, match.index))
    const tokenText = match[0]
    lastIndex = match.index + tokenText.length
    const closing = match[1] === '/'
    const tag = match[2].toLowerCase()
    const arg = match[3] ?? ''

    if (!closing) {
      const prev = { ...style }
      let valid = false
      if (tag === 'b') {
        style = { ...style, bold: true }
        valid = true
      } else if (tag === 'i') {
        style = { ...style, italic: true }
        valid = true
      } else if (tag === 'size') {
        const size = Number(arg.trim())
        if (Number.isFinite(size) && size >= 10 && size <= 32) {
          style = { ...style, size: Math.round(size) }
          valid = true
        }
      } else if (tag === 'color') {
        const color = normalizeHexColor(arg)
        if (color) {
          style = { ...style, color }
          valid = true
        }
      } else if (tag === 'link') {
        const link = normalizeLink(arg)
        if (link) {
          style = { ...style, link }
          valid = true
        }
      }
      if (valid) {
        stack.push({ tag, prev })
      } else {
        push(tokenText)
      }
      continue
    }

    let matched = -1
    for (let i = stack.length - 1; i >= 0; i -= 1) {
      if (stack[i].tag === tag) {
        matched = i
        break
      }
    }
    if (matched >= 0) {
      style = { ...stack[matched].prev }
      stack.splice(matched, 1)
    } else {
      push(tokenText)
    }
  }
  push(text.slice(lastIndex))
  return spans.length ? spans : [{ text, style: {} }]
}

type Rgb = { r: number; g: number; b: number }

function parseColor(value?: string | null): { rgb: Rgb; alpha: number } | null {
  if (!value) return null
  const raw = value.trim()
  const hex = normalizeHexColor(raw)
  if (hex) {
    return {
      rgb: {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
      },
      alpha: 1,
    }
  }
  const match = raw.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  )
  if (!match) return null
  const r = Number(match[1])
  const g = Number(match[2])
  const b = Number(match[3])
  const alpha = match[4] === undefined ? 1 : Number(match[4])
  if (![r, g, b, alpha].every((item) => Number.isFinite(item))) return null
  return {
    rgb: {
      r: Math.max(0, Math.min(255, r)),
      g: Math.max(0, Math.min(255, g)),
      b: Math.max(0, Math.min(255, b)),
    },
    alpha: Math.max(0, Math.min(1, alpha)),
  }
}

function linearChannel(value: number): number {
  const channel = value / 255
  return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function luminanceOf(rgb: Rgb): number {
  return (
    0.2126 * linearChannel(rgb.r) +
    0.7152 * linearChannel(rgb.g) +
    0.0722 * linearChannel(rgb.b)
  )
}

function blend(fg: Rgb, base: Rgb, alpha: number): Rgb {
  return {
    r: Math.round(fg.r * alpha + base.r * (1 - alpha)),
    g: Math.round(fg.g * alpha + base.g * (1 - alpha)),
    b: Math.round(fg.b * alpha + base.b * (1 - alpha)),
  }
}

function toHex(rgb: Rgb): string {
  const part = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')
  return `#${part(rgb.r)}${part(rgb.g)}${part(rgb.b)}`
}

/** 相对亮度（0 黑 ~ 1 白）；无法解析时返回 null。 */
export function relativeLuminance(color?: string | null): number | null {
  const parsed = parseColor(color)
  if (!parsed) return null
  return luminanceOf(parsed.rgb)
}

/**
 * 计算 WCAG 对比度（1 ~ 21）。
 * background 支持 rgba：半透明背景会先叠在 base（默认白色）上再计算。
 */
export function contrastRatio(
  foreground?: string | null,
  background?: string | null,
  base?: string | null,
): number {
  const fg = parseColor(foreground)
  const bg = parseColor(background)
  if (!fg || !bg) return 1
  const baseRgb = parseColor(base)?.rgb ?? { r: 255, g: 255, b: 255 }
  const bgRgb = bg.alpha >= 0.999 ? bg.rgb : blend(bg.rgb, baseRgb, bg.alpha)
  const fgRgb = fg.alpha >= 0.999 ? fg.rgb : blend(fg.rgb, bgRgb, fg.alpha)
  const a = luminanceOf(fgRgb)
  const b = luminanceOf(bgRgb)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * 让文字颜色在指定背景上保持可读：
 * - 没填颜色 → 直接用 fallback；
 * - 对比度达标 → 原样返回；
 * - 对比度不足（例如浅色主题里存的深色标题跑到暗色背景上）→ 保持色相，
 *   向白色 / 黑色逐级混合直到达到 minContrast，仍不行则回退 fallback。
 */
export function readableTextColor(
  preferred: string | null | undefined,
  background: string,
  fallback: string,
  minContrast = 4.5,
  base?: string,
): string {
  const parsed = parseColor(preferred)
  if (!parsed) return fallback
  const source = preferred as string
  if (contrastRatio(source, background, base) >= minContrast) return source

  const bg = parseColor(background)
  const baseRgb = parseColor(base)?.rgb ?? { r: 255, g: 255, b: 255 }
  const bgRgb = bg ? (bg.alpha >= 0.999 ? bg.rgb : blend(bg.rgb, baseRgb, bg.alpha)) : baseRgb
  const towardWhite = luminanceOf(bgRgb) < 0.45
  const target: Rgb = towardWhite ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 }
  for (let step = 1; step <= 10; step += 1) {
    const t = step / 10
    const mixed: Rgb = {
      r: parsed.rgb.r + (target.r - parsed.rgb.r) * t,
      g: parsed.rgb.g + (target.g - parsed.rgb.g) * t,
      b: parsed.rgb.b + (target.b - parsed.rgb.b) * t,
    }
    const candidate = toHex(mixed)
    if (contrastRatio(candidate, background, base) >= minContrast) return candidate
  }
  return fallback
}

import { memo, useMemo, type ReactNode } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../state/ThemeProvider'

type Block =
  | { type: 'code'; lang: string; code: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: { indent: number; text: string; index: number }[] }
  | { type: 'quote'; text: string }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; rows: string[][] }

interface Palette {
  text: string
  codeBg: string
  codeText: string
  link: string
  muted: string
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/gi, "'")
}

function normalizeMarkdown(input: string): string {
  const text = String(input || '').replace(/\r\n?/g, '\n')
  if (!/<[a-z][\s\S]*>/i.test(text)) return decodeEntities(text)
  return decodeEntities(
    text
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|article|h[1-6])>/gi, '\n\n')
      .replace(/<(p|div|section|article|h[1-6])[^>]*>/gi, '')
      .replace(/<(strong|b)[^>]*>/gi, '**')
      .replace(/<\/(strong|b)>/gi, '**')
      .replace(/<(em|i)[^>]*>/gi, '*')
      .replace(/<\/(em|i)>/gi, '*')
      .replace(/<code[^>]*>/gi, '`')
      .replace(/<\/code>/gi, '`')
      .replace(/<pre[^>]*>/gi, '\n```\n')
      .replace(/<\/pre>/gi, '\n```\n')
      .replace(/<li[^>]*>/gi, '- ')
      .replace(/<\/li>/gi, '\n')
      .replace(/<\/?(ul|ol|span|table|thead|tbody|tr|td|th|a|font|small|sup|sub)[^>]*>/gi, '')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function parseBlocks(raw: string): Block[] {
  const text = normalizeMarkdown(raw)
  const lines = text.split('\n')
  const blocks: Block[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    const trimmed = line.trim()
    if (!trimmed) {
      index += 1
      continue
    }
    const fence = trimmed.match(/^```(.*)$/)
    if (fence) {
      const lang = fence[1].trim()
      const codeLines: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        codeLines.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') })
      continue
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].trim() })
      index += 1
      continue
    }
    if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' })
      index += 1
      continue
    }
    if (
      trimmed.includes('|') &&
      index + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}/.test(lines[index + 1])
    ) {
      const headers = splitTableRow(trimmed)
      index += 2
      const rows: string[][] = []
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) {
        rows.push(splitTableRow(lines[index]))
        index += 1
      }
      blocks.push({ type: 'table', headers, rows })
      continue
    }
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = []
      while (index < lines.length && /^>\s?/.test(lines[index].trim())) {
        quoteLines.push(lines[index].trim().replace(/^>\s?/, ''))
        index += 1
      }
      blocks.push({ type: 'quote', text: quoteLines.join('\n') })
      continue
    }
    const listMatch = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
    if (listMatch) {
      const ordered = /\d/.test(listMatch[2])
      const items: { indent: number; text: string; index: number }[] = []
      let itemIndex = 1
      while (index < lines.length) {
        const match = lines[index].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
        if (match) {
          if (/\d/.test(match[2]) !== ordered) break
          items.push({
            indent: Math.floor(match[1].replace(/\t/g, '  ').length / 2),
            text: match[3],
            index: itemIndex,
          })
          itemIndex += 1
          index += 1
          continue
        }
        if (
          lines[index].trim() === '' &&
          index + 1 < lines.length &&
          /^(\s*)([-*+]|\d+[.)])\s+/.test(lines[index + 1])
        ) {
          index += 1
          continue
        }
        break
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }
    const paragraphLines = [trimmed]
    index += 1
    while (index < lines.length) {
      const nextTrimmed = lines[index].trim()
      if (!nextTrimmed) break
      if (
        /^```/.test(nextTrimmed) ||
        /^#{1,6}\s/.test(nextTrimmed) ||
        /^>\s?/.test(nextTrimmed) ||
        /^(\*{3,}|-{3,}|_{3,})$/.test(nextTrimmed) ||
        /^(\s*)([-*+]|\d+[.)])\s+/.test(lines[index])
      ) {
        break
      }
      paragraphLines.push(nextTrimmed)
      index += 1
    }
    blocks.push({ type: 'paragraph', text: paragraphLines.join('\n') })
  }
  return blocks
}

function openLink(url: string) {
  if (!/^https?:\/\//i.test(url)) return
  void Linking.openURL(url).catch(() => undefined)
}

function renderInline(
  text: string,
  keyPrefix: string,
  palette: Palette,
): ReactNode[] {
  const nodes: ReactNode[] = []
  let index = 0
  let key = 0
  const push = (node: ReactNode) => {
    nodes.push(node)
    key += 1
  }
  while (index < text.length) {
    const rest = text.slice(index)
    if (rest.startsWith('**') || rest.startsWith('__')) {
      const marker = rest.startsWith('**') ? '**' : '__'
      const end = text.indexOf(marker, index + marker.length)
      if (end > index + marker.length) {
        push(
          <Text key={`${keyPrefix}b${key}`} style={{ color: palette.text, fontWeight: '700' }}>
            {renderInline(text.slice(index + marker.length, end), `${keyPrefix}b${key}_`, palette)}
          </Text>,
        )
        index = end + marker.length
        continue
      }
    }
    if (rest.startsWith('~~')) {
      const end = text.indexOf('~~', index + 2)
      if (end > index + 2) {
        push(
          <Text
            key={`${keyPrefix}s${key}`}
            style={{ color: palette.muted, textDecorationLine: 'line-through' }}
          >
            {renderInline(text.slice(index + 2, end), `${keyPrefix}s${key}_`, palette)}
          </Text>,
        )
        index = end + 2
        continue
      }
    }
    if (text[index] === '`') {
      const end = text.indexOf('`', index + 1)
      if (end > index) {
        push(
          <Text
            key={`${keyPrefix}c${key}`}
            style={{
              color: palette.codeText,
              backgroundColor: palette.codeBg,
              fontFamily: 'monospace',
              fontSize: 13,
            }}
          >
            {` ${text.slice(index + 1, end)} `}
          </Text>,
        )
        index = end + 1
        continue
      }
    }
    if (rest.startsWith('![')) {
      const imageMatch = rest.match(/^!\[([^\]]*)\]\(([^)]+)\)/)
      if (imageMatch) {
        const label = imageMatch[1] || '图片'
        const url = imageMatch[2]
        push(
          <Text
            key={`${keyPrefix}img${key}`}
            style={{ color: palette.link, textDecorationLine: 'underline' }}
            onPress={() => openLink(url)}
          >
            {`[图片] ${label}`}
          </Text>,
        )
        index += imageMatch[0].length
        continue
      }
    }
    if (text[index] === '[') {
      const linkMatch = rest.match(/^\[([^\]]+)\]\(([^)]+)\)/)
      if (linkMatch) {
        const url = linkMatch[2]
        push(
          <Text
            key={`${keyPrefix}l${key}`}
            style={{ color: palette.link, textDecorationLine: 'underline' }}
            onPress={() => openLink(url)}
          >
            {linkMatch[1]}
          </Text>,
        )
        index += linkMatch[0].length
        continue
      }
    }
    if (rest.startsWith('http://') || rest.startsWith('https://')) {
      const urlMatch = rest.match(/^https?:\/\/[^\s)）\]}>]+/)
      if (urlMatch) {
        push(
          <Text
            key={`${keyPrefix}u${key}`}
            style={{ color: palette.link, textDecorationLine: 'underline' }}
            onPress={() => openLink(urlMatch[0])}
          >
            {urlMatch[0]}
          </Text>,
        )
        index += urlMatch[0].length
        continue
      }
    }
    if (
      (text[index] === '*' || text[index] === '_') &&
      text[index + 1] &&
      text[index + 1] !== ' '
    ) {
      const marker = text[index]
      const end = text.indexOf(marker, index + 1)
      if (end > index + 1 && text[end - 1] !== ' ') {
        push(
          <Text
            key={`${keyPrefix}i${key}`}
            style={{ color: palette.text, fontStyle: 'italic' }}
          >
            {renderInline(text.slice(index + 1, end), `${keyPrefix}i${key}_`, palette)}
          </Text>,
        )
        index = end + 1
        continue
      }
    }
    let next = index + 1
    while (next < text.length) {
      const ch = text[next]
      if (
        ch === '*' ||
        ch === '_' ||
        ch === '`' ||
        ch === '[' ||
        ch === '!' ||
        text.startsWith('http://', next) ||
        text.startsWith('https://', next)
      ) {
        break
      }
      next += 1
    }
    push(
      <Text key={`${keyPrefix}t${key}`} style={{ color: palette.text }}>
        {text.slice(index, next)}
      </Text>,
    )
    index = next
  }
  return nodes
}

export const AiMarkdown = memo(function AiMarkdown({ content }: { content: string }) {
  const { colors } = useTheme()
  const blocks = useMemo(() => parseBlocks(content), [content])
  const palette: Palette = useMemo(
    () => ({
      text: colors.text,
      codeBg: colors.surfaceAlt,
      codeText: colors.text,
      link: colors.indigo,
      muted: colors.muted,
    }),
    [colors],
  )

  if (!content.trim()) return null

  return (
    <View style={styles.root}>
      {blocks.map((block, blockIndex) => {
        const prefix = `b${blockIndex}_`
        if (block.type === 'code') {
          return (
            <View
              key={`${prefix}code`}
              style={[styles.codeWrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
            >
              <Text style={[styles.codeLang, { color: colors.muted }]}>
                {block.lang || 'code'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text selectable style={[styles.codeText, { color: colors.text }]}>
                  {block.code}
                </Text>
              </ScrollView>
            </View>
          )
        }
        if (block.type === 'heading') {
          const fontSize =
            block.level <= 1 ? 19 : block.level === 2 ? 17 : block.level === 3 ? 15.5 : 14.5
          return (
            <Text
              key={`${prefix}h`}
              selectable
              style={[
                styles.heading,
                { color: colors.text, fontSize, marginTop: blockIndex === 0 ? 0 : 8 },
              ]}
            >
              {renderInline(block.text, `${prefix}h_`, palette)}
            </Text>
          )
        }
        if (block.type === 'paragraph') {
          return (
            <Text
              key={`${prefix}p`}
              selectable
              style={[styles.paragraph, { color: colors.text }]}
            >
              {renderInline(block.text, `${prefix}p_`, palette)}
            </Text>
          )
        }
        if (block.type === 'list') {
          return (
            <View key={`${prefix}list`} style={styles.list}>
              {block.items.map((item) => (
                <View
                  key={`${prefix}li${item.index}`}
                  style={[styles.listRow, { marginLeft: item.indent * 14 }]}
                >
                  <Text style={[styles.listMarker, { color: palette.muted }]}>
                    {block.ordered ? `${item.index}.` : '•'}
                  </Text>
                  <Text selectable style={[styles.listText, { color: colors.text }]}>
                    {renderInline(item.text, `${prefix}li${item.index}_`, palette)}
                  </Text>
                </View>
              ))}
            </View>
          )
        }
        if (block.type === 'quote') {
          return (
            <View
              key={`${prefix}quote`}
              style={[
                styles.quote,
                { borderLeftColor: colors.indigo, backgroundColor: colors.surfaceAlt },
              ]}
            >
              <Text selectable style={[styles.paragraph, { color: colors.muted }]}>
                {renderInline(block.text, `${prefix}q_`, palette)}
              </Text>
            </View>
          )
        }
        if (block.type === 'hr') {
          return (
            <View
              key={`${prefix}hr`}
              style={[styles.hr, { backgroundColor: colors.line }]}
            />
          )
        }
        const columnCount = Math.max(
          block.headers.length,
          ...block.rows.map((row) => row.length),
          1,
        )
        return (
          <ScrollView
            key={`${prefix}table`}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.tableWrap, { borderColor: colors.line }]}
          >
            <View>
              <View style={[styles.tableRow, { backgroundColor: colors.surfaceAlt }]}>
                {Array.from({ length: columnCount }).map((_, cellIndex) => (
                  <View
                    key={`${prefix}th${cellIndex}`}
                    style={[styles.tableCell, { borderColor: colors.line }]}
                  >
                    <Text style={[styles.tableHeaderText, { color: colors.text }]}>
                      {renderInline(
                        block.headers[cellIndex] || '',
                        `${prefix}th${cellIndex}_`,
                        palette,
                      )}
                    </Text>
                  </View>
                ))}
              </View>
              {block.rows.map((row, rowIndex) => (
                <View
                  key={`${prefix}tr${rowIndex}`}
                  style={[styles.tableRow, { borderTopColor: colors.line, borderTopWidth: 1 }]}
                >
                  {Array.from({ length: columnCount }).map((_, cellIndex) => (
                    <View
                      key={`${prefix}td${rowIndex}_${cellIndex}`}
                      style={[styles.tableCell, { borderColor: colors.line }]}
                    >
                      <Text selectable style={[styles.tableCellText, { color: colors.text }]}>
                        {renderInline(
                          row[cellIndex] || '',
                          `${prefix}td${rowIndex}_${cellIndex}_`,
                          palette,
                        )}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        )
      })}
    </View>
  )
})

const styles = StyleSheet.create({
  root: { gap: 7 },
  paragraph: { fontSize: 14.5, lineHeight: 22 },
  heading: { fontWeight: '800', lineHeight: 24 },
  list: { gap: 4 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  listMarker: { fontSize: 14, lineHeight: 22, minWidth: 15 },
  listText: { flex: 1, fontSize: 14.5, lineHeight: 22 },
  quote: {
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  hr: { height: 1, marginVertical: 4 },
  codeWrap: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  codeLang: { fontSize: 10, fontWeight: '700', marginBottom: 4 },
  codeText: { fontFamily: 'monospace', fontSize: 12.5, lineHeight: 18 },
  tableWrap: { borderWidth: 1, borderRadius: 10 },
  tableRow: { flexDirection: 'row' },
  tableCell: {
    minWidth: 96,
    maxWidth: 220,
    paddingHorizontal: 9,
    paddingVertical: 7,
    justifyContent: 'center',
  },
  tableHeaderText: { fontSize: 12.5, fontWeight: '700' },
  tableCellText: { fontSize: 12.5, lineHeight: 18 },
})

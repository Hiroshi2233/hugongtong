import { useEffect, useMemo, useRef, useState } from 'react'
import { PressableScale } from './PressableScale'
import * as Clipboard from 'expo-clipboard'
import {
  ArrowRight,
  BellOff,
  Copy,
  ExternalLink,
  Globe,
  Megaphone,
  MessageSquareText,
  X,
} from 'lucide-react-native'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import type { Announcement, AnnouncementAction } from '../services/announcement'
import {
  PAPER_BODY_FONT,
  PAPER_LABEL_FONT,
  PAPER_RADIUS,
  PAPER_SERIF_FONT,
} from '../theme/paper'
import { parseRichText, readableTextColor } from '../utils/richText'

function formatDate(timestamp: number): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function actionIcon(type: AnnouncementAction['type']) {
  switch (type) {
    case 'external':
      return ExternalLink
    case 'route':
      return ArrowRight
    case 'copy':
      return Copy
    case 'toast':
      return MessageSquareText
    default:
      return Globe
  }
}

export function AnnouncementModal({
  announcement,
  onClose,
  onAction,
  onInlineLink,
  preview,
  adminClose,
}: {
  announcement: Announcement
  onClose: (mute: boolean) => void
  onAction?: (action: AnnouncementAction) => void
  onInlineLink?: (url: string) => void
  preview?: boolean
  adminClose?: boolean
}) {
  const { colors } = useTheme()
  const styles = useMemo(() => createStyles(colors), [colors])
  const actions = announcement.actions.filter(
    (action) => action.enabled && action.label.trim().length > 0,
  )
  const spans = useMemo(() => parseRichText(announcement.content), [announcement.content])
  const dateText = formatDate(announcement.publishedAt)
  const showCloseIcon = announcement.showCloseIcon !== false
  const showConfirmButton = announcement.showConfirmButton !== false
  const showFoot = showConfirmButton || announcement.allowNever
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    }
  }, [])

  const showNotice = (message: string) => {
    setNotice(message)
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null
      setNotice(null)
    }, 2400)
  }

  const handleActionPress = (action: AnnouncementAction) => {
    if (action.type === 'toast') {
      showNotice(action.value)
      return
    }
    if (action.type === 'copy') {
      if (preview) {
        showNotice(`复制内容：${action.value}`)
        return
      }
      void Clipboard.setStringAsync(action.value)
        .then(() => showNotice(`已复制“${action.label}”`))
        .catch(() => showNotice('复制失败'))
      return
    }
    if (preview) {
      showNotice(`预览动作：${action.label} → ${action.value}`)
      return
    }
    onAction?.(action)
  }

  const handleLinkPress = (url: string) => {
    if (preview) {
      showNotice(`预览链接：${url}`)
      return
    }
    onInlineLink?.(url)
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => onClose(false)}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.background, borderColor: colors.line },
          ]}
        >
          <View style={styles.head}>
            <View style={[styles.icon, { backgroundColor: colors.indigoSoft }]}>
              <Megaphone size={21} color={colors.indigo} />
            </View>
            <View style={styles.headText}>
              <Text style={[styles.eyebrow, { color: colors.indigo }]}>
                {preview ? '公告预览' : `湖工通公告${dateText ? ` · ${dateText}` : ''}`}
              </Text>
              <Text
                style={[
                  styles.title,
                  {
                    color: readableTextColor(
                      announcement.titleColor,
                      colors.background,
                      colors.text,
                      4.5,
                    ),
                    fontSize: announcement.titleSize || 17,
                    fontFamily: PAPER_SERIF_FONT,
                    lineHeight: Math.round((announcement.titleSize || 17) * 1.35),
                    fontWeight: announcement.titleBold === false ? '600' : '800',
                    fontStyle: announcement.titleItalic ? 'italic' : 'normal',
                  },
                ]}
                numberOfLines={3}
              >
                {announcement.title || '（未填写标题）'}
              </Text>
            </View>
            {showCloseIcon ? (
              <PressableScale
                onPress={() => onClose(false)}
                hitSlop={8}
                style={[styles.close, { backgroundColor: colors.surfaceAlt }]}
              >
                <X size={17} color={colors.muted} />
              </PressableScale>
            ) : null}
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={{ paddingBottom: 4 }}
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.content, { color: colors.text }]}>
              {spans.map((span, index) => {
                const spanStyle: {
                  fontWeight?: '800'
                  fontStyle?: 'italic'
                  fontSize?: number
                  lineHeight?: number
                  color?: string
                  textDecorationLine?: 'underline'
                } = {}
                if (span.style.bold) spanStyle.fontWeight = '800'
                if (span.style.italic) spanStyle.fontStyle = 'italic'
                if (span.style.size) {
                  spanStyle.fontSize = span.style.size
                  spanStyle.lineHeight = Math.round(span.style.size * 1.55)
                }
                if (span.style.color) {
                  spanStyle.color = readableTextColor(
                    span.style.color,
                    colors.background,
                    colors.text,
                    4.5,
                  )
                }
                if (span.style.link) {
                  spanStyle.color =
                    spanStyle.color ??
                    readableTextColor(colors.indigo, colors.background, colors.text, 3)
                  spanStyle.textDecorationLine = 'underline'
                }
                return (
                  <Text
                    key={`${index}-${span.text.length}`}
                    style={spanStyle}
                    suppressHighlighting
                    onPress={
                      span.style.link && (onInlineLink || preview)
                        ? () => handleLinkPress(span.style.link as string)
                        : undefined
                    }
                  >
                    {span.text}
                  </Text>
                )
              })}
            </Text>
          </ScrollView>

          {actions.length > 0 ? (
            <View style={styles.actions}>
              {actions.map((action) => {
                const Icon = actionIcon(action.type)
                return (
                  <PressableScale
                    key={action.id}
                    onPress={() => handleActionPress(action)}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: colors.line,
                      },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <View
                      style={[
                        styles.actionIcon,
                        { backgroundColor: colors.indigoSoft },
                      ]}
                    >
                      <Icon size={15} color={colors.indigo} />
                    </View>
                    <Text
                      style={[styles.actionLabel, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {action.label}
                    </Text>
                    <ArrowRight size={14} color={colors.subtle} />
                  </PressableScale>
                )
              })}
            </View>
          ) : null}

          {notice ? (
            <View pointerEvents="none" style={styles.noticeWrap}>
              <View style={styles.noticePill}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            </View>
          ) : null}

          {preview || adminClose ? (
            <PressableScale
              onPress={() => onClose(false)}
              hitSlop={8}
              style={({ pressed }) => [styles.adminClose, pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.adminCloseText, { color: colors.subtle }]}>
                {preview ? '关闭预览' : '管理员关闭'}
              </Text>
            </PressableScale>
          ) : null}

          {showFoot ? (
            <View style={styles.foot}>
              {showConfirmButton ? (
                <PressableScale
                  onPress={() => onClose(false)}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: colors.indigo },
                    pressed && { opacity: 0.86 },
                  ]}
                >
                  <Text style={[styles.primaryText, { color: colors.onAccent }]}>
                    {announcement.closeLabel || '我知道了'}
                  </Text>
                </PressableScale>
              ) : null}
              {announcement.allowNever ? (
                <PressableScale
                  onPress={() => onClose(true)}
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.neverBtn,
                    !showConfirmButton && styles.neverBtnTop,
                    pressed && { opacity: 0.65 },
                  ]}
                >
                  <BellOff size={13} color={colors.muted} />
                  <Text style={[styles.neverText, { color: colors.muted }]}>
                    {announcement.neverLabel || '不再提醒'}
                  </Text>
                </PressableScale>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      paddingHorizontal: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    card: {
      width: '100%',
      maxWidth: 360,
      maxHeight: '84%',
      padding: 20,
      borderRadius: 28,
      borderWidth: StyleSheet.hairlineWidth,
      boxShadow: '0px 18px 40px rgba(46,36,22,0.22)',
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    icon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headText: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      fontSize: 10,
      fontFamily: PAPER_LABEL_FONT,
      fontWeight: '600',
      letterSpacing: 0.5,
    },
    title: {
      marginTop: 4,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    close: {
      width: 32,
      height: 32,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      marginTop: 14,
      flexShrink: 1,
    },
    content: {
      fontSize: 13.5,
      fontFamily: PAPER_BODY_FONT,
      lineHeight: 22,
    },
    actions: {
      marginTop: 14,
      gap: 8,
    },
    actionBtn: {
      height: 48,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    actionIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionLabel: {
      flex: 1,
      fontSize: 13,
      fontFamily: PAPER_LABEL_FONT,
      fontWeight: '600',
    },
    foot: {
      marginTop: 16,
      gap: 6,
    },
    primaryBtn: {
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryText: {
      fontSize: 14,
      fontFamily: PAPER_LABEL_FONT,
      fontWeight: '700',
    },
    neverBtn: {
      height: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    neverBtnTop: { marginTop: 2 },
    neverText: {
      fontSize: 11.5,
      fontFamily: PAPER_LABEL_FONT,
      fontWeight: '600',
    },
    adminClose: {
      alignSelf: 'center',
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    adminCloseText: {
      fontSize: 11,
      fontFamily: PAPER_LABEL_FONT,
      fontWeight: '600',
    },
    noticeWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 96,
      alignItems: 'center',
    },
    noticePill: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: PAPER_RADIUS.pill,
      backgroundColor: 'rgba(20,26,22,0.86)',
    },
    noticeText: {
      color: '#f7f4ec',
      fontSize: 11.5,
      fontFamily: PAPER_LABEL_FONT,
      fontWeight: '600',
    },
  })
}

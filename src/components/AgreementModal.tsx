import { useMemo, useRef, useState } from 'react'
import { PressableScale } from './PressableScale'
import {
  BackHandler,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from './AppDialog'
import { Check, ChevronDown, FileText, ShieldAlert, ShieldCheck } from 'lucide-react-native'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import {
  LEGAL_DOCUMENTS,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_VERSION,
  getLegalDocument,
  type LegalDocId,
} from '../constants/legal'

export const AGREEMENT_VERSION = LEGAL_VERSION
export const AGREEMENT_KEY = 'hgt.legal.v1'

const DOC_ICONS: Record<LegalDocId, typeof FileText> = {
  terms: FileText,
  privacy: ShieldCheck,
  disclaimer: ShieldAlert,
}

export function AgreementModal({ onAgree }: { onAgree: () => void }) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [activeDoc, setActiveDoc] = useState<LegalDocId>('terms')
  const [readDocs, setReadDocs] = useState<LegalDocId[]>([])
  const contentHeightRef = useRef(0)
  const viewportHeightRef = useRef(0)
  const doc = getLegalDocument(activeDoc)
  const allRead = readDocs.length === LEGAL_DOCUMENTS.length

  const evaluateBottom = (offsetY: number) => {
    const contentHeight = contentHeightRef.current
    const viewportHeight = viewportHeightRef.current
    if (contentHeight > 0 && viewportHeight > 0 && contentHeight - offsetY - viewportHeight <= 28) {
      setReadDocs((prev) => (prev.includes(activeDoc) ? prev : [...prev, activeDoc]))
    }
  }

  const switchDoc = (id: LegalDocId) => {
    if (id === activeDoc) return
    contentHeightRef.current = 0
    viewportHeightRef.current = 0
    setActiveDoc(id)
  }

  const confirmExit = () => {
    appAlert(
      '不同意协议与隐私政策',
      '如您不同意《用户协议》《隐私政策》或《风险告知与免责声明》，请退出并停止使用本应用；您也可以直接卸载本应用。',
      [
        { text: '返回阅读', style: 'cancel' },
        {
          text: '退出应用',
          style: 'destructive',
          onPress: () => BackHandler.exitApp(),
        },
      ],
    )
  }

  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => undefined}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top + 8,
            paddingBottom: Math.max(insets.bottom, 12) + 8,
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <FileText size={20} color={colors.indigo} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>用户协议、隐私政策与免责声明</Text>
            <Text style={styles.subtitle}>
              版本 v{LEGAL_VERSION} · 生效日期 {LEGAL_EFFECTIVE_DATE} · 首次使用必读
            </Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>重要</Text>
          </View>
        </View>

        <View style={styles.notice}>
          <ShieldAlert size={15} color={colors.amber} />
          <Text style={styles.noticeText}>
            本应用为个人非官方工具，请在完整阅读三份文件的全部内容并滑动至每份文件底部后，再决定是否同意。
          </Text>
        </View>

        <View style={styles.tabs}>
          {LEGAL_DOCUMENTS.map((item) => {
            const Icon = DOC_ICONS[item.id]
            const active = item.id === activeDoc
            const read = readDocs.includes(item.id)
            return (
              <PressableScale
                key={item.id}
                onPress={() => switchDoc(item.id)}
                style={[styles.tab, active && styles.tabActive]}
              >
                {read ? (
                  <Check size={12} color={active ? colors.onAccent : colors.green} />
                ) : (
                  <Icon size={12} color={active ? colors.onAccent : colors.muted} />
                )}
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {item.label}
                </Text>
              </PressableScale>
            )
          })}
        </View>

        <View style={styles.scrollWrap}>
          <ScrollView
            key={activeDoc}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator
            scrollEventThrottle={16}
            onLayout={(e) => {
              viewportHeightRef.current = e.nativeEvent.layout.height
              evaluateBottom(0)
            }}
            onContentSizeChange={(_, h) => {
              contentHeightRef.current = h
              evaluateBottom(0)
            }}
            onScroll={(e) => {
              evaluateBottom(e.nativeEvent.contentOffset.y)
            }}
          >
            <Text style={styles.docTitle}>{doc.title}</Text>
            <Text style={styles.preamble}>{doc.intro}</Text>
            {doc.sections.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                {section.paragraphs.map((paragraph, index) => (
                  <Text key={index} style={styles.paragraph}>
                    {paragraph}
                  </Text>
                ))}
              </View>
            ))}
            <View style={styles.endMark}>
              <View style={styles.endLine} />
              <Text style={styles.endText}>— {doc.label}正文结束 —</Text>
              <View style={styles.endLine} />
            </View>
          </ScrollView>
        </View>

        <View style={styles.footer}>
          <View style={styles.stateRow}>
            {allRead ? (
              <>
                <Check size={14} color={colors.green} />
                <Text style={[styles.stateText, { color: colors.green }]}>
                  已完整阅读全部 3 份文件，可以同意
                </Text>
              </>
            ) : (
              <>
                <ChevronDown size={14} color={colors.muted} />
                <Text style={styles.stateText}>
                  已阅读 {readDocs.length}/3 份，请切换上方标签并分别滑动至底部
                </Text>
              </>
            )}
          </View>
          <View style={styles.actions}>
            <PressableScale onPress={confirmExit} style={styles.declineBtn}>
              <Text style={styles.declineText}>不同意并退出</Text>
            </PressableScale>
            <PressableScale
              onPress={onAgree}
              disabled={!allRead}
              style={[styles.agreeBtn, !allRead && styles.agreeBtnDisabled]}
            >
              <Check size={16} color="#fff" />
              <Text style={styles.agreeText}>我已阅读并同意</Text>
            </PressableScale>
          </View>
        </View>
      </View>
    </Modal>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, paddingHorizontal: 14 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 4,
      paddingBottom: 10,
    },
    headerIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    title: { color: colors.text, fontSize: 16.5, fontWeight: '800' },
    subtitle: { marginTop: 3, color: colors.muted, fontSize: 9, lineHeight: 13 },
    badge: {
      paddingHorizontal: 8,
      height: 24,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.redSoft,
    },
    badgeText: { color: colors.red, fontSize: 10, fontWeight: '800' },
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginBottom: 9,
      padding: 10,
      borderRadius: 14,
      backgroundColor: colors.amber + '22',
    },
    noticeText: { flex: 1, color: colors.amber, fontSize: 10, lineHeight: 16, fontWeight: '600' },
    tabs: {
      flexDirection: 'row',
      gap: 6,
      marginBottom: 9,
    },
    tab: {
      flex: 1,
      height: 34,
      borderRadius: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: colors.surface,
    },
    tabActive: { backgroundColor: colors.indigo },
    tabText: { color: colors.muted, fontSize: 10.5, fontWeight: '800' },
    tabTextActive: { color: colors.onAccent },
    scrollWrap: {
      flex: 1,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: 15, paddingVertical: 14 },
    docTitle: {
      color: colors.text,
      fontSize: 15,
      fontFamily: 'serif',
      fontWeight: '800',
      marginBottom: 8,
    },
    preamble: {
      color: colors.text,
      fontSize: 11.5,
      fontFamily: 'sans-serif',
      lineHeight: 20,
      fontWeight: '700',
      paddingBottom: 4,
    },
    section: { marginTop: 14 },
    sectionTitle: {
      color: colors.text,
      fontSize: 12.5,
      fontFamily: 'serif',
      fontWeight: '800',
      lineHeight: 19,
      marginBottom: 6,
    },
    paragraph: {
      color: colors.muted,
      fontSize: 11,
      fontFamily: 'sans-serif',
      lineHeight: 19.5,
      marginBottom: 7,
      textAlign: 'justify',
    },
    endMark: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 18,
      marginBottom: 6,
    },
    endLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
    endText: { color: colors.subtle, fontSize: 9.5, fontWeight: '700' },
    footer: { paddingTop: 10 },
    stateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginBottom: 8,
    },
    stateText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: 8 },
    declineBtn: {
      flex: 0.78,
      height: 48,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    declineText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
    agreeBtn: {
      flex: 1.22,
      height: 48,
      borderRadius: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    agreeBtnDisabled: { backgroundColor: colors.subtle, opacity: 0.5 },
    agreeText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

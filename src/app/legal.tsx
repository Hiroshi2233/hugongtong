import { useMemo, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  Check,
  FileText,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native'
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import {
  LEGAL_DOCUMENTS,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_VERSION,
  getLegalDocument,
  type LegalDocId,
} from '../constants/legal'

const DOC_ICONS: Record<LegalDocId, typeof FileText> = {
  terms: FileText,
  privacy: ShieldCheck,
  disclaimer: ShieldAlert,
}

function parseDoc(value: string | string[] | undefined): LegalDocId {
  const raw = Array.isArray(value) ? value[0] : value
  if (raw === 'terms' || raw === 'privacy' || raw === 'disclaimer') return raw
  return 'terms'
}

export default function LegalScreen() {
  const params = useLocalSearchParams<{ doc?: string }>()
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [activeDoc, setActiveDoc] = useState<LegalDocId>(() => parseDoc(params.doc))
  const doc = getLegalDocument(activeDoc)

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.line,
            paddingTop: insets.top + 8,
          },
        ]}
      >
        <PressableScale
          onPress={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/(tabs)/profile')
          }}
          hitSlop={10}
          style={styles.backBtn}
        >
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle}>协议与隐私</Text>
          <Text style={styles.headerSub}>
            v{LEGAL_VERSION} · 生效日期 {LEGAL_EFFECTIVE_DATE}
          </Text>
        </View>
      </View>

      <View style={[styles.tabsWrap, { backgroundColor: colors.surface, borderBottomColor: colors.line }]}>
        {LEGAL_DOCUMENTS.map((item) => {
          const Icon = DOC_ICONS[item.id]
          const active = item.id === activeDoc
          return (
            <PressableScale
              key={item.id}
              onPress={() => setActiveDoc(item.id)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Icon size={13} color={active ? colors.onAccent : colors.muted} />
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {item.label}
              </Text>
            </PressableScale>
          )
        })}
      </View>

      <ScrollView
        key={activeDoc}
        style={styles.scroll}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: insets.bottom + 28,
        }}
        showsVerticalScrollIndicator
      >
        <View
          style={[
            styles.docCard,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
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
        </View>
        <View style={styles.footerNote}>
          <Check size={13} color={colors.subtle} />
          <Text style={styles.footerNoteText}>
            首次启动时需完整阅读全部三份文件并同意；同意后可在“我的 → 协议与隐私”中随时查看当前生效版本。
          </Text>
        </View>
      </ScrollView>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    backBtn: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
    headerSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    tabsWrap: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    tab: {
      flex: 1,
      height: 34,
      borderRadius: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      backgroundColor: colors.surfaceAlt,
    },
    tabActive: { backgroundColor: colors.indigo },
    tabText: { color: colors.muted, fontSize: 10.5, fontWeight: '800' },
    tabTextActive: { color: colors.onAccent },
    scroll: { flex: 1 },
    docCard: {
      paddingHorizontal: 15,
      paddingVertical: 15,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
    },
    docTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 8 },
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
      marginTop: 16,
      marginBottom: 2,
    },
    endLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
    endText: { color: colors.subtle, fontSize: 9.5, fontWeight: '700' },
    footerNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 12,
      paddingHorizontal: 6,
    },
    footerNoteText: { flex: 1, color: colors.subtle, fontSize: 9.5, lineHeight: 15 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

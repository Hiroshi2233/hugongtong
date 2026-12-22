import { useMemo } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ArrowLeft, Check, Moon, Smartphone, Sun } from 'lucide-react-native'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Segmented } from '../components/ui'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors, ThemeModeSetting } from '../theme'

export default function AppearanceScreen() {
  const { colors, mode, palette, paletteId, palettes, modeSetting, setPalette, setModeSetting } =
    useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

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
        <Pressable
          onPress={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/(tabs)/profile')
          }}
          hitSlop={10}
          style={styles.backBtn}
        >
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>外观与主题</Text>
          <Text style={styles.headerSub}>
            当前：{palette.name} · {mode === 'dark' ? '暗色' : '亮色'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.groupTitle}>显示模式</Text>
        <Segmented<ThemeModeSetting>
          options={[
            { value: 'system', label: '跟随系统', icon: Smartphone },
            { value: 'light', label: '浅色', icon: Sun },
            { value: 'dark', label: '暗色', icon: Moon },
          ]}
          value={modeSetting}
          onChange={setModeSetting}
        />
        <Text style={styles.modeHint}>
          跟随系统会随手机深色模式自动切换；每套配色都单独适配亮色与暗色。
        </Text>

        <Text style={styles.groupTitle}>实时预览</Text>
        <View
          style={[
            styles.previewCard,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <View
            style={[
              styles.previewHero,
              { backgroundColor: colors.hero[0] },
            ]}
          >
            <View style={[styles.previewHeroBlob, { backgroundColor: colors.hero[2] }]} />
            <Text style={styles.previewHeroLabel}>服务大厅</Text>
            <Text style={styles.previewHeroSub}>办事大厅 · 图书馆</Text>
            <View style={styles.previewPills}>
              <View style={styles.previewPill}>
                <Text style={styles.previewPillText}>考试查询</Text>
              </View>
              <View style={styles.previewPill}>
                <Text style={styles.previewPillText}>成绩查询</Text>
              </View>
            </View>
          </View>
          <View style={styles.previewBody}>
            <View style={styles.previewRow}>
              <View style={[styles.previewIcon, { backgroundColor: colors.indigoSoft }]}>
                <Text style={[styles.previewIconText, { color: colors.indigo }]}>卡</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.previewTitle}>一卡通 · 示例卡片</Text>
                <Text style={styles.previewSub}>文字、卡片、图标与状态色都会随主题变化</Text>
              </View>
              <View style={[styles.previewBadge, { backgroundColor: colors.greenSoft }]}>
                <Text style={[styles.previewBadgeText, { color: colors.green }]}>已连接</Text>
              </View>
            </View>
            <View style={styles.previewActions}>
              <View style={[styles.previewBtn, { backgroundColor: colors.indigo }]}>
                <Text style={[styles.previewBtnText, { color: colors.onAccent }]}>主要按钮</Text>
              </View>
              <View
                style={[
                  styles.previewBtn,
                  { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.previewBtnText, { color: colors.text }]}>次要按钮</Text>
              </View>
            </View>
          </View>
        </View>

        <Text style={styles.groupTitle}>配色方案 · {palettes.length} 套</Text>
        <View style={styles.paletteGrid}>
          {palettes.map((item) => {
            const active = item.id === paletteId
            const scheme = mode === 'dark' ? item.dark : item.light
            const preview = item.preview
            return (
              <Pressable
                key={item.id}
                onPress={() => setPalette(item.id)}
                style={({ pressed }) => [
                  styles.paletteCard,
                  { backgroundColor: colors.surface, borderColor: colors.line },
                  active && { borderColor: scheme.indigo, borderWidth: 1.5 },
                  pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                ]}
              >
                <View style={styles.palettePreview}>
                  <View
                    style={[
                      styles.paletteHalf,
                      { backgroundColor: preview.lightBg, padding: 7 },
                    ]}
                  >
                    <View style={[styles.miniCard, { backgroundColor: preview.lightSurface }]}>
                      <View
                        style={[styles.miniLine, { backgroundColor: preview.lightAccent, width: '55%' }]}
                      />
                      <View style={[styles.miniLine, { backgroundColor: '#cbd5e1', width: '80%' }]} />
                      <View
                        style={[
                          styles.miniPill,
                          { backgroundColor: preview.lightAccent, marginTop: 4 },
                        ]}
                      />
                    </View>
                  </View>
                  <View
                    style={[
                      styles.paletteHalf,
                      { backgroundColor: preview.darkBg, padding: 7 },
                    ]}
                  >
                    <View style={[styles.miniCard, { backgroundColor: preview.darkSurface }]}>
                      <View
                        style={[styles.miniLine, { backgroundColor: preview.darkAccent, width: '55%' }]}
                      />
                      <View style={[styles.miniLine, { backgroundColor: '#64748b', width: '80%' }]} />
                      <View
                        style={[
                          styles.miniPill,
                          { backgroundColor: preview.darkAccent, marginTop: 4 },
                        ]}
                      />
                    </View>
                  </View>
                </View>
                <View style={styles.paletteInfo}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.paletteName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.paletteTag} numberOfLines={1}>
                      {item.tagline}
                    </Text>
                  </View>
                  {active ? (
                    <View style={[styles.checkBadge, { backgroundColor: scheme.indigo }]}>
                      <Check size={12} color={scheme.onAccent} />
                    </View>
                  ) : null}
                </View>
                <View style={styles.swatches}>
                  {[scheme.background, scheme.surfaceAlt, scheme.indigo, scheme.green, scheme.amber].map(
                    (color, index) => (
                      <View
                        key={`${color}-${index}`}
                        style={[styles.swatch, { backgroundColor: color }]}
                      />
                    ),
                  )}
                </View>
              </Pressable>
            )
          })}
        </View>
        <Text style={styles.footerHint}>
          主题会立即应用并保存在本机；网页内容仍按官方页面原样展示。
        </Text>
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
      gap: 7,
      paddingHorizontal: 10,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
    headerSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    groupTitle: {
      marginTop: 16,
      marginBottom: 8,
      marginLeft: 4,
      color: colors.muted,
      fontSize: 10.5,
      fontWeight: '800',
    },
    modeHint: {
      marginTop: 8,
      marginHorizontal: 4,
      color: colors.subtle,
      fontSize: 9.5,
      lineHeight: 15,
    },
    previewCard: {
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: 'hidden',
      shadowColor: colors.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 3,
    },
    previewHero: { padding: 16, overflow: 'hidden', position: 'relative' },
    previewHeroBlob: {
      position: 'absolute',
      width: 140,
      height: 140,
      borderRadius: 70,
      right: -45,
      top: -55,
      opacity: 0.3,
    },
    previewHeroLabel: { color: '#fff', fontSize: 19, fontWeight: '800' },
    previewHeroSub: { marginTop: 3, color: 'rgba(255,255,255,0.78)', fontSize: 9 },
    previewPills: { flexDirection: 'row', gap: 7, marginTop: 12 },
    previewPill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: 'rgba(255,255,255,0.17)',
    },
    previewPillText: { color: '#fff', fontSize: 9, fontWeight: '800' },
    previewBody: { padding: 14 },
    previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    previewIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewIconText: { fontSize: 12, fontWeight: '800' },
    previewTitle: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    previewSub: { marginTop: 2, color: colors.subtle, fontSize: 8.5, lineHeight: 13 },
    previewBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
    previewBadgeText: { fontSize: 8.5, fontWeight: '800' },
    previewActions: { flexDirection: 'row', gap: 8, marginTop: 13 },
    previewBtn: {
      flex: 1,
      height: 36,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewBtnText: { fontSize: 10, fontWeight: '800' },
    paletteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    paletteCard: {
      width: '48.4%',
      borderRadius: 19,
      borderWidth: 1,
      padding: 9,
    },
    palettePreview: {
      flexDirection: 'row',
      borderRadius: 12,
      overflow: 'hidden',
      height: 62,
    },
    paletteHalf: { flex: 1 },
    miniCard: { flex: 1, borderRadius: 6, padding: 5, justifyContent: 'center', gap: 3 },
    miniLine: { height: 3.5, borderRadius: 2 },
    miniPill: { width: 22, height: 7, borderRadius: 4 },
    paletteInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
    paletteName: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    paletteTag: { marginTop: 2, color: colors.subtle, fontSize: 8 },
    checkBadge: {
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatches: { flexDirection: 'row', gap: 4, marginTop: 8 },
    swatch: { width: 14, height: 14, borderRadius: 5 },
    footerHint: {
      marginTop: 14,
      marginHorizontal: 4,
      color: colors.subtle,
      fontSize: 9.5,
      lineHeight: 15,
      textAlign: 'center',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

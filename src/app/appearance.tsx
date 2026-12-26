import { useMemo } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  Check,
  Moon,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react-native'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSegmented, GlassSurface, PaperSectionHeader } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { useTheme } from '../state/ThemeProvider'
import {
  GLASS_LEVELS,
  MOTION_LEVELS,
  RADIUS_LEVELS,
  type GlassLevel,
  type MotionLevel,
  type RadiusLevel,
  type ThemeAccentId,
  type ThemeColors,
  type ThemeMode,
  type ThemeModeSetting,
} from '../theme'
import {
  PAPER_BODY_FONT,
  PAPER_LABEL_FONT,
  PAPER_RADIUS,
  PAPER_SERIF_FONT,
  PAPER_SPACE,
  PAPER_TYPE,
} from '../theme/paper'

function TinySegmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; name: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={[styles.tinySeg, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}>
      {options.map((item) => {
        const active = item.id === value
        return (
          <PressableScale
            key={item.id}
            scaleTo={0.95}
            onPress={() => onChange(item.id)}
            style={[
              styles.tinySegItem,
              active && [styles.tinySegItemActive, { backgroundColor: colors.glassStrong, borderColor: colors.line }],
            ]}
          >
            <Text
              style={[
                styles.tinySegText,
                { color: active ? colors.indigo : colors.muted },
                active && styles.tinySegTextActive,
              ]}
            >
              {item.name}
            </Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export default function AppearanceScreen() {
  const {
    mode,
    colors,
    palette,
    paletteId,
    palettes,
    modeSetting,
    accentId,
    accentOptions,
    glassLevel,
    radiusLevel,
    motionLevel,
    setPalette,
    setModeSetting,
    setAccentId,
    setGlassLevel,
    setRadiusLevel,
    setMotionLevel,
    resetAppearance,
  } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  const activeAccent =
    accentId === 'theme'
      ? { name: '跟随主题', swatch: palette.preview.accent }
      : accentOptions.find((item) => item.id === accentId) ?? accentOptions[0]

  const glassLabel = GLASS_LEVELS.find((item) => item.id === glassLevel)?.name ?? '均衡'
  const modeOptions = useMemo(
    () => [
      { value: 'light' as const, label: '浅色', icon: <Sun size={14} color={colors.indigo} /> },
      { value: 'dark' as const, label: '深色', icon: <Moon size={14} color={colors.indigo} /> },
      {
        value: 'system' as const,
        label: '跟随系统',
        icon: <Smartphone size={14} color={colors.indigo} />,
      },
    ],
    [colors.indigo],
  )

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <PressableScale
          onPress={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/(tabs)/profile')
          }}
          hitSlop={10}
          style={[styles.backBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
        >
          <ArrowLeft size={19} color={colors.text} />
        </PressableScale>
        <View style={styles.headerCopy}>
          <Text style={[styles.headerMicro, { color: colors.muted }]}>设置 · 实时预览</Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>外观与主题</Text>
        </View>
        <View style={[styles.livePill, { backgroundColor: colors.indigoSoft }]}>
          <View style={[styles.liveDot, { backgroundColor: colors.indigo }]} />
          <Text style={[styles.liveText, { color: colors.indigo }]}>
            {palette.name} · {mode === 'dark' ? '深色' : '浅色'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: PAPER_SPACE.lg, paddingBottom: insets.bottom + 36 }}
        showsVerticalScrollIndicator={false}
      >
        <GlassSurface style={styles.previewCard} contentStyle={styles.previewContent}>
          <View style={styles.previewHead}>
            <View
              style={[styles.previewIcon, { backgroundColor: colors.indigoSoft, borderColor: colors.line }]}
            >
              <Sparkles size={15} color={colors.indigo} />
            </View>
            <View style={styles.previewCopy}>
              <Text style={[styles.previewTitle, { color: colors.text }]}>晚上好，同学</Text>
              <Text style={[styles.previewSub, { color: colors.muted }]}>
                今天没有课程 · 玻璃{glassLabel}
              </Text>
            </View>
            <View
              style={[styles.previewChip, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
            >
              <Text style={[styles.previewChipText, { color: colors.indigo }]}>实时</Text>
            </View>
          </View>

          <View
            style={[styles.previewStats, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
          >
            <View style={styles.previewStat}>
              <Text style={[styles.previewStatLabel, { color: colors.muted }]}>一卡通余额</Text>
              <Text style={[styles.previewStatValue, { color: colors.text }]}>¥54.75</Text>
            </View>
            <View style={[styles.previewSep, { backgroundColor: colors.line }]} />
            <View style={styles.previewStat}>
              <Text style={[styles.previewStatLabel, { color: colors.muted }]}>今日消费</Text>
              <Text style={[styles.previewStatValue, { color: colors.text }]}>¥2.40</Text>
            </View>
            <View style={[styles.previewSep, { backgroundColor: colors.line }]} />
            <View style={styles.previewStat}>
              <Text style={[styles.previewStatLabel, { color: colors.muted }]}>宿舍电量</Text>
              <Text style={[styles.previewStatValue, { color: colors.text }]}>32.3 度</Text>
            </View>
          </View>

          <View style={styles.previewActionRow}>
            <View
              style={[
                styles.previewPrimary,
                { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
              ]}
            >
              <Text style={[styles.previewPrimaryText, { color: colors.indigo }]}>开始用水</Text>
            </View>
            <View
              style={[styles.previewGhost, { backgroundColor: colors.glass, borderColor: colors.line }]}
            >
              <Text style={[styles.previewGhostText, { color: colors.text }]}>账单</Text>
            </View>
          </View>
        </GlassSurface>

        <PaperSectionHeader title="显示模式" note="跟随系统自动切换" />
        <GlassSegmented<ThemeModeSetting>
          options={modeOptions}
          value={modeSetting}
          onChange={setModeSetting}
        />

        <PaperSectionHeader title="主题配色" note={`已选：${palette.name}`} />
        <View style={styles.themeGrid}>
          {palettes.map((item) => {
            const active = item.id === paletteId
            const dark = item.kind === 'dark'
            return (
              <PressableScale
                key={item.id}
                scaleTo={0.97}
                onPress={() => setPalette(item.id)}
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: active ? colors.glassStrong : colors.glass,
                    borderColor: active ? colors.indigo : colors.glassBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.themeSwatch,
                    {
                      backgroundColor: item.colors.background,
                      borderColor: active ? colors.indigo : item.colors.line,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.themeSwatchCard,
                      { backgroundColor: item.colors.surface, borderColor: item.colors.line },
                    ]}
                  >
                    <View style={[styles.themeSwatchLine, { backgroundColor: item.colors.text }]} />
                    <View
                      style={[
                        styles.themeSwatchLine,
                        styles.themeSwatchLineShort,
                        { backgroundColor: item.colors.muted, opacity: 0.75 },
                      ]}
                    />
                  </View>
                  <View
                    style={[
                      styles.themeSwatchPill,
                      { backgroundColor: item.colors.indigo, borderColor: item.colors.glassHighlight },
                    ]}
                  />
                  <View
                    style={[
                      styles.themeSwatchGlass,
                      { backgroundColor: item.colors.glass, borderColor: item.colors.glassBorder },
                    ]}
                  />
                </View>
                <View style={styles.themeCardInfo}>
                  <View style={styles.themeCardCopy}>
                    <Text style={[styles.themeName, { color: colors.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={[styles.themeMeta, { color: colors.muted }]} numberOfLines={1}>
                      {item.en} · {dark ? '深色' : '浅色'}
                    </Text>
                  </View>
                  {active ? (
                    <View style={[styles.themeCheck, { backgroundColor: colors.indigo }]}>
                      <Check size={11} color={colors.onAccent} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
              </PressableScale>
            )
          })}
        </View>

        <PaperSectionHeader title="强调色" note={`当前：${activeAccent.name}`} />
        <View style={[styles.accentRow, { backgroundColor: colors.glass, borderColor: colors.line }]}>
          <PressableScale
            onPress={() => setAccentId('theme')}
            style={[styles.accentDotWrap, accentId === 'theme' && { borderColor: colors.indigo }]}
          >
            <View style={[styles.accentDot, { backgroundColor: palette.preview.accent }]} />
          </PressableScale>
          {accentOptions.map((item) => {
            const active = accentId === item.id
            return (
              <PressableScale
                key={item.id}
                onPress={() => setAccentId(item.id as ThemeAccentId)}
                style={[styles.accentDotWrap, active && { borderColor: colors.indigo }]}
              >
                <View style={[styles.accentDot, { backgroundColor: item.swatch }]} />
              </PressableScale>
            )
          })}
        </View>

        <PaperSectionHeader title="细节手感" note="玻璃 · 圆角 · 动效" />
        <GlassSurface style={styles.tuneCard} contentStyle={styles.tuneContent}>
          <View style={styles.tuneRow}>
            <Text style={[styles.tuneLabel, { color: colors.muted }]}>玻璃质感</Text>
            <TinySegmented<GlassLevel>
              options={GLASS_LEVELS}
              value={glassLevel}
              onChange={setGlassLevel}
            />
          </View>
          <View style={[styles.tuneDivider, { backgroundColor: colors.line }]} />
          <View style={styles.tuneRow}>
            <Text style={[styles.tuneLabel, { color: colors.muted }]}>圆角风格</Text>
            <TinySegmented<RadiusLevel>
              options={RADIUS_LEVELS}
              value={radiusLevel}
              onChange={setRadiusLevel}
            />
          </View>
          <View style={[styles.tuneDivider, { backgroundColor: colors.line }]} />
          <View style={styles.tuneRow}>
            <Text style={[styles.tuneLabel, { color: colors.muted }]}>动效弹性</Text>
            <TinySegmented<MotionLevel>
              options={MOTION_LEVELS}
              value={motionLevel}
              onChange={setMotionLevel}
            />
          </View>
        </GlassSurface>

        <View style={[styles.noteCard, { backgroundColor: colors.glass, borderColor: colors.line }]}>
          <ShieldCheck size={15} color={colors.green} />
          <Text style={[styles.noteText, { color: colors.muted }]}>
            所有改动实时生效并仅保存在本机；深色主题会同步调整玻璃透明度与文字对比度，成功 / 警告 /
            危险语义色保持稳定。
          </Text>
        </View>

        <PressableScale
          onPress={resetAppearance}
          style={[styles.resetBtn, { backgroundColor: colors.glass, borderColor: colors.line }]}
        >
          <RotateCcw size={14} color={colors.muted} />
          <Text style={[styles.resetText, { color: colors.muted }]}>恢复默认外观</Text>
        </PressableScale>

        <View style={styles.footerRow}>
          <Sparkles size={12} color={colors.subtle} />
          <Text style={[styles.footerHint, { color: colors.subtle }]}>
            {palette.name} · {palettes.length} 套主题 · {accentOptions.length + 1} 个强调色 · 玻璃 / 圆角 /
            动效自由组合
          </Text>
        </View>
      </ScrollView>
    </View>
  )
}

function createStyles(colors: ThemeColors, mode: ThemeMode) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: 'transparent' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: PAPER_SPACE.md,
      paddingHorizontal: PAPER_SPACE.lg,
      paddingBottom: PAPER_SPACE.sm,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: PAPER_RADIUS.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerCopy: { flex: 1, minWidth: 0 },
    headerMicro: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: PAPER_TYPE.micro,
      fontWeight: '600',
      letterSpacing: 0.4,
    },
    headerTitle: {
      marginTop: 1,
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 23,
      lineHeight: 28,
      fontWeight: '700',
      letterSpacing: -0.2,
    },
    livePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: PAPER_RADIUS.pill,
    },
    liveDot: { width: 5, height: 5, borderRadius: 3 },
    liveText: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 10,
      fontWeight: '700',
    },
    previewCard: { marginTop: PAPER_SPACE.md, borderRadius: PAPER_RADIUS.xl },
    previewContent: { padding: PAPER_SPACE.md + 2 },
    previewHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    previewIcon: {
      width: 36,
      height: 36,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
    },
    previewCopy: { flex: 1, minWidth: 0 },
    previewTitle: {
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 19,
      lineHeight: 23,
      fontWeight: '700',
    },
    previewSub: {
      marginTop: 2,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 11,
      lineHeight: 15,
    },
    previewChip: {
      paddingHorizontal: 9,
      height: 26,
      borderRadius: PAPER_RADIUS.pill,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewChipText: { fontFamily: PAPER_LABEL_FONT, fontSize: 10, fontWeight: '700' },
    previewStats: {
      flexDirection: 'row',
      alignItems: 'stretch',
      marginTop: PAPER_SPACE.md,
      paddingVertical: 10,
      paddingHorizontal: 4,
      borderRadius: PAPER_RADIUS.md,
      borderWidth: StyleSheet.hairlineWidth,
    },
    previewStat: { flex: 1, alignItems: 'center' },
    previewStatLabel: { fontFamily: PAPER_LABEL_FONT, fontSize: 10, fontWeight: '600' },
    previewStatValue: {
      marginTop: 3,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 14,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    previewSep: { width: StyleSheet.hairlineWidth, marginVertical: 3 },
    previewActionRow: { flexDirection: 'row', gap: 8, marginTop: PAPER_SPACE.md },
    previewPrimary: {
      flex: 1.3,
      height: 38,
      borderRadius: PAPER_RADIUS.sm,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewPrimaryText: { fontFamily: PAPER_LABEL_FONT, fontSize: 12, fontWeight: '700' },
    previewGhost: {
      flex: 1,
      height: 38,
      borderRadius: PAPER_RADIUS.sm,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewGhostText: { fontFamily: PAPER_LABEL_FONT, fontSize: 12, fontWeight: '600' },
    themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    themeCard: {
      width: '48.4%',
      borderRadius: PAPER_RADIUS.lg,
      borderWidth: 1,
      padding: 8,
    },
    themeSwatch: {
      height: 58,
      borderRadius: PAPER_RADIUS.sm,
      padding: 9,
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      overflow: 'hidden',
    },
    themeSwatchCard: {
      width: '58%',
      borderRadius: 9,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 7,
      paddingVertical: 6,
      gap: 5,
    },
    themeSwatchLine: { height: 5, width: '76%', borderRadius: 3, opacity: 0.86 },
    themeSwatchLineShort: { width: '46%', height: 4, opacity: 0.7 },
    themeSwatchPill: {
      position: 'absolute',
      right: 9,
      top: 9,
      width: 22,
      height: 10,
      borderRadius: 5,
      borderWidth: StyleSheet.hairlineWidth,
    },
    themeSwatchGlass: {
      position: 'absolute',
      right: 9,
      bottom: 9,
      width: 34,
      height: 18,
      borderRadius: 9,
      borderWidth: StyleSheet.hairlineWidth,
      opacity: 0.9,
    },
    themeCardInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
      paddingHorizontal: 1,
    },
    themeCardCopy: { flex: 1, minWidth: 0 },
    themeName: { fontFamily: PAPER_LABEL_FONT, fontSize: 12.5, fontWeight: '700' },
    themeMeta: { marginTop: 2, fontFamily: PAPER_BODY_FONT, fontSize: 9.5 },
    themeCheck: {
      width: 19,
      height: 19,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: PAPER_RADIUS.lg,
      borderWidth: StyleSheet.hairlineWidth,
    },
    accentDotWrap: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
    },
    accentDot: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: mode === 'dark' ? 'rgba(255,255,255,0.28)' : colors.glassHighlight,
    },
    tuneCard: { borderRadius: PAPER_RADIUS.lg },
    tuneContent: { paddingHorizontal: PAPER_SPACE.md, paddingVertical: 4 },
    tuneRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 9,
    },
    tuneLabel: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '600' },
    tuneDivider: { height: StyleSheet.hairlineWidth },
    tinySeg: {
      flexDirection: 'row',
      gap: 2,
      padding: 3,
      borderRadius: PAPER_RADIUS.pill,
      borderWidth: StyleSheet.hairlineWidth,
    },
    tinySegItem: {
      minWidth: 54,
      height: 28,
      paddingHorizontal: 8,
      borderRadius: PAPER_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'transparent',
    },
    tinySegItemActive: { borderWidth: StyleSheet.hairlineWidth },
    tinySegText: { fontFamily: PAPER_LABEL_FONT, fontSize: 10.5, fontWeight: '600' },
    tinySegTextActive: { fontWeight: '700' },
    noteCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: PAPER_SPACE.xl,
      padding: 12,
      borderRadius: PAPER_RADIUS.lg,
      borderWidth: StyleSheet.hairlineWidth,
    },
    noteText: { flex: 1, fontFamily: PAPER_BODY_FONT, fontSize: 11, lineHeight: 17 },
    resetBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: PAPER_SPACE.md,
      height: 44,
      borderRadius: PAPER_RADIUS.md,
      borderWidth: StyleSheet.hairlineWidth,
    },
    resetText: { fontFamily: PAPER_LABEL_FONT, fontSize: 12, fontWeight: '600' },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      marginTop: PAPER_SPACE.lg,
      paddingHorizontal: 12,
    },
    footerHint: {
      flex: 1,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 10,
      lineHeight: 15,
      textAlign: 'center',
    },
  })
}

function useStyles() {
  const { colors, mode } = useTheme()
  return useMemo(() => createStyles(colors, mode), [colors, mode])
}

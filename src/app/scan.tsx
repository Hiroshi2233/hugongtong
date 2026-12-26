import { useCallback, useMemo, useRef, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { ChevronLeft, Flashlight, FlashlightOff, Keyboard, ScanLine } from 'lucide-react-native'
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../state/ThemeProvider'
import { publishScan } from '../utils/scanEvents'
import type { ThemeColors } from '../theme'

export default function ScanScreen() {
  const params = useLocalSearchParams<{ title?: string; hint?: string }>()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [manual, setManual] = useState('')
  const [showManual, setShowManual] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const done = useRef(false)

  const finish = useCallback((value: string) => {
    if (done.current) return
    const trimmed = value.trim()
    if (!trimmed) return
    done.current = true
    publishScan(trimmed)
    router.back()
  }, [])

  const title = typeof params.title === 'string' ? params.title : '扫一扫'
  const hint =
    typeof params.hint === 'string' ? params.hint : '将二维码放入取景框内即可自动识别'

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.cameraWrap, { paddingTop: insets.top }]}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => finish(data)}
          />
        ) : (
          <View style={styles.permissionBox}>
            <ScanLine size={34} color="#fff" />
            <Text style={styles.permissionTitle}>需要相机权限</Text>
            <Text style={styles.permissionText}>
              扫码绑定水表、饮水机、充电桩需要使用相机。照片仅用于本地识别，不会上传。
            </Text>
            <PressableScale
              onPress={() => {
                setError(null)
                void requestPermission().then((res) => {
                  if (!res.granted) setError('未获得相机权限，可在系统设置中开启，或使用下方手动输入。')
                })
              }}
              style={styles.permissionButton}
            >
              <Text style={styles.permissionButtonText}>允许使用相机</Text>
            </PressableScale>
          </View>
        )}

        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <PressableScale onPress={() => router.back()} style={styles.circleButton} hitSlop={8}>
            <ChevronLeft size={22} color="#fff" />
          </PressableScale>
          <Text style={styles.title}>{title}</Text>
          {permission?.granted ? (
            <PressableScale
              onPress={() => setTorch((v) => !v)}
              style={styles.circleButton}
              hitSlop={8}
            >
              {torch ? (
                <FlashlightOff size={18} color="#fff" />
              ) : (
                <Flashlight size={18} color="#fff" />
              )}
            </PressableScale>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </View>

        {permission?.granted ? (
          <View pointerEvents="none" style={styles.frameWrap}>
            <View style={styles.frame}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
            </View>
            <Text style={styles.hint}>{hint}</Text>
          </View>
        ) : null}

        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {showManual ? (
            <View style={styles.manualRow}>
              <TextInput
                value={manual}
                onChangeText={setManual}
                placeholder="粘贴二维码内容或设备编号"
                placeholderTextColor="rgba(255,255,255,0.55)"
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.manualInput}
              />
              <PressableScale onPress={() => finish(manual)} style={styles.manualButton}>
                <Text style={styles.manualButtonText}>确定</Text>
              </PressableScale>
            </View>
          ) : (
            <PressableScale
              onPress={() => setShowManual(true)}
              style={styles.manualToggle}
            >
              <Keyboard size={15} color="#fff" />
              <Text style={styles.manualToggleText}>无法扫码？手动输入</Text>
            </PressableScale>
          )}
        </View>
      </View>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    cameraWrap: { flex: 1, backgroundColor: '#0b0f16', overflow: 'hidden' },
    topBar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 10,
      backgroundColor: 'rgba(8,10,18,0.35)',
    },
    circleButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    title: { color: '#fff', fontSize: 16, fontWeight: '800' },
    frameWrap: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: {
      width: 236,
      height: 236,
      borderRadius: 22,
      backgroundColor: 'rgba(255,255,255,0.05)',
    },
    corner: {
      position: 'absolute',
      width: 28,
      height: 28,
      borderColor: '#67e8f9',
    },
    cornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 20 },
    cornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 20 },
    cornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 20 },
    cornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 20 },
    hint: {
      marginTop: 20,
      color: 'rgba(255,255,255,0.86)',
      fontSize: 12,
      fontFamily: 'sans-serif-medium',
      fontWeight: '600',
      textAlign: 'center',
      paddingHorizontal: 30,
    },
    bottomBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 18,
      paddingTop: 14,
      backgroundColor: 'rgba(8,10,18,0.45)',
    },
    manualToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 42,
      borderRadius: 14,
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    manualToggleText: { color: '#fff', fontSize: 12, fontWeight: '700' },
    manualRow: { flexDirection: 'row', gap: 8 },
    manualInput: {
      flex: 1,
      height: 44,
      borderRadius: 13,
      paddingHorizontal: 13,
      color: '#fff',
      fontSize: 12,
      fontFamily: 'sans-serif',
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    manualButton: {
      height: 44,
      paddingHorizontal: 18,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
    },
    manualButtonText: { color: colors.onAccent, fontSize: 12, fontWeight: '800' },
    errorText: {
      color: '#fecaca',
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      textAlign: 'center',
      marginBottom: 8,
    },
    permissionBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 34,
    },
    permissionTitle: {
      marginTop: 14,
      color: '#fff',
      fontSize: 17,
      fontFamily: 'serif',
      fontWeight: '800',
    },
    permissionText: {
      marginTop: 8,
      color: 'rgba(255,255,255,0.72)',
      fontSize: 11.5,
      fontFamily: 'sans-serif',
      lineHeight: 18,
      textAlign: 'center',
    },
    permissionButton: {
      marginTop: 18,
      paddingHorizontal: 22,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
    },
    permissionButtonText: { color: colors.onAccent, fontSize: 13, fontWeight: '700' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

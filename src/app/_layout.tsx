import { useCallback, useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  AGREEMENT_KEY,
  AGREEMENT_VERSION,
  AgreementModal,
} from '../components/AgreementModal'
import { AppAlertHost } from '../components/AppDialog'
import { EhallSyncBridges } from '../components/EhallSyncBridges'
import { UpdateDialog } from '../components/UpdateDialog'
import { AppProvider } from '../state/AppProvider'
import { ChargeProvider } from '../state/ChargeProvider'
import { ThemeProvider, useTheme } from '../state/ThemeProvider'
import { UtilityProvider } from '../state/UtilityProvider'

function AppShell() {
  const { mode, colors } = useTheme()
  const [agreementReady, setAgreementReady] = useState(false)
  const [agreed, setAgreed] = useState(false)

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined)
  }, [colors.background])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const raw = await AsyncStorage.getItem(AGREEMENT_KEY)
        if (!cancelled && raw) {
          const parsed = JSON.parse(raw) as { version?: string }
          if (parsed?.version === AGREEMENT_VERSION) setAgreed(true)
        }
      } catch {
        /* 无法读取协议记录时重新展示协议 */
      } finally {
        if (!cancelled) setAgreementReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const acceptAgreement = useCallback(() => {
    setAgreed(true)
    void AsyncStorage.setItem(
      AGREEMENT_KEY,
      JSON.stringify({ version: AGREEMENT_VERSION, acceptedAt: Date.now() }),
    ).catch(() => undefined)
  }, [])

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {agreementReady && agreed ? (
        <>
          <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
          <EhallSyncBridges />
          <UpdateDialog />
        </>
      ) : null}
      {agreementReady && !agreed ? <AgreementModal onAgree={acceptAgreement} /> : null}
      <AppAlertHost />
    </View>
  )
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppProvider>
            <UtilityProvider>
              <ChargeProvider>
                <AppShell />
              </ChargeProvider>
            </UtilityProvider>
          </AppProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Redirect } from 'expo-router'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import { LOGIN_SKIPPED_KEY } from '../services/storage'

export default function Index() {
  const { hydrated } = useApp()
  const { hydrated: utilityHydrated, ehallLogged } = useUtility()
  const { colors } = useTheme()
  const [skipChecked, setSkipChecked] = useState(false)
  const [loginSkipped, setLoginSkipped] = useState(false)

  useEffect(() => {
    let active = true
    void AsyncStorage.getItem(LOGIN_SKIPPED_KEY)
      .then((value) => {
        if (!active) return
        setLoginSkipped(value === '1')
        setSkipChecked(true)
      })
      .catch(() => {
        if (active) setSkipChecked(true)
      })
    return () => {
      active = false
    }
  }, [])

  if (!hydrated || !utilityHydrated || !skipChecked) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.indigo} />
      </View>
    )
  }

  if (!ehallLogged && !loginSkipped) {
    return <Redirect href="/hbeu-login?setup=1" />
  }

  return <Redirect href="/(tabs)/today" />
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

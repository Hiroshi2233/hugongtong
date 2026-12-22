import { Redirect } from 'expo-router'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'

export default function Index() {
  const { hydrated } = useApp()
  const { hydrated: utilityHydrated, ehallLogged } = useUtility()
  const { colors } = useTheme()

  if (!hydrated || !utilityHydrated) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.indigo} />
      </View>
    )
  }

  if (!ehallLogged) {
    return <Redirect href="/hbeu-login?setup=1" />
  }

  return <Redirect href="/(tabs)/timetable" />
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

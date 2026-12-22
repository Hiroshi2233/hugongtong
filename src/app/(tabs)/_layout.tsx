import { Tabs } from 'expo-router'
import {
  CalendarDays,
  Droplets,
  LayoutGrid,
  UserRound,
  Zap,
} from 'lucide-react-native'
import { useTheme } from '../../state/ThemeProvider'

export default function TabsLayout() {
  const { colors } = useTheme()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.subtle,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarStyle: {
          height: 64,
          paddingTop: 6,
          borderTopColor: colors.line,
          backgroundColor: colors.surface,
        },
      }}
    >
      <Tabs.Screen
        name="timetable"
        options={{
          title: '课表',
          tabBarIcon: ({ color, size }) => (
            <CalendarDays size={size} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="utility"
        options={{
          title: '水电',
          tabBarIcon: ({ color, size }) => (
            <Droplets size={size} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="charge"
        options={{
          title: '充电',
          tabBarIcon: ({ color, size }) => (
            <Zap size={size} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: '服务大厅',
          tabBarIcon: ({ color, size }) => (
            <LayoutGrid size={size} color={color} strokeWidth={2.1} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '我的',
          tabBarIcon: ({ color, size }) => (
            <UserRound size={size} color={color} strokeWidth={2.1} />
          ),
        }}
      />
    </Tabs>
  )
}

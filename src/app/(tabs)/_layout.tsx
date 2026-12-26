import { useMemo } from 'react'
import { Easing, View } from 'react-native'
import { Tabs } from 'expo-router'
import { Extrapolation } from 'react-native-reanimated'
import { CapsuleTabBar } from '../../components/CapsuleTabBar'
import { TabBlurRegistryContext, createTabBlurRegistry } from '../../components/TabBlurTarget'

export default function TabsLayout() {
  // 底栏透视玻璃：把每个 tab 的页面内容包进 BlurTargetView，登记后给底栏按当前 tab 名取用
  const blurRegistry = useMemo(() => createTabBlurRegistry(), [])
  return (
    <TabBlurRegistryContext.Provider value={blurRegistry}>
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          lazy: true,
          freezeOnBlur: true,
          animation: 'shift',
          sceneStyle: { backgroundColor: 'transparent' },
          transitionSpec: {
            animation: 'timing',
            config: {
              duration: 175,
              easing: Easing.out(Easing.cubic),
            },
          },
          sceneStyleInterpolator: ({ current }) => ({
            sceneStyle: {
              opacity: current.progress.interpolate({
                inputRange: [-1, 0, 1],
                outputRange: [0, 1, 0],
                extrapolate: Extrapolation.CLAMP,
              }),
              transform: [
                {
                  translateX: current.progress.interpolate({
                    inputRange: [-1, 0, 1],
                    outputRange: [-10, 0, 10],
                    extrapolate: Extrapolation.CLAMP,
                  }),
                },
              ],
            },
          }),
        }}
        tabBar={(props) => (
          <CapsuleTabBar
            state={props.state}
            navigateToTab={props.navigateToTab}
            insets={props.insets}
          />
        )}
      >
        <Tabs.Screen name="today" options={{ title: '今日' }} />
        <Tabs.Screen name="life" options={{ title: '生活' }} />
        <Tabs.Screen name="services" options={{ title: '服务' }} />
        <Tabs.Screen name="profile" options={{ title: '我的' }} />
        <Tabs.Screen name="utility" options={{ href: null }} />
        <Tabs.Screen name="charge" options={{ href: null }} />
      </Tabs>
    </View>
    </TabBlurRegistryContext.Provider>
  )
}
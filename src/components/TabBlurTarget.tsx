import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react'
import { BlurTargetView } from 'expo-blur'
import { StyleSheet, type View } from 'react-native'

type TabBlurTargetRef = RefObject<ComponentRef<typeof View> | null>

/**
 * 底栏玻璃需要一个「包住页面内容」的 BlurTargetView 才能糊到滚到底栏后面的东西。
 * 但 BlurView 不能放在自己的 BlurTarget 里面（会形成 RenderNode 自引用 → 原生崩溃），
 * 而底栏是 Tabs 的兄弟节点、屏幕内容才是屏幕子树，所以：
 * 每个 Tab 屏幕用 TabBlurTarget 包一层并登记 ref，底栏按当前 tab 名取对应的 ref 去模糊。
 */
export interface TabBlurRegistry {
  register: (name: string, ref: TabBlurTargetRef) => () => void
  get: (name: string) => TabBlurTargetRef | null
  subscribe: (listener: () => void) => () => void
}

export function createTabBlurRegistry(): TabBlurRegistry {
  const targets = new Map<string, TabBlurTargetRef>()
  const listeners = new Set<() => void>()
  const emit = () => {
    listeners.forEach((listener) => listener())
  }
  return {
    register(name, ref) {
      targets.set(name, ref)
      emit()
      return () => {
        if (targets.get(name) === ref) {
          targets.delete(name)
          emit()
        }
      }
    },
    get(name) {
      return targets.get(name) ?? null
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export const TabBlurRegistryContext = createContext<TabBlurRegistry | null>(null)

export function TabBlurTarget({ name, children }: { name: string; children: ReactNode }) {
  const registry = useContext(TabBlurRegistryContext)
  const ref = useRef<ComponentRef<typeof View> | null>(null)

  useEffect(() => {
    if (!registry) return undefined
    return registry.register(name, ref)
  }, [registry, name])

  return (
    <BlurTargetView ref={ref} collapsable={false} style={styles.fill}>
      {children}
    </BlurTargetView>
  )
}

/** 底栏用它拿到「当前 tab」的 BlurTarget ref（tab 切换 / 首次懒加载挂载后自动刷新） */
export function useTabBlurTarget(name: string): TabBlurTargetRef | null {
  const registry = useContext(TabBlurRegistryContext)
  const [, force] = useState(0)

  useEffect(() => {
    if (!registry) return undefined
    return registry.subscribe(() => force((value) => value + 1))
  }, [registry])

  return registry?.get(name) ?? null
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
})

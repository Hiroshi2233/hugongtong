import { useCallback, useEffect } from 'react'
import { AppState } from 'react-native'
import { useApp } from '../state/AppProvider'
import { loadGuardSettings, syncGuard } from '../services/classGuard'

/**
 * 不渲染任何东西：只要课表 / 作息 / 开学日期 / 设置变了，或者 App 回到前台，
 * 就把「上课静音 / 课前提醒」的整学期计划重新交给原生服务。
 */
export function ClassGuardBridge() {
  const { hydrated, courses, schedule, semesterStart } = useApp()

  const sync = useCallback(() => {
    void (async () => {
      const settings = await loadGuardSettings()
      await syncGuard(settings, courses, schedule, semesterStart)
    })()
  }, [courses, schedule, semesterStart])

  useEffect(() => {
    if (hydrated) sync()
  }, [hydrated, sync])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync()
    })
    return () => sub.remove()
  }, [sync])

  return null
}

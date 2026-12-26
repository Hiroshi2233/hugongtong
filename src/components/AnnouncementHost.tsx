import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Linking } from 'react-native'
import { router } from 'expo-router'
import { appAlert } from './AppDialog'
import { showToast } from './Toast'
import { AnnouncementModal } from './AnnouncementModal'
import {
  ANNOUNCEMENT_ROUTE_OPTIONS,
  fetchAnnouncement,
  getMutedAnnouncementId,
  isAdminUnlocked,
  muteAnnouncement,
  type Announcement,
  type AnnouncementAction,
} from '../services/announcement'

const REFRESH_GAP_MS = 60 * 1000

export function AnnouncementHost() {
  const [visible, setVisible] = useState<Announcement | null>(null)
  const [adminDevice, setAdminDevice] = useState(false)
  const shownRef = useRef<Set<string>>(new Set())
  const fetchedAtRef = useRef(0)
  const busyRef = useRef(false)
  const mountedRef = useRef(true)

  const load = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    fetchedAtRef.current = Date.now()
    try {
      const [announcement, mutedId, adminUnlocked] = await Promise.all([
        fetchAnnouncement(),
        getMutedAnnouncementId(),
        isAdminUnlocked(),
      ])
      if (!mountedRef.current) return
      setAdminDevice(adminUnlocked)
      if (!announcement || !announcement.enabled) return
      if (announcement.id === mutedId) return
      if (shownRef.current.has(announcement.id)) return
      shownRef.current.add(announcement.id)
      setVisible(announcement)
    } finally {
      busyRef.current = false
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const timer = setTimeout(() => {
      void load()
    }, 500)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      if (Date.now() - fetchedAtRef.current < REFRESH_GAP_MS) return
      void load()
    })
    return () => {
      mountedRef.current = false
      clearTimeout(timer)
      subscription.remove()
    }
  }, [load])

  const handleClose = (mute: boolean) => {
    const current = visible
    setVisible(null)
    if (mute && current) {
      void muteAnnouncement(current.id)
      showToast('已设为不再提醒')
    } else {
      showToast('已确认')
    }
  }

  const handleAction = (action: AnnouncementAction) => {
    if (action.type === 'webview') {
      router.push({
        pathname: '/webview',
        params: { url: action.value, title: action.label },
      })
      return
    }
    if (action.type === 'external') {
      void Linking.openURL(action.value).catch(() => {
        appAlert('无法打开链接', '请检查链接是否正确，或稍后重试。')
      })
      return
    }
    if (action.type === 'route') {
      const option = ANNOUNCEMENT_ROUTE_OPTIONS.find(
        (item) => item.route === action.value,
      )
      if (!option) return
      if (option.route.includes('/utility')) {
        router.push({ pathname: '/(tabs)/life', params: { segment: 'water' } })
        return
      }
      if (option.route.includes('/charge')) {
        router.push({ pathname: '/(tabs)/life', params: { segment: 'charge' } })
        return
      }
      router.push(option.route as never)
      return
    }
  }

  const handleInlineLink = (url: string) => {
    if (!/^https?:\/\//i.test(url)) return
    router.push({ pathname: '/webview', params: { url, title: '公告链接' } })
  }

  if (!visible) return null
  return (
    <AnnouncementModal
      announcement={visible}
      onClose={handleClose}
      onAction={handleAction}
      onInlineLink={handleInlineLink}
      adminClose={adminDevice}
    />
  )
}

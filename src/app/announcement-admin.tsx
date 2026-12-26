import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  Bold,
  ChevronDown,
  ChevronUp,
  Eye,
  Italic,
  KeyRound,
  Link2,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../components/AppDialog'
import { AnnouncementModal } from '../components/AnnouncementModal'
import { GlassSegmented } from '../components/PaperUI'
import { SquareColorPicker } from '../components/SquareColorPicker'
import { showToast } from '../components/Toast'
import { BannerStrip } from '../components/TimetableBanner'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import {
  PAPER_BODY_FONT,
  PAPER_LABEL_FONT,
  PAPER_RADIUS,
  PAPER_SERIF_FONT,
  PAPER_TYPE,
} from '../theme/paper'
import { normalizeHexColor, parseRichText, readableTextColor } from '../utils/richText'
import {
  ANNOUNCEMENT_ACTION_TYPES,
  ANNOUNCEMENT_ROUTE_OPTIONS,
  emptyAnnouncement,
  fetchRemoteAnnouncementForAdmin,
  isAdminUnlocked,
  loadAnnouncementDraft,
  newAction,
  publishAnnouncement,
  readGithubToken,
  saveAnnouncementDraft,
  saveGithubToken,
  setAdminUnlocked,
  validateAnnouncementForPublish,
  verifyAdminPasscode,
  verifyGithubToken,
  type Announcement,
  type AnnouncementAction,
  type AnnouncementActionType,
} from '../services/announcement'
import {
  DEFAULT_BANNER_BG,
  DEFAULT_BANNER_TEXT,
  emptyBanner,
  fetchRemoteBannerForAdmin,
  loadBannerDraft,
  publishBanner,
  saveBannerDraft,
  validateBannerForPublish,
  type TimetableBanner,
} from '../services/banner'
import {
  defaultDonationConfig,
  fetchRemoteDonationForAdmin,
  loadDonationDraft,
  publishDonationConfig,
  saveDonationDraft,
  validateDonationConfig,
  type DonationConfig,
} from '../services/donation'

const RICH_SIZES = [12, 14, 16, 18, 22]

const CONTENT_COLORS = [
  { name: '红', value: '#e11d48' },
  { name: '橙', value: '#c7771c' },
  { name: '绿', value: '#2a8a5f' },
  { name: '蓝', value: '#2f6fd0' },
  { name: '紫', value: '#7c5cd6' },
  { name: '灰', value: '#6e675b' },
]

function formatTime(timestamp: number): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

export default function AnnouncementAdminScreen() {
  const { colors, mode } = useTheme()
  const styles = useMemo(() => createStyles(colors), [colors])
  const insets = useSafeAreaInsets()

  const [booted, setBooted] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [passcode, setPasscode] = useState('')
  const [unlockError, setUnlockError] = useState<string | null>(null)

  const [token, setToken] = useState('')
  const [tokenLogin, setTokenLogin] = useState('')
  const [tokenInput, setTokenInput] = useState('')
  const [editingToken, setEditingToken] = useState(false)
  const [tokenBusy, setTokenBusy] = useState(false)

  const [draft, setDraft] = useState<Announcement>(emptyAnnouncement)
  const [draftLoaded, setDraftLoaded] = useState(false)
  const [remoteInfo, setRemoteInfo] = useState<Announcement | null>(null)
  const [loadingRemote, setLoadingRemote] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [previewVisible, setPreviewVisible] = useState(false)
  const savedDraftRef = useRef('')
  const contentSelRef = useRef({ start: 0, end: 0 })
  const [linkPanelOpen, setLinkPanelOpen] = useState(false)
  const [colorPanelOpen, setColorPanelOpen] = useState(false)
  const [customColorOpen, setCustomColorOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkText, setLinkText] = useState('')

  const [richColor, setRichColor] = useState('#e11d48')
  const [tab, setTab] = useState<'announcement' | 'banner' | 'donation'>('announcement')
  const [bannerDraft, setBannerDraft] = useState<TimetableBanner>(emptyBanner)
  const [bannerDraftLoaded, setBannerDraftLoaded] = useState(false)
  const savedBannerDraftRef = useRef('')
  const [bannerRemoteInfo, setBannerRemoteInfo] = useState<TimetableBanner | null>(null)
  const [bannerLoadingRemote, setBannerLoadingRemote] = useState(false)
  const [bannerPublishing, setBannerPublishing] = useState(false)
  const [donationDraft, setDonationDraft] = useState<DonationConfig>(() => defaultDonationConfig())
  const [donationLoaded, setDonationLoaded] = useState(false)
  const [donationRemoteInfo, setDonationRemoteInfo] = useState<DonationConfig | null>(null)
  const [donationLoadingRemote, setDonationLoadingRemote] = useState(false)
  const [donationPublishing, setDonationPublishing] = useState(false)
  const savedDonationDraftRef = useRef('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [isUnlocked, storedDraft, storedBannerDraft, storedDonationDraft, storedToken] = await Promise.all([
        isAdminUnlocked(),
        loadAnnouncementDraft(),
        loadBannerDraft(),
        loadDonationDraft(),
        readGithubToken(),
      ])
      if (cancelled) return
      setUnlocked(isUnlocked)
      setDraft(storedDraft)
      savedDraftRef.current = JSON.stringify(storedDraft)
      setDraftLoaded(true)
      setBannerDraft(storedBannerDraft)
      savedBannerDraftRef.current = JSON.stringify(storedBannerDraft)
      setBannerDraftLoaded(true)
      setDonationDraft(storedDonationDraft)
      savedDonationDraftRef.current = JSON.stringify(storedDonationDraft)
      setDonationLoaded(true)
      setToken(storedToken)
      if (isUnlocked && storedToken) {
        void verifyGithubToken(storedToken)
          .then((login) => {
            if (!cancelled) setTokenLogin(login)
          })
          .catch(() => undefined)
      }
      setBooted(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!draftLoaded) return
    const serialized = JSON.stringify(draft)
    if (serialized === savedDraftRef.current) return
    const timer = setTimeout(() => {
      savedDraftRef.current = serialized
      void saveAnnouncementDraft(draft)
    }, 300)
    return () => clearTimeout(timer)
  }, [draft, draftLoaded])

  useEffect(() => {
    if (!bannerDraftLoaded) return
    const serialized = JSON.stringify(bannerDraft)
    if (serialized === savedBannerDraftRef.current) return
    const timer = setTimeout(() => {
      savedBannerDraftRef.current = serialized
      void saveBannerDraft(bannerDraft)
    }, 300)
    return () => clearTimeout(timer)
  }, [bannerDraft, bannerDraftLoaded])

  useEffect(() => {
    if (!donationLoaded) return
    const serialized = JSON.stringify(donationDraft)
    if (serialized === savedDonationDraftRef.current) return
    const timer = setTimeout(() => {
      savedDonationDraftRef.current = serialized
      void saveDonationDraft(donationDraft)
    }, 300)
    return () => clearTimeout(timer)
  }, [donationDraft, donationLoaded])

  const updateDonationDraft = useCallback((patch: Partial<DonationConfig>) => {
    setDonationDraft((prev) => ({ ...prev, ...patch }))
  }, [])

  const updateDraft = useCallback((patch: Partial<Announcement>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
  }, [])

  const updateBannerDraft = useCallback((patch: Partial<TimetableBanner>) => {
    setBannerDraft((prev) => ({ ...prev, ...patch }))
  }, [])

  const wrapContent = useCallback((open: string, close: string, placeholder: string) => {
    setDraft((prev) => {
      const content = prev.content
      const sel = contentSelRef.current
      const start = Math.max(0, Math.min(sel.start, content.length))
      const end = Math.max(start, Math.min(sel.end, content.length))
      const selected = content.slice(start, end)
      const inner = selected || placeholder
      const next = `${content.slice(0, start)}${open}${inner}${close}${content.slice(end)}`
      const caretStart = start + open.length
      contentSelRef.current = { start: caretStart, end: caretStart + inner.length }
      return { ...prev, content: next }
    })
  }, [])

  const insertContentLink = useCallback(() => {
    const url = linkUrl.trim()
    if (!/^https?:\/\/[^\s]+$/i.test(url)) {
      appAlert('链接格式不正确', '链接需要以 http:// 或 https:// 开头。')
      return
    }
    setDraft((prev) => {
      const content = prev.content
      const sel = contentSelRef.current
      const start = Math.max(0, Math.min(sel.start, content.length))
      const end = Math.max(start, Math.min(sel.end, content.length))
      const selected = content.slice(start, end)
      const label = linkText.trim() || selected || '点击查看'
      const open = `[link=${url}]`
      const next = `${content.slice(0, start)}${open}${label}[/link]${content.slice(end)}`
      const caretStart = start + open.length
      contentSelRef.current = { start: caretStart, end: caretStart + label.length }
      return { ...prev, content: next }
    })
    setLinkPanelOpen(false)
    setLinkUrl('')
    setLinkText('')
  }, [linkText, linkUrl])

  const updateAction = useCallback(
    (id: string, patch: Partial<AnnouncementAction>) => {
      setDraft((prev) => ({
        ...prev,
        actions: prev.actions.map((action) =>
          action.id === id ? { ...action, ...patch } : action,
        ),
      }))
    },
    [],
  )

  const addAction = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      actions: [...prev.actions, newAction()],
    }))
  }, [])

  const removeAction = useCallback((id: string) => {
    setDraft((prev) => ({
      ...prev,
      actions: prev.actions.filter((action) => action.id !== id),
    }))
  }, [])

  const moveAction = useCallback((id: string, direction: -1 | 1) => {
    setDraft((prev) => {
      const index = prev.actions.findIndex((action) => action.id === id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= prev.actions.length) return prev
      const actions = [...prev.actions]
      const [item] = actions.splice(index, 1)
      actions.splice(target, 0, item)
      return { ...prev, actions }
    })
  }, [])

  const handleUnlock = () => {
    if (!verifyAdminPasscode(passcode)) {
      setUnlockError('管理口令不正确')
      showToast('管理口令不正确')
      return
    }
    setUnlockError(null)
    setPasscode('')
    showToast('管理员验证成功')
    void setAdminUnlocked(true).then(() => setUnlocked(true))
  }

  const handleLock = () => {
    void setAdminUnlocked(false).then(() => {
      setUnlocked(false)
      router.back()
    })
  }

  const handleSaveToken = async () => {
    const value = tokenInput.trim()
    if (!value) {
      appAlert('缺少令牌', '请粘贴 GitHub 令牌后再保存。')
      return
    }
    setTokenBusy(true)
    try {
      const login = await verifyGithubToken(value)
      await saveGithubToken(value)
      setToken(value)
      setTokenLogin(login)
      setTokenInput('')
      setEditingToken(false)
      showToast(`令牌已保存 @${login}`)
      appAlert('令牌已保存', `已验证 GitHub 账号 @${login}，令牌只保存在本机安全存储中。`)
    } catch (err) {
      appAlert('令牌验证失败', err instanceof Error ? err.message : '请检查令牌后重试。')
    } finally {
      setTokenBusy(false)
    }
  }

  const handleClearToken = () => {
    appAlert('清除 GitHub 令牌', '清除后需要重新填写令牌才能发布公告。', [
      { text: '取消', style: 'cancel' },
      {
        text: '清除',
        style: 'destructive',
        onPress: () => {
          void saveGithubToken('').then(() => {
            setToken('')
            setTokenLogin('')
            setTokenInput('')
            setEditingToken(false)
            showToast('已清除 GitHub 令牌')
          })
        },
      },
    ])
  }

  const handleLoadRemote = async () => {
    if (!token) {
      appAlert('尚未配置令牌', '请先在上方填写并保存 GitHub 令牌。')
      return
    }
    setLoadingRemote(true)
    try {
      const result = await fetchRemoteAnnouncementForAdmin(token)
      if (!result.announcement) {
        setRemoteInfo(null)
        appAlert('线上暂无公告', 'GitHub 仓库里还没有发布过公告，可以把当前内容直接发布为第一篇公告。')
        return
      }
      setRemoteInfo(result.announcement)
      setDraft(result.announcement)
      savedDraftRef.current = ''
      appAlert(
        '已读取线上公告',
        `「${result.announcement.title}」\n状态：${result.announcement.enabled ? '启用中' : '已停用'}${
          result.announcement.publishedAt
            ? `\n发布时间：${formatTime(result.announcement.publishedAt)}`
            : ''
        }`,
      )
    } catch (err) {
      appAlert('读取失败', err instanceof Error ? err.message : '请稍后重试。')
    } finally {
      setLoadingRemote(false)
    }
  }

  const handlePublish = async () => {
    if (!token) {
      appAlert('尚未配置令牌', '请先在上方填写并保存 GitHub 令牌，再发布公告。')
      return
    }
    const problem = validateAnnouncementForPublish(draft)
    if (problem) {
      appAlert('无法发布', problem)
      return
    }
    setPublishing(true)
    try {
      const published = await publishAnnouncement(draft, token)
      setDraft(published)
      savedDraftRef.current = ''
      setRemoteInfo(published)
      showToast('公告已发布')
      appAlert(
        '公告已发布',
        `「${published.title}」\n状态：${published.enabled ? '用户端将弹出此公告' : '已停用，用户端不会弹出'}\n发布时间：${formatTime(
          published.publishedAt,
        )}\n\n用户重新打开应用或回到前台即可收到；每次发布都是新公告，之前选择过“不再提醒”的用户也会再次看到。`,
      )
    } catch (err) {
      appAlert('发布失败', err instanceof Error ? err.message : '请稍后重试。')
    } finally {
      setPublishing(false)
    }
  }

  const handleLoadRemoteBanner = async () => {
    if (!token) {
      appAlert('尚未配置令牌', '请先在上方填写并保存 GitHub 令牌。')
      return
    }
    setBannerLoadingRemote(true)
    try {
      const result = await fetchRemoteBannerForAdmin(token)
      if (!result.banner) {
        setBannerRemoteInfo(null)
        appAlert('线上暂无横幅', 'GitHub 仓库里还没有发布过顶部横幅，可以把当前内容直接发布。')
        return
      }
      setBannerRemoteInfo(result.banner)
      setBannerDraft(result.banner)
      savedBannerDraftRef.current = ''
      appAlert(
        '已读取线上横幅',
        `「${result.banner.text}」
状态：${result.banner.enabled ? '启用中' : '已停用'}${
          result.banner.publishedAt
            ? `
发布时间：${formatTime(result.banner.publishedAt)}`
            : ''
        }`,
      )
    } catch (err) {
      appAlert('读取失败', err instanceof Error ? err.message : '请稍后重试。')
    } finally {
      setBannerLoadingRemote(false)
    }
  }

  const handlePublishBanner = async () => {
    if (!token) {
      appAlert('尚未配置令牌', '请先在上方填写并保存 GitHub 令牌，再发布横幅。')
      return
    }
    const problem = validateBannerForPublish(bannerDraft)
    if (problem) {
      appAlert('无法发布', problem)
      return
    }
    setBannerPublishing(true)
    try {
      const published = await publishBanner(bannerDraft, token)
      setBannerDraft(published)
      savedBannerDraftRef.current = ''
      setBannerRemoteInfo(published)
      showToast('横幅已发布')
      appAlert(
        '横幅已发布',
        `「${published.text}」
状态：${published.enabled ? '将显示在今日页顶部' : '已停用，用户端不显示'}
发布时间：${formatTime(
          published.publishedAt,
        )}

每次发布都会生成新的横幅编号，之前关闭过横幅的用户也会重新看到。`,
      )
    } catch (err) {
      appAlert('发布失败', err instanceof Error ? err.message : '请稍后重试。')
    } finally {
      setBannerPublishing(false)
    }
  }

  const handleLoadRemoteDonation = async () => {
    if (!token) {
      appAlert('尚未配置令牌', '请先在上方填写并保存 GitHub 令牌。')
      return
    }
    setDonationLoadingRemote(true)
    try {
      const result = await fetchRemoteDonationForAdmin(token)
      if (!result) {
        setDonationRemoteInfo(null)
        showToast('线上暂无捐助按钮配置')
        return
      }
      setDonationRemoteInfo(result)
      setDonationDraft(result)
      savedDonationDraftRef.current = ''
      showToast('已读取线上捐助配置')
    } catch (err) {
      appAlert('读取失败', err instanceof Error ? err.message : '请稍后重试。')
    } finally {
      setDonationLoadingRemote(false)
    }
  }

  const handlePublishDonation = async () => {
    if (!token) {
      appAlert('尚未配置令牌', '请先在上方填写并保存 GitHub 令牌，再发布捐助按钮。')
      return
    }
    const problem = validateDonationConfig(donationDraft)
    if (problem) {
      appAlert('无法发布', problem)
      return
    }
    setDonationPublishing(true)
    try {
      const published = await publishDonationConfig(donationDraft, token)
      setDonationDraft(published)
      savedDonationDraftRef.current = ''
      setDonationRemoteInfo(published)
      showToast(published.hidden ? '已发布并隐藏捐助按钮' : '捐助按钮已发布')
    } catch (err) {
      appAlert('发布失败', err instanceof Error ? err.message : '请稍后重试。')
    } finally {
      setDonationPublishing(false)
    }
  }

  const statusBarStyle = mode === 'dark' ? 'light' : 'dark'

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <PressableScale
        onPress={() => router.back()}
        hitSlop={10}
        style={[styles.iconBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
      >
        <ArrowLeft size={19} color={colors.text} />
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.headerMicro, { color: colors.muted }]}>管理员 · 发布后台</Text>
        <Text style={[styles.headerTitle, { color: colors.text }]}>公告管理</Text>
      </View>
      {unlocked ? (
        <PressableScale
          onPress={handleLock}
          hitSlop={10}
          style={[styles.lockBtn, { backgroundColor: colors.glass, borderColor: colors.glassBorder }]}
        >
          <Lock size={13} color={colors.muted} />
          <Text style={[styles.lockText, { color: colors.muted }]}>锁定</Text>
        </PressableScale>
      ) : null}
    </View>
  )

  if (!booted) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <StatusBar style={statusBarStyle} />
        {header}
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.indigo} />
        </View>
      </View>
    )
  }

  if (!unlocked) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <StatusBar style={statusBarStyle} />
        {header}
        <ScrollView
          contentContainerStyle={{
            padding: 18,
            paddingBottom: insets.bottom + 30,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.gateCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <View style={[styles.gateIcon, { backgroundColor: colors.indigoSoft }]}>
              <KeyRound size={24} color={colors.indigo} />
            </View>
            <Text style={[styles.gateTitle, { color: colors.text }]}>管理员验证</Text>
            <Text style={[styles.gateSub, { color: colors.muted }]}>
              输入管理口令后可编辑并发布公告；普通用户无法进入此页面。
            </Text>
            <TextInput
              value={passcode}
              onChangeText={(text) => {
                setPasscode(text)
                if (unlockError) setUnlockError(null)
              }}
              placeholder="管理口令"
              placeholderTextColor={colors.subtle}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={handleUnlock}
              style={[
                styles.input,
                styles.gateInput,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: unlockError ? colors.red : colors.line,
                  color: colors.text,
                },
              ]}
            />
            {unlockError ? (
              <Text style={[styles.errorText, { color: colors.red }]}>{unlockError}</Text>
            ) : null}
            <PressableScale
              onPress={handleUnlock}
              disabled={!passcode.trim()}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.gateBtn,
                { backgroundColor: colors.indigo },
                (!passcode.trim() || pressed) && { opacity: 0.72 },
              ]}
            >
              <Text style={[styles.primaryText, { color: colors.onAccent }]}>进入公告管理</Text>
            </PressableScale>
          </View>
        </ScrollView>
      </View>
    )
  }

  const previewAnnouncement: Announcement = {
    ...draft,
    id: draft.id || 'preview',
    title: draft.title.trim() || '公告标题',
    content: draft.content.trim() || '这里显示公告正文内容。',
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={statusBarStyle} />
      {header}
      <ScrollView
        contentContainerStyle={{
          padding: 14,
          paddingBottom: insets.bottom + 40,
          gap: 12,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>GitHub 发布通道</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            公告保存在 GitHub 仓库 Hiroshi2233/hugongtong 的 announcements/current.json，
            用户端自动读取。令牌只保存在本机安全存储，不会写入安装包或公开仓库。
          </Text>

          {token && !editingToken ? (
            <View style={styles.tokenRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.tokenState, { color: colors.green }]}>
                  已保存令牌{tokenLogin ? ` · @${tokenLogin}` : ''}
                </Text>
                <Text style={[styles.tokenHint, { color: colors.muted }]} numberOfLines={1}>
                  需要该仓库的 Contents 读写权限（Fine-grained token）
                </Text>
              </View>
              <PressableScale
                onPress={() => {
                  setTokenInput('')
                  setEditingToken(true)
                }}
                style={[styles.smallBtn, { backgroundColor: colors.indigoSoft }]}
              >
                <Text style={[styles.smallBtnText, { color: colors.indigo }]}>更换</Text>
              </PressableScale>
              <PressableScale
                onPress={handleClearToken}
                style={[styles.smallBtn, { backgroundColor: colors.redSoft }]}
              >
                <Text style={[styles.smallBtnText, { color: colors.red }]}>清除</Text>
              </PressableScale>
            </View>
          ) : (
            <>
              <TextInput
                value={tokenInput}
                onChangeText={setTokenInput}
                placeholder="粘贴 GitHub Fine-grained 令牌（github_pat_...）"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                multiline
                style={[
                  styles.input,
                  styles.tokenInput,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.line,
                    color: colors.text,
                  },
                ]}
              />
              <Text style={[styles.tokenHint, { color: colors.muted }]}>
                在 GitHub → Settings → Developer settings → Personal access tokens →
                Fine-grained tokens 创建，仓库选择 Hiroshi2233/hugongtong，
                权限 Repository permissions → Contents 设为 Read and write。
              </Text>
              <View style={styles.tokenActions}>
                <PressableScale
                  onPress={() => void handleSaveToken()}
                  disabled={tokenBusy}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    { backgroundColor: colors.indigo },
                    (tokenBusy || pressed) && { opacity: 0.75 },
                  ]}
                >
                  <Text style={[styles.secondaryText, { color: colors.onAccent }]}>
                    {tokenBusy ? '验证中…' : '保存并验证令牌'}
                  </Text>
                </PressableScale>
                {token || editingToken ? (
                  <PressableScale
                    onPress={() => {
                      setEditingToken(false)
                      setTokenInput('')
                    }}
                    style={[styles.secondaryBtn, { backgroundColor: colors.surfaceAlt }]}
                  >
                    <Text style={[styles.secondaryText, { color: colors.muted }]}>取消</Text>
                  </PressableScale>
                ) : null}
              </View>
            </>
          )}

          {remoteInfo ? (
            <View style={[styles.remoteBox, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.remoteTitle, { color: colors.text }]}>
                线上当前：{remoteInfo.title}
              </Text>
              <Text style={[styles.remoteSub, { color: colors.muted }]}>
                状态：{remoteInfo.enabled ? '启用中' : '已停用'}
                {remoteInfo.publishedAt ? ` · 发布于 ${formatTime(remoteInfo.publishedAt)}` : ''}
              </Text>
            </View>
          ) : null}
        </View>

        <GlassSegmented<'announcement' | 'banner' | 'donation'>
          options={[
            { value: 'announcement', label: '公告弹窗' },
            { value: 'banner', label: '顶部横幅' },
            { value: 'donation', label: '捐助按钮' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'announcement' ? (
          <>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>公告内容</Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.fieldTitle, { color: colors.text }]}>启用公告</Text>
              <Text style={[styles.fieldSub, { color: colors.muted }]}>
                关闭后发布即下线，用户端不再弹出
              </Text>
            </View>
            <Switch
              value={draft.enabled}
              onValueChange={(value) => updateDraft({ enabled: value })}
              trackColor={{ false: colors.line, true: colors.indigo }}
              thumbColor={colors.surface}
            />
          </View>

          <Text style={[styles.label, { color: colors.muted }]}>标题</Text>
          <TextInput
            value={draft.title}
            onChangeText={(text) => updateDraft({ title: text })}
            placeholder="例如：湖工通 v1.0.21 更新说明"
            placeholderTextColor={colors.subtle}
            maxLength={80}
            style={[
              styles.input,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.line,
                color: colors.text,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.muted }]}>标题样式</Text>
          <View style={styles.richToolbar}>
            {[15, 17, 19, 21, 24].map((size) => {
              const active = (draft.titleSize || 17) === size
              return (
                <PressableScale
                  key={size}
                  onPress={() => updateDraft({ titleSize: size })}
                  style={[
                    styles.toolBtn,
                    {
                      backgroundColor: active ? colors.indigoSoft : colors.surfaceAlt,
                      borderColor: active ? colors.indigo : colors.line,
                    },
                  ]}
                >
                  <Text style={[styles.toolBtnText, { color: active ? colors.indigo : colors.text, fontSize: 10 }]}>
                    {size}
                  </Text>
                </PressableScale>
              )
            })}
            <PressableScale
              onPress={() => updateDraft({ titleBold: draft.titleBold === false })}
              style={[
                styles.toolBtn,
                {
                  backgroundColor: draft.titleBold !== false ? colors.indigoSoft : colors.surfaceAlt,
                  borderColor: draft.titleBold !== false ? colors.indigo : colors.line,
                },
              ]}
            >
              <Bold size={14} color={draft.titleBold !== false ? colors.indigo : colors.text} />
            </PressableScale>
            <PressableScale
              onPress={() => updateDraft({ titleItalic: !draft.titleItalic })}
              style={[
                styles.toolBtn,
                {
                  backgroundColor: draft.titleItalic ? colors.indigoSoft : colors.surfaceAlt,
                  borderColor: draft.titleItalic ? colors.indigo : colors.line,
                },
              ]}
            >
              <Italic size={14} color={draft.titleItalic ? colors.indigo : colors.text} />
            </PressableScale>
          </View>
          <SquareColorPicker
            label="标题颜色"
            value={draft.titleColor || colors.text}
            onChange={(hex) => updateDraft({ titleColor: hex })}
            colors={colors}
          />

          <View style={styles.labelRow}>
            <Text style={[styles.label, { color: colors.muted }]}>正文（支持文字样式）</Text>
            <Text style={[styles.labelCount, { color: colors.subtle }]}>{draft.content.length}/4000</Text>
          </View>
          <View style={styles.richToolbar}>
            <PressableScale
              onPress={() => wrapContent('[b]', '[/b]', '加粗文字')}
              style={[styles.toolBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
            >
              <Bold size={14} color={colors.text} />
            </PressableScale>
            <PressableScale
              onPress={() => wrapContent('[i]', '[/i]', '斜体文字')}
              style={[styles.toolBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
            >
              <Italic size={14} color={colors.text} />
            </PressableScale>
            <PressableScale
              onPress={() => setLinkPanelOpen((open) => !open)}
              style={[
                styles.toolBtn,
                styles.toolBtnWide,
                {
                  backgroundColor: linkPanelOpen ? colors.indigoSoft : colors.surfaceAlt,
                  borderColor: linkPanelOpen ? colors.indigo : colors.line,
                },
              ]}
            >
              <Link2 size={13} color={linkPanelOpen ? colors.indigo : colors.text} />
              <Text style={[styles.toolBtnText, { color: linkPanelOpen ? colors.indigo : colors.text }]}>链接</Text>
            </PressableScale>
            <PressableScale
              onPress={() => {
                setColorPanelOpen((open) => !open)
                if (colorPanelOpen) setCustomColorOpen(false)
              }}
              style={[
                styles.toolBtn,
                styles.toolBtnWide,
                {
                  backgroundColor: colorPanelOpen ? colors.indigoSoft : colors.surfaceAlt,
                  borderColor: colorPanelOpen ? colors.indigo : colors.line,
                },
              ]}
            >
              <Palette size={13} color={colorPanelOpen ? colors.indigo : colors.text} />
              <Text style={[styles.toolBtnText, { color: colorPanelOpen ? colors.indigo : colors.text }]}>
                颜色
              </Text>
            </PressableScale>
            <View style={[styles.toolDivider, { backgroundColor: colors.line }]} />
            {RICH_SIZES.map((size) => (
              <PressableScale
                key={size}
                onPress={() => wrapContent(`[size=${size}]`, '[/size]', '文字')}
                style={[styles.toolBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
              >
                <Text style={[styles.toolBtnText, { color: colors.text, fontSize: 10 }]}>{size}</Text>
              </PressableScale>
            ))}
          </View>
          {colorPanelOpen ? (
            <View style={[styles.linkPanel, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}>
              <View style={styles.colorRow}>
                {CONTENT_COLORS.map((item) => {
                  const active = richColor.toLowerCase() === item.value.toLowerCase()
                  return (
                    <PressableScale
                      key={item.value}
                      scaleTo={0.88}
                      accessibilityLabel={`${item.name}色文字`}
                      onPress={() => {
                        setRichColor(item.value)
                        wrapContent(`[color=${item.value}]`, '[/color]', '彩色文字')
                      }}
                      style={[
                        styles.colorDot,
                        {
                          backgroundColor: item.value,
                          borderColor: active ? colors.indigo : colors.line,
                        },
                        active && styles.colorDotActive,
                      ]}
                    />
                  )
                })}
              </View>
              <PressableScale
                onPress={() => setCustomColorOpen((open) => !open)}
                style={[styles.smallBtn, { backgroundColor: colors.surface, borderColor: colors.line, alignSelf: 'flex-start' }]}
              >
                <Text style={[styles.smallBtnText, { color: colors.muted }]}>
                  {customColorOpen ? '收起自定义颜色' : '自定义颜色'}
                </Text>
              </PressableScale>
              {customColorOpen ? (
                <>
                  <SquareColorPicker
                    label="正文文字颜色"
                    value={richColor}
                    onChange={setRichColor}
                    colors={colors}
                  />
                  <PressableScale
                    onPress={() => wrapContent(`[color=${richColor}]`, '[/color]', '彩色文字')}
                    style={[styles.secondaryBtn, { backgroundColor: colors.indigo }]}
                  >
                    <Text style={[styles.secondaryText, { color: colors.onAccent }]}>
                      应用该颜色到选中文字
                    </Text>
                  </PressableScale>
                </>
              ) : null}
            </View>
          ) : null}
          {linkPanelOpen ? (
            <View style={[styles.linkPanel, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}>
              <TextInput
                value={linkUrl}
                onChangeText={setLinkUrl}
                placeholder="链接地址 https://..."
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.line, color: colors.text }]}
              />
              <TextInput
                value={linkText}
                onChangeText={setLinkText}
                placeholder="显示文字（留空则用选中的文字）"
                placeholderTextColor={colors.subtle}
                maxLength={60}
                style={[styles.input, styles.linkInputGap, { backgroundColor: colors.surface, borderColor: colors.line, color: colors.text }]}
              />
              <View style={styles.linkActions}>
                <PressableScale
                  onPress={insertContentLink}
                  style={[styles.secondaryBtn, { backgroundColor: colors.indigo, flex: 1 }]}
                >
                  <Text style={[styles.secondaryText, { color: colors.onAccent }]}>插入链接</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => {
                    setLinkPanelOpen(false)
                    setLinkUrl('')
                    setLinkText('')
                  }}
                  style={[styles.secondaryBtn, { backgroundColor: colors.surface, flex: 1 }]}
                >
                  <Text style={[styles.secondaryText, { color: colors.muted }]}>取消</Text>
                </PressableScale>
              </View>
            </View>
          ) : null}
          <TextInput
            value={draft.content}
            onChangeText={(text) => updateDraft({ content: text })}
            onSelectionChange={(event) => {
              contentSelRef.current = event.nativeEvent.selection
            }}
            placeholder="支持换行，建议分条写清楚更新内容或通知事项。"
            placeholderTextColor={colors.subtle}
            multiline
            maxLength={4000}
            textAlignVertical="top"
            style={[
              styles.input,
              styles.contentInput,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.line,
                color: colors.text,
              },
            ]}
          />
          <Text style={[styles.richHint, { color: colors.muted }]}>
            在正文里选中文字后点上方按钮即可套用样式；未选中时会插入占位文字，再改文字即可。
          </Text>

          <View style={[styles.previewBox, { backgroundColor: colors.glass, borderColor: colors.line }]}>
            <Text style={[styles.previewCaption, { color: colors.subtle }]}>实时预览</Text>
            <Text
              numberOfLines={2}
              style={[
                styles.previewTitle,
                {
                  color: readableTextColor(
                    draft.titleColor,
                    colors.background,
                    colors.text,
                    4.5,
                  ),
                  fontSize: Math.min(Math.max(draft.titleSize || 17, 15), 24),
                  fontWeight: draft.titleBold === false ? '600' : '700',
                  fontStyle: draft.titleItalic ? 'italic' : 'normal',
                },
              ]}
            >
              {draft.title.trim() || '公告标题'}
            </Text>
            <Text style={[styles.previewBody, { color: colors.text }]}>
              {draft.content.trim()
                ? parseRichText(draft.content).map((span, index) => {
                    const spanStyle: {
                      fontWeight?: '700'
                      fontStyle?: 'italic'
                      fontSize?: number
                      lineHeight?: number
                      color?: string
                      textDecorationLine?: 'underline'
                    } = {}
                    if (span.style.bold) spanStyle.fontWeight = '700'
                    if (span.style.italic) spanStyle.fontStyle = 'italic'
                    if (span.style.size) {
                      spanStyle.fontSize = span.style.size
                      spanStyle.lineHeight = Math.round(span.style.size * 1.55)
                    }
                    if (span.style.color) {
                      spanStyle.color = readableTextColor(
                        span.style.color,
                        colors.background,
                        colors.text,
                        4.5,
                      )
                    }
                    if (span.style.link) {
                      spanStyle.color =
                        spanStyle.color ??
                        readableTextColor(colors.indigo, colors.background, colors.text, 3)
                      spanStyle.textDecorationLine = 'underline'
                    }
                    return (
                      <Text key={`${index}-${span.text.length}`} style={spanStyle}>
                        {span.text}
                      </Text>
                    )
                  })
                : '这里会实时显示正文效果。'}
            </Text>
          </View>

          <View style={[styles.switchRow, styles.switchRowDivider, { borderTopColor: colors.line }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.fieldTitle, { color: colors.text }]}>允许“不再提醒”</Text>
              <Text style={[styles.fieldSub, { color: colors.muted }]}>
                用户点击后不再弹出本条公告，直到你发布下一条新公告
              </Text>
            </View>
            <Switch
              value={draft.allowNever}
              onValueChange={(value) => updateDraft({ allowNever: value })}
              trackColor={{ false: colors.line, true: colors.indigo }}
              thumbColor={colors.surface}
            />
          </View>

          <View style={[styles.switchRow, styles.switchRowDivider, { borderTopColor: colors.line }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.fieldTitle, { color: colors.text }]}>显示右上角关闭叉号</Text>
              <Text style={[styles.fieldSub, { color: colors.muted }]}>
                关闭后弹窗右上角不显示 × 按钮
              </Text>
            </View>
            <Switch
              value={draft.showCloseIcon}
              onValueChange={(value) => updateDraft({ showCloseIcon: value })}
              trackColor={{ false: colors.line, true: colors.indigo }}
              thumbColor={colors.surface}
            />
          </View>

          <View style={[styles.switchRow, styles.switchRowDivider, { borderTopColor: colors.line }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.fieldTitle, { color: colors.text }]}>显示确认按钮</Text>
              <Text style={[styles.fieldSub, { color: colors.muted }]}>
                关闭后弹窗底部不显示确认关闭按钮
              </Text>
            </View>
            <Switch
              value={draft.showConfirmButton}
              onValueChange={(value) => updateDraft({ showConfirmButton: value })}
              trackColor={{ false: colors.line, true: colors.indigo }}
              thumbColor={colors.surface}
            />
          </View>

          <View style={styles.twoCols}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.muted }]}>确认按钮文字</Text>
              <TextInput
                value={draft.closeLabel}
                onChangeText={(text) => updateDraft({ closeLabel: text })}
                placeholder="我知道了"
                placeholderTextColor={colors.subtle}
                maxLength={20}
                editable={draft.showConfirmButton}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.line,
                    color: draft.showConfirmButton ? colors.text : colors.subtle,
                  },
                ]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.muted }]}>“不再提醒”文字</Text>
              <TextInput
                value={draft.neverLabel}
                onChangeText={(text) => updateDraft({ neverLabel: text })}
                placeholder="不再提醒"
                placeholderTextColor={colors.subtle}
                maxLength={20}
                editable={draft.allowNever}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.line,
                    color: draft.allowNever ? colors.text : colors.subtle,
                  },
                ]}
              />
            </View>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>弹窗开关</Text>
              <Text style={[styles.cardSub, { color: colors.muted }]}>
                每个开关可单独启用或隐藏，自由设置开关上显示的文字，以及点击后跳转的网页、页面、复制的文本或弹出的吐司提示。
              </Text>
            </View>
          </View>

          {draft.actions.length === 0 ? (
            <View style={[styles.emptyActions, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                还没有开关。弹窗下方只会显示关闭按钮。
              </Text>
            </View>
          ) : (
            draft.actions.map((action, index) => (
              <View
                key={action.id}
                style={[
                  styles.actionCard,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.line,
                    opacity: action.enabled ? 1 : 0.72,
                  },
                ]}
              >
                <View style={styles.actionHead}>
                  <Switch
                    value={action.enabled}
                    onValueChange={(value) => updateAction(action.id, { enabled: value })}
                    trackColor={{ false: colors.line, true: colors.indigo }}
                    thumbColor={colors.surface}
                  />
                  <TextInput
                    value={action.label}
                    onChangeText={(text) => updateAction(action.id, { label: text })}
                    placeholder={`开关 ${index + 1} 显示的文字`}
                    placeholderTextColor={colors.subtle}
                    maxLength={40}
                    style={[
                      styles.input,
                      styles.actionLabelInput,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.line,
                        color: colors.text,
                      },
                    ]}
                  />
                  <PressableScale
                    onPress={() => moveAction(action.id, -1)}
                    disabled={index === 0}
                    hitSlop={6}
                    style={[
                      styles.actionIconBtn,
                      { backgroundColor: colors.surface },
                      index === 0 && { opacity: 0.35 },
                    ]}
                  >
                    <ChevronUp size={15} color={colors.muted} />
                  </PressableScale>
                  <PressableScale
                    onPress={() => moveAction(action.id, 1)}
                    disabled={index === draft.actions.length - 1}
                    hitSlop={6}
                    style={[
                      styles.actionIconBtn,
                      { backgroundColor: colors.surface },
                      index === draft.actions.length - 1 && { opacity: 0.35 },
                    ]}
                  >
                    <ChevronDown size={15} color={colors.muted} />
                  </PressableScale>
                  <PressableScale
                    onPress={() => removeAction(action.id)}
                    hitSlop={6}
                    style={[styles.actionIconBtn, { backgroundColor: colors.redSoft }]}
                  >
                    <Trash2 size={14} color={colors.red} />
                  </PressableScale>
                </View>

                <View style={styles.typeChips}>
                  {ANNOUNCEMENT_ACTION_TYPES.map((item) => {
                    const selected = action.type === item.type
                    return (
                      <PressableScale
                        key={item.type}
                        onPress={() =>
                          updateAction(action.id, {
                            type: item.type as AnnouncementActionType,
                            value:
                              item.type === 'route'
                                ? ANNOUNCEMENT_ROUTE_OPTIONS.some(
                                    (option) => option.route === action.value,
                                  )
                                  ? action.value
                                  : ''
                                : action.value,
                          })
                        }
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? colors.indigo : colors.surface,
                            borderColor: selected ? colors.indigo : colors.line,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? colors.onAccent : colors.muted },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </PressableScale>
                    )
                  })}
                </View>

                {action.type === 'route' ? (
                  <View style={styles.routeChips}>
                    {ANNOUNCEMENT_ROUTE_OPTIONS.map((option) => {
                      const selected = action.value === option.route
                      return (
                        <PressableScale
                          key={option.key}
                          onPress={() => updateAction(action.id, { value: option.route })}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected ? colors.green : colors.surface,
                              borderColor: selected ? colors.green : colors.line,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: selected ? colors.onAccent : colors.text },
                            ]}
                          >
                            {option.label}
                          </Text>
                        </PressableScale>
                      )
                    })}
                  </View>
                ) : action.type === 'toast' ? (
                  <TextInput
                    value={action.value}
                    onChangeText={(value) => updateAction(action.id, { value })}
                    placeholder="点击开关后弹出的吐司提示文字（轻提示，约 2.4 秒自动消失）"
                    placeholderTextColor={colors.subtle}
                    maxLength={200}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.line,
                        color: colors.text,
                      },
                    ]}
                  />
                ) : action.type === 'copy' ? (
                  <TextInput
                    value={action.value}
                    onChangeText={(value) => updateAction(action.id, { value })}
                    placeholder="点击开关后复制到剪贴板的文字"
                    placeholderTextColor={colors.subtle}
                    multiline
                    maxLength={2000}
                    textAlignVertical="top"
                    style={[
                      styles.input,
                      styles.copyInput,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.line,
                        color: colors.text,
                      },
                    ]}
                  />
                ) : (
                  <TextInput
                    value={action.value}
                    onChangeText={(value) => updateAction(action.id, { value })}
                    placeholder={
                      action.type === 'webview'
                        ? 'https://...（在应用内网页中打开，开关文字作为页面标题）'
                        : 'https://...（在系统浏览器或其他应用中打开）'
                    }
                    placeholderTextColor={colors.subtle}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    maxLength={2000}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.line,
                        color: colors.text,
                      },
                    ]}
                  />
                )}
              </View>
            ))
          )}

          <PressableScale
            onPress={addAction}
            disabled={draft.actions.length >= 12}
            style={({ pressed }) => [
              styles.addBtn,
              { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
              (pressed || draft.actions.length >= 12) && { opacity: 0.6 },
            ]}
          >
            <Plus size={15} color={colors.indigo} />
            <Text style={[styles.addText, { color: colors.indigo }]}>
              添加开关{draft.actions.length >= 12 ? '（最多 12 个）' : ''}
            </Text>
          </PressableScale>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>发布</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            每次发布都会生成新的公告编号：已选过“不再提醒”的用户也会再次收到新公告；
            标题或正文留空时无法发布。
          </Text>

          <PressableScale
            onPress={() => void handlePublish()}
            disabled={publishing}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.indigo },
              (publishing || pressed) && { opacity: 0.78 },
            ]}
          >
            {publishing ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Send size={15} color={colors.onAccent} />
            )}
            <Text style={[styles.primaryText, { color: colors.onAccent }]}>
              {publishing ? '正在发布…' : draft.enabled ? '发布公告' : '发布并停用公告'}
            </Text>
          </PressableScale>

          <View style={styles.footRow}>
            <PressableScale
              onPress={() => setPreviewVisible(true)}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceAlt, flex: 1 },
                pressed && { opacity: 0.72 },
              ]}
            >
              <Eye size={14} color={colors.text} />
              <Text style={[styles.secondaryText, { color: colors.text }]}>预览弹窗</Text>
            </PressableScale>
            <PressableScale
              onPress={() => void handleLoadRemote()}
              disabled={loadingRemote}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceAlt, flex: 1 },
                (pressed || loadingRemote) && { opacity: 0.72 },
              ]}
            >
              {loadingRemote ? (
                <ActivityIndicator size="small" color={colors.text} />
              ) : (
                <RefreshCw size={14} color={colors.text} />
              )}
              <Text style={[styles.secondaryText, { color: colors.text }]}>
                {loadingRemote ? '读取中…' : '读取线上公告'}
              </Text>
            </PressableScale>
          </View>
        </View>
          </>
        ) : tab === 'donation' ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>捐助开发者按钮</Text>
              <Text style={[styles.cardSub, { color: colors.muted }]}>
                显示在「我的」页偏好区域；可自定义显示文字与点击跳转链接，开启隐藏后用户端不显示。
              </Text>
              <Text style={[styles.label, { color: colors.muted }]}>显示文字</Text>
              <TextInput
                value={donationDraft.text}
                onChangeText={(text) => updateDonationDraft({ text })}
                placeholder="捐助开发者"
                placeholderTextColor={colors.subtle}
                maxLength={40}
                style={[styles.input, { backgroundColor: colors.surfaceAlt, borderColor: colors.line, color: colors.text }]}
              />
              <Text style={[styles.label, { color: colors.muted }]}>点击跳转链接</Text>
              <TextInput
                value={donationDraft.url}
                onChangeText={(url) => updateDonationDraft({ url })}
                placeholder="https://..."
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                maxLength={500}
                style={[styles.input, { backgroundColor: colors.surfaceAlt, borderColor: colors.line, color: colors.text }]}
              />
              <View style={[styles.switchRow, styles.switchRowDivider, { borderTopColor: colors.line }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.fieldTitle, { color: colors.text }]}>隐藏捐助按钮</Text>
                  <Text style={[styles.fieldSub, { color: colors.muted }]}>
                    开启后「我的」页不显示该入口
                  </Text>
                </View>
                <Switch
                  value={donationDraft.hidden}
                  onValueChange={(hidden) => updateDonationDraft({ hidden })}
                  trackColor={{ false: colors.line, true: colors.indigo }}
                  thumbColor={colors.surface}
                />
              </View>
            </View>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>发布捐助按钮</Text>
              <Text style={[styles.cardSub, { color: colors.muted }]}>
                发布后同步到用户端，可在「我的」页看到入口；隐藏开关将立即生效。
              </Text>
              {donationRemoteInfo ? (
                <View style={[styles.remoteBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.remoteTitle, { color: colors.text }]}>
                    线上当前：{donationRemoteInfo.text} {donationRemoteInfo.hidden ? '（已隐藏）' : '（显示中）'}
                  </Text>
                  <Text style={[styles.remoteSub, { color: colors.muted }]} numberOfLines={1}>
                    {donationRemoteInfo.url}
                  </Text>
                </View>
              ) : null}
              <PressableScale
                onPress={() => void handlePublishDonation()}
                disabled={donationPublishing}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.indigo },
                  (donationPublishing || pressed) && { opacity: 0.78 },
                ]}
              >
                {donationPublishing ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Send size={15} color={colors.onAccent} />
                )}
                <Text style={[styles.primaryText, { color: colors.onAccent }]}>
                  {donationPublishing ? '正在发布…' : '发布捐助按钮'}
                </Text>
              </PressableScale>
              <View style={styles.footRow}>
                <PressableScale
                  onPress={() => void handleLoadRemoteDonation()}
                  disabled={donationLoadingRemote}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    { backgroundColor: colors.surfaceAlt, flex: 1 },
                    (pressed || donationLoadingRemote) && { opacity: 0.72 },
                  ]}
                >
                  {donationLoadingRemote ? (
                    <ActivityIndicator size="small" color={colors.text} />
                  ) : (
                    <RefreshCw size={14} color={colors.text} />
                  )}
                  <Text style={[styles.secondaryText, { color: colors.text }]}>
                    {donationLoadingRemote ? '读取中…' : '读取线上配置'}
                  </Text>
                </PressableScale>
              </View>
            </View>
          </>
        ) : (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>顶部横幅</Text>
              <Text style={[styles.cardSub, { color: colors.muted }]}>
                显示在今日页顶部的横幅提示；文字过长会自动滚动。每次发布都会生成新的横幅编号，之前关闭过横幅的用户也会重新看到。
              </Text>

              <View style={styles.switchRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.fieldTitle, { color: colors.text }]}>启用横幅</Text>
                  <Text style={[styles.fieldSub, { color: colors.muted }]}>
                    关闭后发布即下线，今日页不再显示
                  </Text>
                </View>
                <Switch
                  value={bannerDraft.enabled}
                  onValueChange={(value) => updateBannerDraft({ enabled: value })}
                  trackColor={{ false: colors.line, true: colors.indigo }}
                  thumbColor={colors.surface}
                />
              </View>

              <Text style={[styles.label, { color: colors.muted }]}>横幅内容</Text>
              <TextInput
                value={bannerDraft.text}
                onChangeText={(text) => updateBannerDraft({ text })}
                placeholder="例如：本周四 14:00-17:00 停水检修，请提前做好储水准备"
                placeholderTextColor={colors.subtle}
                maxLength={300}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.line,
                    color: colors.text,
                  },
                ]}
              />

              <View style={[styles.switchRow, styles.switchRowDivider, { borderTopColor: colors.line }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.fieldTitle, { color: colors.text }]}>允许用户关闭</Text>
                  <Text style={[styles.fieldSub, { color: colors.muted }]}>
                    开启后横幅右侧显示 ×；用户关闭后不再看到本条横幅
                  </Text>
                </View>
                <Switch
                  value={bannerDraft.dismissible}
                  onValueChange={(value) => updateBannerDraft({ dismissible: value })}
                  trackColor={{ false: colors.line, true: colors.indigo }}
                  thumbColor={colors.surface}
                />
              </View>

              <SquareColorPicker
                label="竖线颜色"
                value={normalizeHexColor(bannerDraft.bgColor) ?? DEFAULT_BANNER_BG}
                onChange={(hex) => updateBannerDraft({ bgColor: hex })}
                colors={colors}
              />
              <Text style={[styles.fieldSub, { color: colors.muted, marginTop: -4, marginBottom: 10 }]}>
                横幅背景固定为透明玻璃，不再可调；这里的颜色只作用于最前面的竖线。
              </Text>

              <SquareColorPicker
                label="横幅字体颜色"
                value={normalizeHexColor(bannerDraft.textColor) ?? DEFAULT_BANNER_TEXT}
                onChange={(hex) => updateBannerDraft({ textColor: hex })}
                colors={colors}
              />

              <Text style={[styles.label, { color: colors.muted }]}>横幅预览</Text>
              <BannerStrip
                preview
                banner={{
                  ...bannerDraft,
                  id: bannerDraft.id || 'preview',
                  text:
                    bannerDraft.text.trim() ||
                    '横幅内容预览：这是一条较长的顶部横幅提示，文字过长时会自动滚动显示。',
                  bgColor: normalizeHexColor(bannerDraft.bgColor) ?? DEFAULT_BANNER_BG,
                  textColor: normalizeHexColor(bannerDraft.textColor) ?? DEFAULT_BANNER_TEXT,
                }}
              />
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>发布横幅</Text>
              <Text style={[styles.cardSub, { color: colors.muted }]}>
                横幅内容、颜色与关闭开关会在发布后同步到所有用户端今日页。
              </Text>

              {bannerRemoteInfo ? (
                <View style={[styles.remoteBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.remoteTitle, { color: colors.text }]}>
                    线上当前：{bannerRemoteInfo.text}
                  </Text>
                  <Text style={[styles.remoteSub, { color: colors.muted }]}>
                    状态：{bannerRemoteInfo.enabled ? '启用中' : '已停用'}
                    {bannerRemoteInfo.publishedAt
                      ? ` · 发布于 ${formatTime(bannerRemoteInfo.publishedAt)}`
                      : ''}
                  </Text>
                </View>
              ) : null}

              <PressableScale
                onPress={() => void handlePublishBanner()}
                disabled={bannerPublishing}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.indigo },
                  (bannerPublishing || pressed) && { opacity: 0.78 },
                ]}
              >
                {bannerPublishing ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Send size={15} color={colors.onAccent} />
                )}
                <Text style={[styles.primaryText, { color: colors.onAccent }]}>
                  {bannerPublishing
                    ? '正在发布…'
                    : bannerDraft.enabled
                      ? '发布横幅'
                      : '发布并停用横幅'}
                </Text>
              </PressableScale>

              <View style={styles.footRow}>
                <PressableScale
                  onPress={() => void handleLoadRemoteBanner()}
                  disabled={bannerLoadingRemote}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    { backgroundColor: colors.surfaceAlt, flex: 1 },
                    (pressed || bannerLoadingRemote) && { opacity: 0.72 },
                  ]}
                >
                  {bannerLoadingRemote ? (
                    <ActivityIndicator size="small" color={colors.text} />
                  ) : (
                    <RefreshCw size={14} color={colors.text} />
                  )}
                  <Text style={[styles.secondaryText, { color: colors.text }]}>
                    {bannerLoadingRemote ? '读取中…' : '读取线上横幅'}
                  </Text>
                </PressableScale>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {previewVisible ? (
        <AnnouncementModal
          preview
          announcement={previewAnnouncement}
          onClose={(mute) => {
            setPreviewVisible(false)
            showToast(mute ? '已设为不再提醒' : '已确认')
          }}
        />
      ) : null}
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: PAPER_RADIUS.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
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
    headerSub: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    lockBtn: {
      height: 32,
      paddingHorizontal: 11,
      borderRadius: PAPER_RADIUS.pill,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    lockText: { fontFamily: PAPER_LABEL_FONT, fontSize: 10.5, fontWeight: '600' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    gateCard: {
      borderRadius: PAPER_RADIUS.xxl,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 20,
      alignItems: 'center',
      marginTop: 30,
    },
    gateIcon: {
      width: 54,
      height: 54,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gateTitle: {
      marginTop: 14,
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 20,
      fontWeight: '700',
    },
    gateSub: {
      marginTop: 6,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 12,
      lineHeight: 19,
      textAlign: 'center',
    },
    gateInput: { marginTop: 16, alignSelf: 'stretch', textAlign: 'center' },
    gateBtn: { alignSelf: 'stretch' },
    errorText: { marginTop: 8, fontFamily: PAPER_LABEL_FONT, fontSize: 11, fontWeight: '600' },
    primaryBtn: {
      marginTop: 14,
      height: 48,
      borderRadius: PAPER_RADIUS.md,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    primaryText: { fontFamily: PAPER_LABEL_FONT, fontSize: 13.5, fontWeight: '700' },
    card: {
      borderRadius: PAPER_RADIUS.xl,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 16,
    },
    cardTitle: {
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 17,
      fontWeight: '700',
    },
    cardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    cardSub: {
      marginTop: 5,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 11,
      lineHeight: 17,
    },
    tokenRow: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    tokenState: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '700' },
    tokenHint: { marginTop: 3, fontFamily: PAPER_BODY_FONT, fontSize: 10, lineHeight: 15 },
    tokenInput: { marginTop: 12, minHeight: 72 },
    tokenActions: { marginTop: 10, flexDirection: 'row', gap: 8 },
    smallBtn: {
      height: 30,
      paddingHorizontal: 10,
      borderRadius: PAPER_RADIUS.pill,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallBtnText: { fontFamily: PAPER_LABEL_FONT, fontSize: 10.5, fontWeight: '600' },
    secondaryBtn: {
      height: 40,
      borderRadius: PAPER_RADIUS.sm,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    secondaryText: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '600' },
    remoteBox: { marginTop: 12, padding: 11, borderRadius: PAPER_RADIUS.md },
    remoteTitle: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '700' },
    remoteSub: { marginTop: 3, fontFamily: PAPER_BODY_FONT, fontSize: 10 },
    switchRow: {
      marginTop: 4,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    switchRowDivider: {
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    fieldTitle: { fontFamily: PAPER_LABEL_FONT, fontSize: 12.5, fontWeight: '700' },
    fieldSub: { marginTop: 2, fontFamily: PAPER_BODY_FONT, fontSize: 10.5, lineHeight: 15 },
    labelRow: {
      marginTop: 14,
      marginBottom: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    label: {
      marginTop: 12,
      marginBottom: 5,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 11,
      fontWeight: '600',
      letterSpacing: 0.2,
    },
    labelCount: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 10,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    input: {
      minHeight: 42,
      borderRadius: PAPER_RADIUS.sm,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 13,
    },
    contentInput: { minHeight: 160, lineHeight: 21, fontSize: 13.5 },
    twoCols: { flexDirection: 'row', gap: 10 },
    actionCard: {
      marginTop: 12,
      padding: 11,
      borderRadius: PAPER_RADIUS.lg,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 8,
    },
    actionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    actionLabelInput: { flex: 1, minWidth: 0, minHeight: 36, paddingVertical: 7 },
    actionIconBtn: {
      width: 30,
      height: 30,
      borderRadius: PAPER_RADIUS.xs,
      alignItems: 'center',
      justifyContent: 'center',
    },
    typeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    routeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      height: 30,
      paddingHorizontal: 11,
      borderRadius: PAPER_RADIUS.pill,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipText: { fontFamily: PAPER_LABEL_FONT, fontSize: 10.5, fontWeight: '600' },
    copyInput: { minHeight: 64, lineHeight: 19 },
    emptyActions: { marginTop: 12, padding: 14, borderRadius: PAPER_RADIUS.md },
    emptyText: { fontFamily: PAPER_BODY_FONT, fontSize: 11.5, textAlign: 'center', lineHeight: 17 },
    addBtn: {
      marginTop: 12,
      height: 42,
      borderRadius: PAPER_RADIUS.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderStyle: 'dashed',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    addText: { fontFamily: PAPER_LABEL_FONT, fontSize: 11.5, fontWeight: '600' },
    tabBar: { flexDirection: 'row', gap: 8 },
    tabBtn: {
      flex: 1,
      height: 38,
      borderRadius: PAPER_RADIUS.sm,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabText: { fontFamily: PAPER_LABEL_FONT, fontSize: 12, fontWeight: '700' },
    richToolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    toolBtn: {
      minWidth: 34,
      height: 34,
      paddingHorizontal: 8,
      borderRadius: PAPER_RADIUS.xs,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 4,
    },
    toolBtnWide: { paddingHorizontal: 10 },
    toolBtnText: { fontFamily: PAPER_LABEL_FONT, fontSize: 11, fontWeight: '600' },
    toolDivider: { width: StyleSheet.hairlineWidth, height: 20, marginHorizontal: 2 },
    colorRow: {
      marginTop: 2,
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 10,
    },
    colorLabel: { fontFamily: PAPER_LABEL_FONT, fontSize: 10, fontWeight: '600' },
    colorDot: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 1.5,
    },
    colorDotActive: { borderWidth: 2.5 },
    linkPanel: {
      marginTop: 8,
      padding: 11,
      borderRadius: PAPER_RADIUS.lg,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 8,
    },
    linkInputGap: { marginTop: 0 },
    linkActions: { flexDirection: 'row', gap: 7 },
    richHint: {
      marginTop: 8,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 10.5,
      lineHeight: 16,
    },
    previewBox: {
      marginTop: 10,
      padding: 13,
      borderRadius: PAPER_RADIUS.lg,
      borderWidth: StyleSheet.hairlineWidth,
    },
    previewCaption: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 9.5,
      fontWeight: '600',
      letterSpacing: 0.4,
    },
    previewTitle: {
      marginTop: 5,
      fontFamily: PAPER_SERIF_FONT,
      lineHeight: 24,
    },
    previewBody: {
      marginTop: 5,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 12.5,
      lineHeight: 20,
    },
    swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 1 },
    swatchSelected: { borderWidth: 2 },
    colorInputGap: { marginTop: 8 },
    footRow: { marginTop: 9, flexDirection: 'row', gap: 8 },
  })
}

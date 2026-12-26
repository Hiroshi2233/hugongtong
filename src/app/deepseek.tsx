import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as Clipboard from 'expo-clipboard'
import * as DocumentPicker from 'expo-document-picker'
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  ImagePlus,
  Info,
  LayoutGrid,
  MessagesSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Square,
  Trash,
  X,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { appAlert } from '../components/AppDialog'
import { AiMarkdown } from '../components/AiMarkdown'
import {
  AI_AUTH_URL,
  DeepSeekApiError,
  absoluteAiUrl,
  clearDeepSeekSession,
  deleteDeepSeekConversation,
  fetchDeepSeekAppParams,
  fetchDeepSeekApps,
  fetchDeepSeekIconData,
  fetchDeepSeekConversations,
  fetchDeepSeekMessages,
  fetchDeepSeekProfile,
  loadDeepSeekSession,
  refreshDeepSeekSession,
  saveDeepSeekSession,
  stopDeepSeekChat,
  streamDeepSeekChat,
  tokenNeedsRefresh,
  uploadDeepSeekFile,
  type DeepSeekApp,
  type DeepSeekAppParams,
  type DeepSeekConversation,
  type DeepSeekFileConfig,
  type DeepSeekInputField,
  type DeepSeekPendingFile,
  type DeepSeekResource,
  type DeepSeekSession,
  type DeepSeekUploadedFile,
} from '../services/deepseek'
import { deleteCacheFile } from '../services/cache'
import { useUtility } from '../state/UtilityProvider'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'

const ACCENT = '#4f46e5'
const DEEPSEEK_AVATAR = require('../../assets/deepseek-avatar.jpg')

const AUTH_BRIDGE_JS = String.raw`(function(){
  function send(obj) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    } catch (e) {}
  }
  try {
    var host = window.location.hostname || '';
    if (host === 'authserver.hbeu.edu.cn') {
      send({ type: 'ds-auth', state: 'login-required' });
      return;
    }
    if (host !== '172.28.23.1') return;
    if (window.__hgtDsBridgeInstalled) return;
    window.__hgtDsBridgeInstalled = true;
    var initial = '';
    try { initial = localStorage.getItem('console_token') || ''; } catch (e) {}
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      try {
        var accessToken = localStorage.getItem('console_token');
        var refreshToken = localStorage.getItem('refresh_token');
        if (accessToken && refreshToken) {
          if (accessToken !== initial) {
            clearInterval(timer);
            send({ type: 'ds-auth', state: 'ok', accessToken: accessToken, refreshToken: refreshToken });
            return;
          }
          if (tries >= 50) {
            clearInterval(timer);
            send({ type: 'ds-auth', state: 'ok', accessToken: accessToken, refreshToken: refreshToken });
            return;
          }
        }
        if (tries >= 120) {
          clearInterval(timer);
          send({ type: 'ds-auth', state: 'timeout' });
        }
      } catch (e) {}
    }, 300);
  } catch (e) {}
})();true;`

class AuthRequiredError extends Error {
  constructor() {
    super('登录状态已过期')
    this.name = 'AuthRequiredError'
  }
}

interface UiMessageFile {
  name?: string
  type?: 'image' | 'document'
  url?: string
}

interface UiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  files?: UiMessageFile[]
  resources?: DeepSeekResource[]
  pending?: boolean
}

type SheetMode = 'apps' | 'history' | 'form' | null
type Phase = 'boot' | 'auth' | 'loading' | 'ready' | 'error'

function friendlyAiError(err: unknown): string {
  if (err instanceof DeepSeekApiError) {
    if (err.status === 0) return err.message
    if (err.status === 401) return '登录状态已过期，请重新登录统一身份认证。'
    if (err.status === 403) return '没有权限访问该 AI 应用。'
    if (err.status === 429) return '请求过于频繁，请稍后再试。'
    if (err.status >= 500) return err.message || 'AI 服务暂时不可用，请稍后重试。'
    return err.message
  }
  if (err instanceof AuthRequiredError) return err.message
  if (err instanceof Error) return err.message
  if (typeof err === 'string' && err.trim()) return err
  return '操作失败，请稍后重试。'
}

function isAuthError(err: unknown): boolean {
  return (
    err instanceof AuthRequiredError ||
    (err instanceof DeepSeekApiError && err.status === 401)
  )
}

function modeLabel(mode: string): string {
  if (mode === 'advanced-chat') return '工作流对话'
  if (mode === 'agent-chat') return '智能体'
  if (mode === 'chat') return '对话'
  if (mode === 'completion') return '文本生成'
  return 'AI 应用'
}

function formatChatTime(timestamp: number): string {
  if (!timestamp) return ''
  const ms = timestamp > 1e12 ? timestamp : timestamp * 1000
  return new Date(ms).toLocaleString()
}

function pickerConfigForField(params: DeepSeekAppParams, field: DeepSeekInputField): DeepSeekFileConfig {
  return {
    enabled: true,
    allowedTypes: field.allowedFileTypes,
    allowedExtensions: field.allowedFileExtensions,
    maxFiles: field.type === 'file' ? 1 : Math.max(1, field.maxFiles),
    fileSizeLimitMB: params.fileUpload?.fileSizeLimitMB ?? 30,
    imageSizeLimitMB: params.fileUpload?.imageSizeLimitMB ?? 10,
  }
}

function sendFileType(fileType: 'image' | 'document', allowedTypes: string[]) {
  if (!allowedTypes.length || allowedTypes.includes(fileType)) return fileType
  if (allowedTypes.includes('document')) return 'document' as const
  if (allowedTypes.includes('image')) return 'image' as const
  return fileType
}

function toInputFile(file: DeepSeekPendingFile, allowedTypes: string[] = []) {
  return {
    type: sendFileType(file.type, allowedTypes),
    transfer_method: 'local_file' as const,
    upload_file_id: file.id,
  }
}

function buildInputsPayload(
  params: DeepSeekAppParams,
  values: Record<string, string>,
  variableFiles: Record<string, DeepSeekPendingFile[]>,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const field of params.fields) {
    if (field.type === 'file') {
      const chosen = variableFiles[field.variable]?.[0]
      if (chosen) payload[field.variable] = toInputFile(chosen, field.allowedFileTypes)
      continue
    }
    if (field.type === 'file-list') {
      const chosen = variableFiles[field.variable] || []
      if (chosen.length) {
        payload[field.variable] = chosen.map((file) => toInputFile(file, field.allowedFileTypes))
      }
      continue
    }
    const rawValue = (values[field.variable] || '').trim()
    if (!rawValue) continue
    if (field.type === 'number') {
      const numeric = Number(rawValue)
      payload[field.variable] = Number.isFinite(numeric) ? numeric : rawValue
    } else {
      payload[field.variable] = rawValue
    }
  }
  return payload
}

function missingRequiredLabels(
  params: DeepSeekAppParams,
  values: Record<string, string>,
  variableFiles: Record<string, DeepSeekPendingFile[]>,
): string[] {
  return params.fields
    .filter((field) => {
      if (!field.required) return false
      if (field.type === 'file' || field.type === 'file-list') {
        return !(variableFiles[field.variable]?.length > 0)
      }
      return !(values[field.variable] || '').trim()
    })
    .map((field) => field.label)
}

function AiAppIcon({ uri }: { uri: string }) {
  const [failedUri, setFailedUri] = useState('')
  if (!uri || failedUri === uri) {
    return <Bot size={19} color={ACCENT} />
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: 40, height: 40, borderRadius: 13 }}
      onError={() => setFailedUri(uri)}
    />
  )
}

export default function DeepSeekScreen() {
  const insets = useSafeAreaInsets()
  const { colors, mode } = useTheme()
  const styles = useMemo(() => createStyles(colors, mode), [colors, mode])
  const { hbeu } = useUtility()
  const hbeuSnoRef = useRef<string | undefined>(hbeu?.sno)
  useEffect(() => {
    hbeuSnoRef.current = hbeu?.sno
  }, [hbeu?.sno])

  const [phase, setPhase] = useState<Phase>('boot')
  const [phaseMessage, setPhaseMessage] = useState('正在检查登录状态…')
  const [phaseError, setPhaseError] = useState('')
  const sessionRef = useRef<DeepSeekSession | null>(null)
  const [apps, setApps] = useState<DeepSeekApp[]>([])
  const [appIcons, setAppIcons] = useState<Record<string, string>>({})
  const [expandedResources, setExpandedResources] = useState<Record<string, boolean>>({})
  const [activeApp, setActiveApp] = useState<DeepSeekApp | null>(null)
  const activeAppRef = useRef<DeepSeekApp | null>(null)
  const [params, setParams] = useState<DeepSeekAppParams | null>(null)
  const paramsRef = useRef<DeepSeekAppParams | null>(null)
  const [conversations, setConversations] = useState<DeepSeekConversation[]>([])
  const [convId, setConvId] = useState<string | undefined>(undefined)
  const convIdRef = useRef<string | undefined>(undefined)
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const sendingRef = useRef(false)
  const [statusText, setStatusText] = useState('')
  const [files, setFiles] = useState<DeepSeekPendingFile[]>([])
  const [uploading, setUploading] = useState(false)
  const [inputValues, setInputValues] = useState<Record<string, string>>({})
  const [variableFiles, setVariableFiles] = useState<Record<string, DeepSeekPendingFile[]>>({})
  const [sheet, setSheet] = useState<SheetMode>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [bridgeKey, setBridgeKey] = useState(0)
  const bridgeActiveRef = useRef(false)
  const bridgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const taskIdRef = useRef('')
  const switchSeqRef = useRef(0)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const mountedRef = useRef(true)
  const pickedCacheUrisRef = useRef<Set<string>>(new Set())
  const webRef = useRef<WebView<Record<string, unknown>>>(null)

  const discardPickedFile = useCallback((uri?: string) => {
    if (!uri || !pickedCacheUrisRef.current.delete(uri)) return
    deleteCacheFile(uri)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const pickedCacheUris = pickedCacheUrisRef.current
    return () => {
      mountedRef.current = false
      for (const uri of pickedCacheUris) deleteCacheFile(uri)
      pickedCacheUris.clear()
      abortRef.current?.abort()
      if (bridgeTimerRef.current) clearTimeout(bridgeTimerRef.current)
      const taskId = taskIdRef.current
      const app = activeAppRef.current
      const currentSession = sessionRef.current
      if (taskId && app && currentSession) {
        void stopDeepSeekChat(currentSession.accessToken, app.id, taskId).catch(
          () => undefined,
        )
      }
    }
  }, [])

  useEffect(() => {
    if (phase !== 'ready' || Platform.OS !== 'android') return
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80)
    })
    return () => sub.remove()
  }, [phase])

  const clearBridgeTimer = useCallback(() => {
    if (bridgeTimerRef.current) {
      clearTimeout(bridgeTimerRef.current)
      bridgeTimerRef.current = null
    }
  }, [])

  const runAuthed = useCallback(async function run<T>(
    fn: (token: string) => Promise<T>,
  ): Promise<T> {
    let current = sessionRef.current
    if (!current) throw new AuthRequiredError()
    if (tokenNeedsRefresh(current.accessToken)) {
      const refreshed = await refreshDeepSeekSession(current)
      if (!refreshed) throw new AuthRequiredError()
      current = refreshed
      sessionRef.current = refreshed
    }
    try {
      return await fn(current.accessToken)
    } catch (err) {
      if (err instanceof DeepSeekApiError && err.status === 401) {
        const refreshed = await refreshDeepSeekSession(current)
        if (!refreshed) throw new AuthRequiredError()
        sessionRef.current = refreshed
        return await fn(refreshed.accessToken)
      }
      throw err
    }
  }, [])

  const stopGeneration = useCallback(() => {
    const controller = abortRef.current
    if (controller) controller.abort()
    const taskId = taskIdRef.current
    const app = activeAppRef.current
    taskIdRef.current = ''
    if (taskId && app) {
      void runAuthed((token) => stopDeepSeekChat(token, app.id, taskId)).catch(
        () => undefined,
      )
    }
  }, [runAuthed])

  const loadApp = useCallback(async function load(app: DeepSeekApp): Promise<void> {
    const seq = ++switchSeqRef.current
    stopGeneration()
    sendingRef.current = false
    activeAppRef.current = app
    if (mountedRef.current) {
      setActiveApp(app)
      setConvId(undefined)
      convIdRef.current = undefined
      setMessages([])
      setFiles([])
      setInputValues({})
      setVariableFiles({})
      setConversations([])
      setSending(false)
      setStatusText('')
      setParams(null)
      paramsRef.current = null
    }
    const [loadedParams, loadedConversations] = await runAuthed((token) =>
      Promise.all([
        fetchDeepSeekAppParams(token, app.id),
        fetchDeepSeekConversations(token, app.id),
      ]),
    )
    if (!mountedRef.current || seq !== switchSeqRef.current) return
    paramsRef.current = loadedParams
    setParams(loadedParams)
    setConversations(loadedConversations)
  }, [runAuthed, stopGeneration])

  const startBridge = useCallback(() => {
    clearBridgeTimer()
    void clearDeepSeekSession()
    sessionRef.current = null
    if (mountedRef.current) {
      setApps([])
      setAppIcons({})
      setExpandedResources({})
      setActiveApp(null)
      activeAppRef.current = null
      setParams(null)
      paramsRef.current = null
      setConversations([])
      setConvId(undefined)
      convIdRef.current = undefined
      setMessages([])
      setFiles([])
      setInputValues({})
      setVariableFiles({})
      setPhase('auth')
      setPhaseError('')
      setBridgeKey((value) => value + 1)
    }
    bridgeActiveRef.current = true
    bridgeTimerRef.current = setTimeout(() => {
      if (!bridgeActiveRef.current) return
      bridgeActiveRef.current = false
      if (mountedRef.current) {
        setPhase('error')
        setPhaseError('AI 平台登录超时，请确认已连接校园网后重试。')
      }
    }, 45000)
  }, [clearBridgeTimer])

  const activateSession = useCallback(async function activate(
    candidate: DeepSeekSession,
  ): Promise<void> {
    let current = candidate
    for (let attempt = 0; attempt < 2; attempt += 1) {
      sessionRef.current = current
      if (!mountedRef.current) return
      setPhase('loading')
      setPhaseMessage('正在连接 AI 平台…')
      setPhaseError('')
      try {
        const profile = await fetchDeepSeekProfile(current.accessToken)
        const sno = hbeuSnoRef.current
        if (sno && profile.email && profile.email.trim() !== sno.trim()) {
          await clearDeepSeekSession()
          if (mountedRef.current) {
            setPhase('error')
            setPhaseError('AI 平台登录账号与当前办事大厅账号不一致，请重新登录统一身份认证后再试。')
          }
          return
        }
        const loadedApps = await fetchDeepSeekApps(current.accessToken)
        if (!loadedApps.length) {
          throw new DeepSeekApiError(500, '当前账号暂无可用 AI 应用。')
        }
        if (!mountedRef.current) return
        setApps(loadedApps)
        setAppIcons({})
        void Promise.all(
          loadedApps.map(async (app) => {
            const data = app.iconUrl ? await fetchDeepSeekIconData(app.iconUrl) : ''
            return [app.id, data] as const
          }),
        ).then((entries) => {
          if (!mountedRef.current || sessionRef.current !== current) return
          const next: Record<string, string> = {}
          for (const [id, data] of entries) {
            if (data) next[id] = data
          }
          setAppIcons(next)
        })
        setPhaseMessage('正在加载应用…')
        const preferred = loadedApps.find((app) => /DeepSeek/i.test(app.name)) || loadedApps[0]
        await loadApp(preferred)
        if (!mountedRef.current) return
        setPhase('ready')
        return
      } catch (err) {
        if (
          (err instanceof DeepSeekApiError && err.status === 401) ||
          err instanceof AuthRequiredError
        ) {
          if (attempt === 0) {
            const refreshed = await refreshDeepSeekSession(current)
            if (refreshed && refreshed.accessToken !== current.accessToken) {
              current = refreshed
              continue
            }
          }
          if (mountedRef.current) startBridge()
          return
        }
        if (mountedRef.current) {
          setPhase('error')
          setPhaseError(friendlyAiError(err))
        }
        return
      }
    }
  }, [loadApp, startBridge])

  const bootstrap = useCallback(async function boot(): Promise<void> {
    setPhase('boot')
    setPhaseMessage('正在检查登录状态…')
    setPhaseError('')
    const stored = await loadDeepSeekSession()
    if (!mountedRef.current) return
    if (stored) {
      if (!tokenNeedsRefresh(stored.accessToken)) {
        await activateSession(stored)
        return
      }
      setPhaseMessage('正在刷新登录状态…')
      const refreshed = await refreshDeepSeekSession(stored)
      if (refreshed) {
        await activateSession(refreshed)
        return
      }
    }
    startBridge()
  }, [activateSession, startBridge])

  useEffect(() => {
    const timer = setTimeout(() => {
      void bootstrap()
    }, 0)
    return () => clearTimeout(timer)
  }, [bootstrap])

  const onBridgeMessage = useCallback(
    (event: WebViewMessageEvent) => {
      if (!bridgeActiveRef.current) return
      const raw = event.nativeEvent.data || ''
      let payload: Record<string, unknown>
      try {
        payload = JSON.parse(raw) as Record<string, unknown>
      } catch {
        return
      }
      if (payload.type !== 'ds-auth') return
      const state = typeof payload.state === 'string' ? payload.state : ''
      if (state === 'ok') {
        const accessToken = typeof payload.accessToken === 'string' ? payload.accessToken : ''
        const refreshToken = typeof payload.refreshToken === 'string' ? payload.refreshToken : ''
        if (!accessToken || !refreshToken) return
        bridgeActiveRef.current = false
            clearBridgeTimer()
        const next: DeepSeekSession = { accessToken, refreshToken, updatedAt: Date.now() }
        void saveDeepSeekSession(next).then(() => activateSession(next))
        return
      }
      if (state === 'login-required') {
        bridgeActiveRef.current = false
        clearBridgeTimer()
        setPhase('error')
        setPhaseError('需要先登录统一身份认证（办事大厅），登录后再返回 DeepSeek。')
        return
      }
      if (state === 'timeout') {
        bridgeActiveRef.current = false
        clearBridgeTimer()
        setPhase('error')
        setPhaseError('AI 平台登录超时，请确认已连接校园网后重试。')
      }
    },
    [activateSession, clearBridgeTimer],
  )

  const onBridgeError = useCallback(() => {
    if (!bridgeActiveRef.current) return
    bridgeActiveRef.current = false
    clearBridgeTimer()
    setPhase('error')
    setPhaseError('无法连接 AI 平台（172.28.23.1）。请确认手机已连接校园网 Wi-Fi 后重试。')
  }, [clearBridgeTimer])

  const promptReauth = useCallback(() => {
    if (sendingRef.current) {
      abortRef.current?.abort()
      sendingRef.current = false
      setSending(false)
    }
    appAlert('登录状态已过期', '需要重新登录统一身份认证后继续使用 AI 智能体。', [
      { text: '取消', style: 'cancel' },
      { text: '重新登录', onPress: () => startBridge() },
    ])
  }, [startBridge])

  const handleActionError = useCallback(
    (err: unknown, title = '操作失败') => {
      if (isAuthError(err)) {
        promptReauth()
        return
      }
      appAlert(title, friendlyAiError(err))
    },
    [promptReauth],
  )

  const selectApp = useCallback(
    (app: DeepSeekApp) => {
      setSheet(null)
      if (activeAppRef.current?.id === app.id) return
      void loadApp(app).catch((err) => {
        if (isAuthError(err)) {
          promptReauth()
        } else {
          appAlert('切换应用失败', friendlyAiError(err))
        }
      })
    },
    [loadApp, promptReauth],
  )

  const startNewChat = useCallback(() => {
    stopGeneration()
    sendingRef.current = false
    setSending(false)
    convIdRef.current = undefined
    setConvId(undefined)
    setMessages([])
    setFiles([])
    setStatusText('')
    setSheet(null)
  }, [stopGeneration])

  const openConversation = useCallback(
    async (conversation: DeepSeekConversation) => {
      const app = activeAppRef.current
      if (!app) return
      if (sendingRef.current) {
        stopGeneration()
        sendingRef.current = false
        setSending(false)
      }
      setSheet(null)
      convIdRef.current = conversation.id
      setConvId(conversation.id)
      setMessages([])
      setHistoryLoading(true)
      try {
        const raw = await runAuthed((token) =>
          fetchDeepSeekMessages(token, app.id, conversation.id),
        )
        if (!mountedRef.current || convIdRef.current !== conversation.id) return
        const ui: UiMessage[] = []
        for (const item of raw) {
          if (item.query) {
            ui.push({
              id: `u-${item.id}`,
              role: 'user',
              content: item.query,
              files: item.files.map((file) => ({
                name: file.name,
                type: file.type === 'image' ? 'image' : 'document',
                url: file.url,
              })),
            })
          }
          if (item.answer) {
            ui.push({
              id: `a-${item.id}`,
              role: 'assistant',
              content: item.answer,
              resources: item.resources,
            })
          }
        }
        setMessages(ui)
      } catch (err) {
        if (isAuthError(err)) promptReauth()
        else appAlert('加载对话失败', friendlyAiError(err))
      } finally {
        if (mountedRef.current) setHistoryLoading(false)
      }
    },
    [promptReauth, runAuthed, stopGeneration],
  )

  const deleteConversation = useCallback(
    (conversation: DeepSeekConversation) => {
      const app = activeAppRef.current
      if (!app) return
      appAlert('删除对话', `确定删除「${conversation.name || '新对话'}」吗？`, [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: async () => {
            try {
              await runAuthed((token) =>
                deleteDeepSeekConversation(token, app.id, conversation.id),
              )
              if (!mountedRef.current) return
              setConversations((prev) => prev.filter((item) => item.id !== conversation.id))
              if (convIdRef.current === conversation.id) {
                convIdRef.current = undefined
                setConvId(undefined)
                setMessages([])
              }
            } catch (err) {
              handleActionError(err, '删除对话失败')
            }
          },
        },
      ])
    },
    [handleActionError, runAuthed],
  )

  const sendMessage = useCallback(
    async function send(overrideText?: string) {
      const app = activeAppRef.current
      const currentParams = paramsRef.current
      if (!app || !currentParams || sendingRef.current) return
      const query = (overrideText ?? input).trim()
      if (!query) return
      const missing = missingRequiredLabels(currentParams, inputValues, variableFiles)
      if (missing.length) {
        appAlert('请填写必填参数', `请先填写：${missing.join('、')}`, [
          { text: '取消', style: 'cancel' },
          { text: '去填写', onPress: () => setSheet('form') },
        ])
        return
      }
      const currentFiles = files
      const inputsPayload = buildInputsPayload(currentParams, inputValues, variableFiles)
      const filePayload = currentFiles.map((file) =>
        toInputFile(file, currentParams.fileUpload?.allowedTypes || []),
      )
      const userFiles: UiMessageFile[] = currentFiles.map((file) => ({
        name: file.name,
        type: file.type,
        url: file.localUri,
      }))
      const now = Date.now()
      const userItem: UiMessage = {
        id: `u-${now}`,
        role: 'user',
        content: query,
        files: userFiles,
      }
      const assistantId = `a-${now + 1}`
      const assistantItem: UiMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        pending: true,
      }
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      sendingRef.current = true
      taskIdRef.current = ''
      setSending(true)
      setStatusText('正在思考…')
      setInput('')
      setFiles([])
      setMessages((prev) => [...prev, userItem, assistantItem])

      let answer = ''
      let conversationId = convIdRef.current
      let resources: DeepSeekResource[] = []

      const applyAssistant = (patch: Partial<UiMessage>) => {
        if (!mountedRef.current) return
        setMessages((prev) =>
          prev.map((item) => (item.id === assistantId ? { ...item, ...patch } : item)),
        )
      }

      try {
        await runAuthed(async (token) => {
          await streamDeepSeekChat(
            token,
            app.id,
            {
              query,
              conversationId: conversationId || '',
              inputs: inputsPayload,
              files: filePayload,
            },
            {
              onDelta: (delta) => {
                answer += delta
                applyAssistant({ content: answer })
              },
              onReplace: (text) => {
                answer = text
                applyAssistant({ content: answer })
              },
              onStatus: (status) => {
                if (mountedRef.current) setStatusText(status)
              },
              onConversation: (cid) => {
                if (cid && cid !== conversationId) {
                  conversationId = cid
                  convIdRef.current = cid
                  if (mountedRef.current) setConvId(cid)
                }
              },
              onTask: (taskId) => {
                taskIdRef.current = taskId
              },
              onMessageEnd: (info) => {
                if (info.resources.length) resources = info.resources
              },
            },
            controller.signal,
          )
          if (conversationId) {
            try {
              const rawMessages = await fetchDeepSeekMessages(token, app.id, conversationId)
              const finalMessage = [...rawMessages].reverse().find((item) => item.answer)
              if (finalMessage) {
                answer = finalMessage.answer || answer
                if (finalMessage.resources.length) resources = finalMessage.resources
                applyAssistant({
                  content: answer,
                  resources,
                  pending: false,
                })
              }
              const nextConversations = await fetchDeepSeekConversations(token, app.id)
              if (mountedRef.current) setConversations(nextConversations)
            } catch {
              /* 同步历史失败时保留流式结果 */
            }
          }
        })
        applyAssistant({
          content: answer || '（没有返回内容）',
          resources: resources.length ? resources : undefined,
          pending: false,
        })
      } catch (err) {
        if (controller.signal.aborted) {
          applyAssistant({
            content: answer || '（已停止生成）',
            resources: resources.length ? resources : undefined,
            pending: false,
          })
        } else if (isAuthError(err)) {
          applyAssistant({
            content: answer || '登录状态已过期，请重新登录后重试。',
            pending: false,
          })
          promptReauth()
        } else {
          const message = friendlyAiError(err)
          applyAssistant({
            content: answer ? `${answer}\n\n（生成中断：${message}）` : `发送失败：${message}`,
            pending: false,
          })
        }
      } finally {
        if (mountedRef.current) {
          sendingRef.current = false
          setSending(false)
          setStatusText('')
        }
        if (abortRef.current === controller) abortRef.current = null
        taskIdRef.current = ''
      }
    },
    [files, input, inputValues, promptReauth, runAuthed, variableFiles],
  )

  const pickFiles = useCallback(
    async function pick(modeType: 'chat' | 'variable', field?: DeepSeekInputField) {
      const currentParams = paramsRef.current
      if (!currentParams) return
      const config =
        modeType === 'chat'
          ? currentParams.fileUpload
          : field
            ? pickerConfigForField(currentParams, field)
            : null
      if (!config || !config.enabled) return
      const existingCount =
        modeType === 'chat'
          ? files.length
          : field
            ? variableFiles[field.variable]?.length ?? 0
            : 0
      const remaining = config.maxFiles - existingCount
      if (remaining <= 0) {
        appAlert('已达数量上限', `最多可上传 ${config.maxFiles} 个文件。`)
        return
      }
      try {
        const result = await DocumentPicker.getDocumentAsync({
          type: '*/*',
          multiple: remaining > 1,
          copyToCacheDirectory: true,
        })
        if (result.canceled) return
        const assets = result.assets || []
        if (!assets.length) return
        for (const asset of assets) {
          if (asset.uri) pickedCacheUrisRef.current.add(asset.uri)
        }
        setUploading(true)
        const uploadedList: DeepSeekPendingFile[] = []
        for (const asset of assets.slice(0, remaining)) {
          const name = asset.name || '未命名文件'
          const mimeType = asset.mimeType || ''
          const isImage =
            mimeType.startsWith('image/') ||
            /\.(jpe?g|png|gif|webp|svg|bmp|heic|heif)$/i.test(name)
          const sizeMB = isImage ? config.imageSizeLimitMB : config.fileSizeLimitMB
          if (asset.size && asset.size > sizeMB * 1024 * 1024) {
            appAlert('文件过大', `${name} 超过 ${sizeMB} MB 限制。`)
            discardPickedFile(asset.uri)
            continue
          }
          let uploaded: DeepSeekUploadedFile
          try {
            uploaded = await runAuthed((token) =>
              uploadDeepSeekFile(token, {
                uri: asset.uri,
                name,
                mimeType: asset.mimeType,
                size: asset.size,
              }),
            )
          } catch (err) {
            discardPickedFile(asset.uri)
            throw err
          }
          uploadedList.push({ ...uploaded, localUri: asset.uri })
        }
        if (!uploadedList.length || !mountedRef.current) return
        if (modeType === 'chat') {
          setFiles((prev) => [...prev, ...uploadedList].slice(0, config.maxFiles))
        } else if (field) {
          setVariableFiles((prev) => {
            const existing = prev[field.variable] || []
            const next = field.type === 'file' ? uploadedList.slice(0, 1) : [...existing, ...uploadedList]
            return { ...prev, [field.variable]: next.slice(0, config.maxFiles) }
          })
        }
      } catch (err) {
        handleActionError(err, '上传文件失败')
      } finally {
        if (mountedRef.current) setUploading(false)
      }
    },
    [discardPickedFile, files.length, handleActionError, runAuthed, variableFiles],
  )

  const removeChatFile = useCallback(
    (id: string) => {
      const target = files.find((file) => file.id === id)
      if (target) discardPickedFile(target.localUri)
      setFiles((prev) => prev.filter((file) => file.id !== id))
    },
    [discardPickedFile, files],
  )

  const removeVariableFile = useCallback(
    (variable: string, id: string) => {
      const target = variableFiles[variable]?.find((file) => file.id === id)
      if (target) discardPickedFile(target.localUri)
      setVariableFiles((prev) => ({
        ...prev,
        [variable]: (prev[variable] || []).filter((file) => file.id !== id),
      }))
    },
    [discardPickedFile, variableFiles],
  )

  const copyAnswer = useCallback((text: string) => {
    void Clipboard.setStringAsync(text)
      .then(() => appAlert('已复制', '回答内容已复制到剪贴板。'))
      .catch(() => undefined)
  }, [])

  const fields = params?.fields || []
  const hasRequiredMissing = fields.some((field) => {
    if (!field.required) return false
    if (field.type === 'file' || field.type === 'file-list') {
      return !(variableFiles[field.variable]?.length > 0)
    }
    return !(inputValues[field.variable] || '').trim()
  })

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <PressableScale onPress={() => router.back()} hitSlop={10} style={styles.headerButton}>
        <ArrowLeft size={21} color={colors.text} />
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {activeApp?.name || 'DeepSeek'}
        </Text>
        <Text style={styles.headerSubtitle} numberOfLines={1}>
          湖北工程学院 AI 智能体
        </Text>
      </View>
      {phase === 'ready' ? (
        <>
          <PressableScale
            onPress={() => setSheet('apps')}
            hitSlop={8}
            style={styles.headerButton}
          >
            <LayoutGrid size={19} color={colors.text} />
          </PressableScale>
          <PressableScale
            onPress={() => setSheet('history')}
            hitSlop={8}
            style={styles.headerButton}
          >
            <MessagesSquare size={19} color={colors.text} />
          </PressableScale>
        </>
      ) : null}
    </View>
  )

  const renderAssistantAvatar = () => (
    <View style={styles.assistantAvatar}>
      <Image source={DEEPSEEK_AVATAR} style={styles.avatarImage} resizeMode="cover" />
    </View>
  )

  const renderMessage = (item: UiMessage) => {
    if (item.role === 'user') {
      return (
        <View key={item.id} style={styles.userRow}>
          <View style={styles.userBubbleWrap}>
            {item.files && item.files.length ? (
              <View style={styles.userFiles}>
                {item.files.map((file, fileIndex) => (
                  <View key={`${item.id}-f${fileIndex}`} style={styles.userFileCard}>
                    {file.type === 'image' && file.url ? (
                      <Image source={{ uri: file.url }} style={styles.userFileImage} />
                    ) : (
                      <FileText size={14} color="#ffffff" />
                    )}
                    <Text style={styles.userFileText} numberOfLines={1}>
                      {file.name || '文件'}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.userBubble}>
              <Text selectable style={styles.userBubbleText}>
                {item.content}
              </Text>
            </View>
          </View>
        </View>
      )
    }
    const showTyping = item.pending && !item.content.trim()
    return (
      <View key={item.id} style={styles.assistantRow}>
        {renderAssistantAvatar()}
        <View style={styles.assistantContent}>
          <View style={styles.assistantBubble}>
            {item.content.trim() ? (
              <AiMarkdown content={item.content} />
            ) : showTyping ? (
              <View style={styles.typingRow}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text style={styles.typingText}>{statusText || '正在思考…'}</Text>
              </View>
            ) : (
              <Text style={styles.emptyAnswerText}>（空回答）</Text>
            )}
            {item.pending && item.content.trim() ? (
              <View style={styles.streamingRow}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text style={styles.streamingText} numberOfLines={1}>
                  {statusText || '正在生成…'}
                </Text>
              </View>
            ) : null}
          </View>
          {item.resources && item.resources.length ? (
            <View style={styles.resources}>
              <PressableScale
                onPress={() =>
                  setExpandedResources((prev) => ({
                    ...prev,
                    [item.id]: !prev[item.id],
                  }))
                }
                hitSlop={6}
                style={styles.resourcesHeader}
              >
                {expandedResources[item.id] ? (
                  <ChevronDown size={13} color={colors.muted} />
                ) : (
                  <ChevronRight size={13} color={colors.muted} />
                )}
                <Text style={styles.resourcesTitle}>
                  参考资料 · {item.resources.length}
                </Text>
                <Text style={styles.resourcesToggle}>
                  {expandedResources[item.id] ? '收起' : '展开'}
                </Text>
              </PressableScale>
              {expandedResources[item.id]
                ? item.resources.map((resource, resourceIndex) => (
                    <PressableScale
                      key={`${item.id}-r${resourceIndex}`}
                      onPress={() => {
                        const target = absoluteAiUrl(resource.url)
                        if (/^https?:\/\//i.test(target)) {
                          void Linking.openURL(target).catch(() => undefined)
                        }
                      }}
                      style={styles.resourceCard}
                    >
                      <Text style={styles.resourceName} numberOfLines={2}>
                        {resource.title || resource.documentName || '参考资料'}
                      </Text>
                      {resource.content ? (
                        <Text style={styles.resourceContent} numberOfLines={3}>
                          {resource.content}
                        </Text>
                      ) : null}
                      {resource.url ? (
                        <Text style={styles.resourceLink} numberOfLines={1}>
                          {resource.url}
                        </Text>
                      ) : null}
                    </PressableScale>
                  ))
                : null}
            </View>
          ) : null}
          {!item.pending && item.content.trim() ? (
            <View style={styles.answerActions}>
              <PressableScale
                onPress={() => copyAnswer(item.content)}
                hitSlop={8}
                style={styles.answerAction}
              >
                <Copy size={13} color={colors.muted} />
                <Text style={styles.answerActionText}>复制</Text>
              </PressableScale>
            </View>
          ) : null}
        </View>
      </View>
    )
  }

  const renderWelcome = () => {
    const appName = activeApp?.name || 'DeepSeek'
    const opening =
      params?.openingStatement ||
      `你好，我是${appName}。有什么可以帮你？`
    return (
      <View style={styles.welcome}>
        <View style={styles.welcomeAvatar}>
          <Image source={DEEPSEEK_AVATAR} style={styles.avatarImage} resizeMode="cover" />
        </View>
        <Text style={styles.welcomeTitle}>{appName}</Text>
        <Text style={styles.welcomeMode}>{modeLabel(activeApp?.mode || '')}</Text>
        <View style={styles.welcomeCard}>
          <AiMarkdown content={opening} />
        </View>
        {params?.suggestedQuestions?.length ? (
          <View style={styles.suggestions}>
            <Text style={styles.suggestionsTitle}>试试这样问</Text>
            {params.suggestedQuestions.map((question) => (
              <PressableScale
                key={question}
                disabled={sending}
                onPress={() => void sendMessage(question)}
                style={({ pressed }) => [
                  styles.suggestionChip,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.suggestionText}>{question}</Text>
              </PressableScale>
            ))}
          </View>
        ) : null}
      </View>
    )
  }

  const renderComposer = () => {
    const canAttach = Boolean(params?.fileUpload?.enabled)
    const showFormButton = fields.length > 0
    return (
      <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {showFormButton ? (
          <PressableScale
            onPress={() => setSheet('form')}
            style={({ pressed }) => [styles.formBanner, pressed && { opacity: 0.75 }]}
          >
            <SlidersHorizontal size={15} color={ACCENT} />
            <Text style={styles.formBannerText} numberOfLines={1}>
              参数设置 · 已填 {fields.length - missingRequiredLabels(params!, inputValues, variableFiles).length}/{fields.length}
            </Text>
            {hasRequiredMissing ? <Text style={styles.formRequiredTag}>有必填项</Text> : null}
            <Text style={styles.formBannerAction}>填写</Text>
          </PressableScale>
        ) : null}
        {files.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pendingFiles}>
            {files.map((file) => (
              <View key={file.id} style={styles.pendingFile}>
                {file.type === 'image' && file.localUri ? (
                  <Image source={{ uri: file.localUri }} style={styles.pendingThumb} />
                ) : (
                  <FileText size={15} color={colors.muted} />
                )}
                <Text style={styles.pendingFileName} numberOfLines={1}>
                  {file.name}
                </Text>
                <PressableScale onPress={() => removeChatFile(file.id)} hitSlop={6}>
                  <X size={13} color={colors.muted} />
                </PressableScale>
              </View>
            ))}
          </ScrollView>
        ) : null}
        {sending ? (
          <View style={styles.statusBar}>
            <ActivityIndicator size="small" color={ACCENT} />
            <Text style={styles.statusBarText} numberOfLines={1}>
              {statusText || '正在生成…'}
            </Text>
          </View>
        ) : null}
        <View style={styles.composer}>
          {canAttach ? (
            <PressableScale
              onPress={() => void pickFiles('chat')}
              disabled={sending || uploading}
              hitSlop={6}
              style={styles.attachButton}
            >
              {uploading ? (
                <ActivityIndicator size="small" color={ACCENT} />
              ) : (
                <Paperclip size={19} color={sending ? colors.subtle : colors.muted} />
              )}
            </PressableScale>
          ) : null}
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="给 DeepSeek 发送消息…"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            multiline
            maxLength={4000}
            editable={!sending}
            textAlignVertical="center"
          />
          {sending ? (
            <PressableScale onPress={stopGeneration} style={styles.stopButton} hitSlop={6}>
              <Square size={15} color="#ffffff" fill="#ffffff" />
            </PressableScale>
          ) : (
            <PressableScale
              onPress={() => void sendMessage()}
              disabled={!input.trim() || uploading}
              style={[
                styles.sendButton,
                (!input.trim() || uploading) && { opacity: 0.4 },
              ]}
              hitSlop={6}
            >
              <Send size={17} color="#ffffff" />
            </PressableScale>
          )}
        </View>
      </View>
    )
  }

  const renderSheetContent = () => {
    if (sheet === 'apps') {
      return (
        <>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>AI 应用（{apps.length}）</Text>
            <PressableScale onPress={() => setSheet(null)} hitSlop={8} style={styles.sheetClose}>
              <X size={18} color={colors.muted} />
            </PressableScale>
          </View>
          <Text style={styles.sheetNote}>湖北工程学院 AI 智能体平台，点选应用即可开始对话。</Text>
          <ScrollView style={styles.sheetList} contentContainerStyle={{ paddingBottom: 10 }}>
            {apps.map((app) => {
              const selected = activeApp?.id === app.id
              return (
                <PressableScale
                  key={app.id}
                  onPress={() => selectApp(app)}
                  style={({ pressed }) => [
                    styles.appRow,
                    selected && { backgroundColor: colors.indigoSoft },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <View style={styles.appIconWrap}>
                    <AiAppIcon uri={appIcons[app.id] || ''} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.appRowName} numberOfLines={1}>
                      {app.name}
                    </Text>
                    <Text style={styles.appRowMode}>{modeLabel(app.mode)}</Text>
                  </View>
                  {selected ? <Check size={17} color={ACCENT} /> : null}
                </PressableScale>
              )
            })}
          </ScrollView>
          <PressableScale
            onPress={() => {
              setSheet(null)
              appAlert('切换登录账号', '将清除本机保存的 AI 登录状态，并通过统一身份认证重新登录。', [
                { text: '取消', style: 'cancel' },
                { text: '重新登录', style: 'destructive', onPress: () => startBridge() },
              ])
            }}
            style={styles.sheetFooterButton}
          >
            <RefreshCw size={15} color={colors.muted} />
            <Text style={styles.sheetFooterText}>切换统一认证账号 / 重新登录</Text>
          </PressableScale>
        </>
      )
    }
    if (sheet === 'history') {
      return (
        <>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>对话记录</Text>
            <PressableScale onPress={() => setSheet(null)} hitSlop={8} style={styles.sheetClose}>
              <X size={18} color={colors.muted} />
            </PressableScale>
          </View>
          <PressableScale onPress={startNewChat} style={styles.newChatButton}>
            <Plus size={17} color={ACCENT} />
            <Text style={styles.newChatText}>新建对话</Text>
          </PressableScale>
          <ScrollView style={styles.sheetList} contentContainerStyle={{ paddingBottom: 10 }}>
            {historyLoading ? (
              <View style={styles.sheetLoading}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text style={styles.sheetNote}>正在加载对话…</Text>
              </View>
            ) : conversations.length ? (
              conversations.map((conversation) => {
                const selected = convId === conversation.id
                return (
                  <PressableScale
                    key={conversation.id}
                    onPress={() => void openConversation(conversation)}
                    style={({ pressed }) => [
                      styles.conversationRow,
                      selected && { backgroundColor: colors.indigoSoft },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Clock size={15} color={colors.muted} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.conversationName} numberOfLines={1}>
                        {conversation.name || '新对话'}
                      </Text>
                      <Text style={styles.conversationMeta}>
                        {formatChatTime(conversation.updatedAt || conversation.createdAt)}
                      </Text>
                    </View>
                    <PressableScale
                      onPress={() => deleteConversation(conversation)}
                      hitSlop={10}
                      style={styles.deleteButton}
                    >
                      <Trash size={15} color={colors.muted} />
                    </PressableScale>
                  </PressableScale>
                )
              })
            ) : (
              <View style={styles.sheetEmpty}>
                <MessagesSquare size={24} color={colors.subtle} />
                <Text style={styles.sheetNote}>还没有历史对话，开始提问后会出现在这里。</Text>
              </View>
            )}
          </ScrollView>
        </>
      )
    }
    if (sheet === 'form') {
      return (
        <>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>参数设置</Text>
            <PressableScale onPress={() => setSheet(null)} hitSlop={8} style={styles.sheetClose}>
              <X size={18} color={colors.muted} />
            </PressableScale>
          </View>
          <ScrollView
            style={styles.sheetList}
            contentContainerStyle={{ paddingBottom: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {fields.map((field) => {
              const value = inputValues[field.variable] || ''
              const chosenFiles = variableFiles[field.variable] || []
              return (
                <View key={field.variable} style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {field.label}
                    {field.required ? <Text style={{ color: colors.red }}> *</Text> : null}
                  </Text>
                  {field.type === 'select' ? (
                    <View style={styles.optionWrap}>
                      {field.options.map((option) => {
                        const selected = value === option
                        return (
                          <PressableScale
                            key={option}
                            onPress={() =>
                              setInputValues((prev) => ({
                                ...prev,
                                [field.variable]: selected ? '' : option,
                              }))
                            }
                            style={[
                              styles.optionChip,
                              selected && {
                                backgroundColor: colors.indigoSoft,
                                borderColor: ACCENT,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.optionText,
                                selected && { color: ACCENT, fontWeight: '700' },
                              ]}
                            >
                              {option}
                            </Text>
                          </PressableScale>
                        )
                      })}
                    </View>
                  ) : field.type === 'file' || field.type === 'file-list' ? (
                    <View>
                      {chosenFiles.map((file) => (
                        <View key={file.id} style={styles.fieldFileRow}>
                          <FileText size={14} color={colors.muted} />
                          <Text style={styles.fieldFileName} numberOfLines={1}>
                            {file.name}
                          </Text>
                          <PressableScale
                            onPress={() => removeVariableFile(field.variable, file.id)}
                            hitSlop={8}
                          >
                            <X size={14} color={colors.muted} />
                          </PressableScale>
                        </View>
                      ))}
                      <PressableScale
                        onPress={() => void pickFiles('variable', field)}
                        disabled={uploading}
                        style={styles.fieldFileButton}
                      >
                        {uploading ? (
                          <ActivityIndicator size="small" color={ACCENT} />
                        ) : (
                          <ImagePlus size={15} color={ACCENT} />
                        )}
                        <Text style={styles.fieldFileButtonText}>
                          {chosenFiles.length ? '继续添加文件' : '选择文件'}
                        </Text>
                      </PressableScale>
                    </View>
                  ) : (
                    <TextInput
                      value={value}
                      onChangeText={(text) =>
                        setInputValues((prev) => ({ ...prev, [field.variable]: text }))
                      }
                      placeholder={field.label}
                      placeholderTextColor={colors.subtle}
                      style={[
                        styles.fieldInput,
                        field.type === 'paragraph' && { minHeight: 82, textAlignVertical: 'top' },
                      ]}
                      multiline={field.type === 'paragraph'}
                      keyboardType={field.type === 'number' ? 'numeric' : 'default'}
                      maxLength={field.maxLength}
                    />
                  )}
                </View>
              )
            })}
            <PressableScale onPress={() => setSheet(null)} style={styles.formDoneButton}>
              <Text style={styles.formDoneText}>完成</Text>
            </PressableScale>
          </ScrollView>
        </>
      )
    }
    return null
  }

  const renderPhaseContent = () => {
    if (phase === 'ready') {
      return (
        <>
          <ScrollView
            ref={scrollRef}
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          >
            {messages.length === 0 ? renderWelcome() : messages.map(renderMessage)}
          </ScrollView>
          {renderComposer()}
        </>
      )
    }
    if (phase === 'auth') {
      return (
        <View style={styles.centerState}>
          <View style={styles.stateIcon}>
            <Bot size={28} color="#ffffff" />
          </View>
          <ActivityIndicator size="small" color={ACCENT} />
          <Text style={styles.stateTitle}>正在登录 AI 智能体</Text>
          <Text style={styles.stateDesc}>
            正在通过统一身份认证自动登录，请保持校园网连接。
          </Text>
        </View>
      )
    }
    if (phase === 'error') {
      return (
        <View style={styles.centerState}>
          <View style={[styles.stateIcon, { backgroundColor: colors.red }]}>
            <Info size={26} color="#ffffff" />
          </View>
          <Text style={styles.stateTitle}>无法使用 AI 智能体</Text>
          <Text style={styles.stateDesc}>{phaseError}</Text>
          <View style={styles.stateActions}>
            <PressableScale onPress={() => void bootstrap()} style={styles.primaryButton}>
              <RefreshCw size={16} color="#ffffff" />
              <Text style={styles.primaryButtonText}>重试</Text>
            </PressableScale>
            <PressableScale
              onPress={() => router.push('/hbeu-login')}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>去登录统一身份认证</Text>
            </PressableScale>
          </View>
        </View>
      )
    }
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="small" color={ACCENT} />
        <Text style={styles.stateDesc}>{phaseMessage}</Text>
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {renderHeader()}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {renderPhaseContent()}
      </KeyboardAvoidingView>

      {phase === 'auth' ? (
        <View pointerEvents="none" style={styles.hiddenBridge}>
          <WebView<Record<string, unknown>>
            key={bridgeKey}
            ref={webRef}
            source={{ uri: AI_AUTH_URL }}
            style={{ width: 1, height: 1 }}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            cacheEnabled={false}
            mixedContentMode="always"
            setSupportMultipleWindows={false}
            injectedJavaScriptBeforeContentLoaded={AUTH_BRIDGE_JS}
            injectedJavaScript={AUTH_BRIDGE_JS}
            onLoadEnd={() => webRef.current?.injectJavaScript(AUTH_BRIDGE_JS)}
            onMessage={onBridgeMessage}
            onError={onBridgeError}
          />
        </View>
      ) : null}

      <Modal
        visible={sheet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(null)} />
          <View
            style={[
              styles.sheetPanel,
              { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 12) },
            ]}
          >
            {renderSheetContent()}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

function createStyles(colors: ThemeColors, mode: 'light' | 'dark') {
  const assistantBubble = mode === 'dark' ? '#18202B' : '#FFFFFF'
  const assistantBorder = mode === 'dark' ? '#273141' : '#E9ECF5'
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingBottom: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
    },
    headerButton: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    headerTitle: { color: colors.text, fontSize: 15.5, fontWeight: '800' },
    headerSubtitle: { marginTop: 1, color: colors.muted, fontSize: 10 },
    chatScroll: { flex: 1 },
    chatContent: { paddingHorizontal: 14, paddingTop: 16, paddingBottom: 18 },
    welcome: { alignItems: 'center', paddingTop: 26, paddingHorizontal: 8 },
    welcomeAvatar: {
      width: 58,
      height: 58,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ACCENT,
      overflow: 'hidden',
      boxShadow: '0px 6px 12px rgba(30,27,75,0.18)',
    },
    welcomeTitle: { marginTop: 12, color: colors.text, fontSize: 19, fontWeight: '800' },
    welcomeMode: { marginTop: 3, color: colors.muted, fontSize: 11 },
    welcomeCard: {
      width: '100%',
      marginTop: 16,
      padding: 14,
      borderRadius: 18,
      backgroundColor: assistantBubble,
      borderWidth: 1,
      borderColor: assistantBorder,
    },
    suggestions: { width: '100%', marginTop: 18, gap: 8 },
    suggestionsTitle: { color: colors.muted, fontSize: 11, fontWeight: '700', marginLeft: 2 },
    suggestionChip: {
      paddingHorizontal: 13,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    suggestionText: { color: colors.text, fontSize: 12.5, lineHeight: 18 },
    userRow: { alignItems: 'flex-end', marginBottom: 14 },
    userBubbleWrap: { maxWidth: '86%', alignItems: 'flex-end', gap: 6 },
    userBubble: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 18,
      borderBottomRightRadius: 6,
      backgroundColor: ACCENT,
    },
    userBubbleText: { color: '#ffffff', fontSize: 14, lineHeight: 21 },
    userFiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
    userFileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 10,
      backgroundColor: 'rgba(79,70,229,0.16)',
      maxWidth: 180,
    },
    userFileImage: { width: 24, height: 24, borderRadius: 6 },
    userFileText: { color: colors.text, fontSize: 10.5, flexShrink: 1 },
    assistantRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 16 },
    assistantAvatar: {
      width: 30,
      height: 30,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ACCENT,
      marginTop: 2,
      overflow: 'hidden',
    },
    avatarImage: { width: '100%', height: '100%' },
    assistantContent: { flex: 1, minWidth: 0 },
    assistantBubble: {
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderRadius: 18,
      borderTopLeftRadius: 6,
      backgroundColor: assistantBubble,
      borderWidth: 1,
      borderColor: assistantBorder,
    },
    typingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    typingText: { color: colors.muted, fontSize: 12 },
    streamingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
      paddingTop: 7,
      borderTopWidth: 1,
      borderTopColor: colors.line,
    },
    streamingText: { color: colors.muted, fontSize: 10.5, flex: 1 },
    emptyAnswerText: { color: colors.muted, fontSize: 12 },
    answerActions: { flexDirection: 'row', marginTop: 5, paddingLeft: 3 },
    answerAction: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
    answerActionText: { color: colors.muted, fontSize: 10.5 },
    resources: { marginTop: 8, gap: 6 },
    resourcesHeader: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    resourcesTitle: { color: colors.muted, fontSize: 10.5, fontWeight: '700' },
    resourcesToggle: { marginLeft: 'auto', color: colors.indigo, fontSize: 10.5, fontWeight: '600' },
    resourceCard: {
      padding: 9,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    resourceName: { color: colors.text, fontSize: 11.5, fontWeight: '700' },
    resourceContent: { marginTop: 3, color: colors.muted, fontSize: 10.5, lineHeight: 15 },
    resourceLink: { marginTop: 3, color: colors.indigo, fontSize: 9.5 },
    composerWrap: {
      paddingHorizontal: 12,
      paddingTop: 8,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.line,
    },
    formBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 7,
      marginBottom: 7,
      borderRadius: 12,
      backgroundColor: colors.indigoSoft,
    },
    formBannerText: { flex: 1, color: colors.text, fontSize: 11 },
    formRequiredTag: { color: colors.red, fontSize: 10, fontWeight: '700' },
    formBannerAction: { color: ACCENT, fontSize: 11, fontWeight: '800' },
    pendingFiles: { gap: 7, paddingBottom: 7 },
    pendingFile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 8,
      height: 34,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
      maxWidth: 190,
    },
    pendingThumb: { width: 24, height: 24, borderRadius: 6 },
    pendingFileName: { color: colors.text, fontSize: 10.5, maxWidth: 105 },
    statusBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingBottom: 6,
      paddingHorizontal: 3,
    },
    statusBarText: { color: colors.muted, fontSize: 10.5, flex: 1 },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
    attachButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    input: {
      flex: 1,
      minHeight: 42,
      maxHeight: 118,
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 10,
      borderRadius: 21,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 14,
      fontFamily: 'sans-serif',
      lineHeight: 20,
    },
    sendButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ACCENT,
    },
    stopButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.red,
    },
    centerState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 30,
      gap: 10,
    },
    stateIcon: {
      width: 58,
      height: 58,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ACCENT,
      marginBottom: 4,
    },
    stateTitle: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
    stateDesc: { color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: 'center' },
    stateError: { color: colors.red, fontSize: 11.5, textAlign: 'center' },
    stateActions: { marginTop: 10, alignItems: 'center', gap: 10 },
    primaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 20,
      height: 42,
      borderRadius: 14,
      backgroundColor: ACCENT,
    },
    primaryButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    secondaryButton: {
      paddingHorizontal: 18,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    secondaryButtonText: { color: colors.text, fontSize: 12.5, fontWeight: '600' },
    hiddenBridge: {
      position: 'absolute',
      top: 0,
      left: 0,
      width: 1,
      height: 1,
      opacity: 0,
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(10,14,25,0.45)',
    },
    sheetPanel: {
      maxHeight: '82%',
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    sheetHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
    sheetTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '800' },
    sheetClose: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    sheetNote: { color: colors.muted, fontSize: 11, lineHeight: 17, marginBottom: 4 },
    sheetList: { marginTop: 5 },
    sheetLoading: { alignItems: 'center', gap: 8, paddingVertical: 24 },
    sheetEmpty: { alignItems: 'center', gap: 8, paddingVertical: 28 },
    appRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 14,
    },
    appIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
      overflow: 'hidden',
    },
    appIconImage: { width: 40, height: 40, borderRadius: 13 },
    appRowName: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
    appRowMode: { marginTop: 2, color: colors.muted, fontSize: 10 },
    sheetFooterButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 42,
      marginTop: 8,
      borderRadius: 13,
      backgroundColor: colors.surfaceAlt,
    },
    sheetFooterText: { color: colors.muted, fontSize: 11.5, fontWeight: '600' },
    newChatButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 42,
      paddingHorizontal: 12,
      borderRadius: 13,
      backgroundColor: colors.indigoSoft,
      marginBottom: 4,
    },
    newChatText: { color: ACCENT, fontSize: 12.5, fontWeight: '700' },
    conversationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderRadius: 13,
    },
    conversationName: { color: colors.text, fontSize: 13, fontWeight: '600' },
    conversationMeta: { marginTop: 2, color: colors.muted, fontSize: 9.5 },
    deleteButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
    fieldBlock: { marginBottom: 14 },
    fieldLabel: { color: colors.text, fontSize: 12.5, fontWeight: '700', marginBottom: 6 },
    fieldInput: {
      minHeight: 42,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 13,
      fontFamily: 'sans-serif',
    },
    optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    optionChip: {
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surfaceAlt,
    },
    optionText: { color: colors.text, fontSize: 12 },
    fieldFileButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      height: 38,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
      alignSelf: 'flex-start',
    },
    fieldFileButtonText: { color: ACCENT, fontSize: 12, fontWeight: '600' },
    fieldFileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.surfaceAlt,
      marginBottom: 6,
    },
    fieldFileName: { flex: 1, color: colors.text, fontSize: 11.5 },
    formDoneButton: {
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: ACCENT,
      marginTop: 4,
    },
    formDoneText: { color: '#ffffff', fontSize: 13.5, fontWeight: '700' },
  })
}

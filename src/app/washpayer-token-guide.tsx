import { useMemo, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router } from 'expo-router'
import * as Clipboard from 'expo-clipboard'
import { LinearGradient } from 'expo-linear-gradient'
import { StatusBar } from 'expo-status-bar'
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronLeft,
  Copy,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Monitor,
  ShieldCheck,
  Smartphone,
} from 'lucide-react-native'
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../components/AppDialog'
import { WASHPAYER_AI_PROMPT, WASHPAYER_PAGE_URL } from '../constants/washpayerGuide'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'

interface GuideStep {
  no: number
  title: string
  lead?: string
  details: string[]
  tip?: string
  url?: string
  image: ImageSourcePropType
}

const STEPS: GuideStep[] = [
  {
    no: 1,
    title: '在电脑上登录微信，打开充电页面',
    lead: '先准备一台电脑，打开并登录电脑微信。',
    details: [
      '复制下方充电页面网址，发到电脑微信「文件传输助手」，在电脑上点开它；如果聊天里已经有「电动车充电」卡片，也可以直接点卡片。',
      '看到充电页面能正常显示余额或「我的」页面，就说明微信登录状态没问题。把这个窗口留在后台，先不要关闭。',
    ],
    tip: '只需要电脑微信保持登录。页面里不用点任何按钮，也不用在手机上做别的操作。',
    url: WASHPAYER_PAGE_URL,
    image: require('../../assets/guide/01-wechat-pc.jpg'),
  },
  {
    no: 2,
    title: '在手机上复制「给 AI 的指令」',
    lead: '打开手机上的湖工通 → 电动车充电。',
    details: [
      '如果还没登录，会看到「登录电动车充电」卡片，点「登录 / 粘贴令牌」；也可以直接点登录卡片下方的「不会获取令牌？查看小白图文教程」进入本页。',
      '在教程页顶部或底部点「复制给 AI 的指令」（令牌输入弹窗底部也有同一个按钮），提示已复制即可。',
    ],
    tip: '指令里已经写好了每一步操作和安全要求，不需要自己改字。',
    image: require('../../assets/guide/02-copy-prompt.jpg'),
  },
  {
    no: 3,
    title: '在电脑上打开 AI 助手，使用本地工作模式',
    lead: '推荐 Qoder 桌面版；必须使用本地工作模式（本地工作区），不要使用普通「对话」。',
    details: [
      '在电脑上打开能执行本地命令的 AI 助手（推荐 Qoder 桌面版），选择「打开本地文件夹 / 工作区」，进入「本地工作模式」；不要点进普通「对话」或聊天入口。',
      '在本地工作模式的输入框里粘贴刚才复制的指令（Ctrl + V），确认开头是“请帮我获取「湖工后勤生活服务」电动车充电平台的登录令牌…”，然后点发送。',
      '发送后 AI 会自动检查电脑环境，并一步步告诉你需要做什么。请等它操作完成，不要关闭 AI 窗口。',
    ],
    tip: '必须使用本地工作模式 / 工作区：普通对话模式不能执行本机命令，也不能安装工具或修改系统代理，后续步骤将无法完成。找不到本地工作模式时，请改用 Qoder 桌面版。',
    image: require('../../assets/guide/03-ai-chat.jpg'),
  },
  {
    no: 4,
    title: '按 AI 提示允许安装和授权',
    lead: 'AI 可能会请求安装 Python、mitmproxy，或弹出权限确认。',
    details: [
      '弹窗一律点「是」「允许」「安装」；如果 AI 询问“是否允许执行命令”，同样选「允许」或「同意」。',
      '安装过程可能需要 1～2 分钟，耐心等待，不要关闭窗口。',
      '当 AI 说“已开始监听，请刷新电脑微信里的充电页面”，说明监听已经准备好，进入下一步。',
    ],
    tip: '这些操作只在你的电脑本地进行。按 AI 指引点允许即可，不要安装来路不明的程序或把令牌发给他人。',
    image: require('../../assets/guide/04-allow-install.jpg'),
  },
  {
    no: 5,
    title: '刷新电脑微信里的充电页面',
    lead: '让充电页面重新加载一次，AI 才能抓到登录请求。',
    details: [
      '切回电脑微信里的充电页面，点页面右上角的刷新按钮（圆形箭头图标），或者按键盘 Ctrl + R / F5。',
      '等待页面重新加载出来即可，不需要在页面里点任何按钮。',
      '加载完成后，AI 会自动从请求头里找到 jwt-token，并继续回复你。',
    ],
    image: require('../../assets/guide/05-refresh-wechat.jpg'),
  },
  {
    no: 6,
    title: '从 AI 的回复里复制令牌',
    lead: 'AI 会回复一串以 eyJ 开头的长字符，这就是登录令牌。',
    details: [
      '在 AI 回复的深色代码块里，令牌通常在一行内，以 eyJ 开头，大约 200 个字符。',
      '点代码块右上角的复制按钮（两个重叠小方块的图标）。如果没有复制按钮，用鼠标选中整段以 eyJ 开头的字符，按 Ctrl + C 复制。',
      '确认复制的是完整的一整行：以 eyJ 开头，中间没有空格、省略号或换行。',
    ],
    tip: '令牌相当于你的充电账户登录凭证，只保存在本机，不要发给陌生人，也不要在公开页面或群里展示。',
    image: require('../../assets/guide/06-copy-token.jpg'),
  },
  {
    no: 7,
    title: '把令牌发到手机',
    lead: '把整段令牌从电脑发到手机，方便下一步粘贴。',
    details: [
      '在电脑微信里打开「文件传输助手」，把刚复制的令牌粘贴进去并发送。',
      '在手机微信的「文件传输助手」里找到这条消息，长按它 → 点「复制」。',
      '也可以用其他方式把整段令牌发到手机并复制，关键是手机剪贴板里要有一整段以 eyJ 开头的令牌。',
    ],
    image: require('../../assets/guide/07-send-to-phone.jpg'),
  },
  {
    no: 8,
    title: '回到湖工通，一键读取并登录',
    lead: '把令牌粘贴进 App，验证通过后就登录成功了。',
    details: [
      '打开湖工通 → 电动车充电，点「登录 / 粘贴令牌」。',
      '点输入框右上角的「一键读取剪贴板」，App 会自动填入以 eyJ 开头的令牌；也可以长按输入框手动粘贴。',
      '确认输入框里是一整段 eyJ 开头的字符后，点绿色按钮「验证并保存」，等 1～2 秒弹窗自动关闭即登录成功。',
    ],
    tip: '如果提示“剪贴板里没有找到以 eyJ 开头的登录令牌”，说明手机剪贴板里不是令牌，回到第 7 步重新长按消息复制一次。',
    image: require('../../assets/guide/08-paste-in-app.jpg'),
  },
  {
    no: 9,
    title: '让 AI 恢复电脑代理并清理证书',
    lead: '抓包用的代理和证书只是临时的，用完要恢复。',
    details: [
      '回到电脑上 AI 助手的本地工作模式（本地工作区）输入框，发送一句：“令牌已拿到，请帮我恢复系统代理、关闭 mitmproxy，并删除临时证书。”',
      'AI 会恢复系统代理、关闭 mitmproxy、删除临时 CA 证书，并回复“已恢复代理”。',
      '如果电脑突然上不了网：先给 AI 发“请恢复代理”；或者打开 Windows 设置 → 网络和 Internet → 代理，关闭「使用代理服务器」。',
    ],
    image: require('../../assets/guide/09-restore-proxy.jpg'),
  },
  {
    no: 10,
    title: '完成检查',
    lead: '回到湖工通，确认登录后的页面状态。',
    details: [
      '电动车充电页顶部应显示充电钱包余额，下方出现「扫码充电」和「附近充电站」，不再显示登录卡片。',
      '余额旁会出现「自定义充值」入口，可以输入金额或选择套餐充值；如果场地后台暂未开放自定义金额，页面会如实显示服务器返回的提示。',
      '令牌有效期约 30 天。到期后页面会提示令牌失效，从第 1 步重新获取一次新令牌粘贴即可，已绑定的设备不会丢失。',
    ],
    image: require('../../assets/guide/10-done.jpg'),
  },
]

const FAQS = [
  {
    q: 'AI 说电脑上没有 Python / mitmproxy，安装失败怎么办？',
    a: '把 AI 的报错原文直接发给它，让它重试；也可以让它使用阿里云镜像安装（https://mirrors.aliyun.com/pypi/simple/）。检查电脑网络是否正常后再试一次。',
  },
  {
    q: '刷新了电脑微信里的充电页面，但 AI 说没找到 jwt-token？',
    a: '确认刷新是在 AI 提示“已开始监听”之后进行的，并且电脑微信里的充电页面能正常显示内容。也可以让 AI 再检查一次，只查看 washpayer.com 的请求，不要展示其他聊天内容。',
  },
  {
    q: '粘贴令牌后提示“令牌已失效”或验证失败？',
    a: '先确认复制的是完整的一整行（开头 eyJ，没有省略号或空格），再回到第 7 步重新复制。仍然失败就从第 1 步重新获取一次新令牌。',
  },
  {
    q: 'AI 只有普通「对话」，找不到本地工作模式怎么办？',
    a: '普通对话模式无法执行你电脑上的本地命令，也不能安装 mitmproxy 或修改系统代理。请使用支持本地执行的 AI 助手（推荐 Qoder 桌面版），打开本地文件夹 / 工作区，切换到本地工作模式后再粘贴指令发送。',
  },
  {
    q: '这样做安全吗？会不会泄露我的微信聊天记录？',
    a: '全程在你自己的电脑本地完成，指令里也要求 AI 只查看 washpayer.com 的请求，不展示其他 Cookie 或聊天内容。拿到令牌后会让 AI 恢复代理、关闭 mitmproxy 并删除临时证书；令牌只保存在本机。',
  },
  {
    q: '没有电脑或者电脑没装 AI 助手怎么办？',
    a: '需要用一台已登录电脑微信的电脑，以及能执行本地命令的 AI 助手（如 Qoder 桌面版）。不要使用在线代抓、陌生人代取或不明网页，以免账户凭证泄露。',
  },
]

export default function WashpayerTokenGuideScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [copied, setCopied] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [zoom, setZoom] = useState<{ src: ImageSourcePropType; title: string } | null>(null)

  const copyPageUrl = async (url: string) => {
    try {
      await Clipboard.setStringAsync(url)
      setCopiedUrl(true)
      appAlert(
        '已复制充电页面网址',
        '把网址发到电脑微信「文件传输助手」，在电脑微信里点开即可。',
        [{ text: '知道了' }],
      )
    } catch {
      appAlert('复制失败', '请长按上方网址手动复制。')
    }
  }

  const copyPrompt = async () => {
    try {
      await Clipboard.setStringAsync(WASHPAYER_AI_PROMPT)
      setCopied(true)
      appAlert(
        '已复制给 AI 的指令',
        '现在打开电脑上的 AI 助手（如 Qoder 桌面版），进入「本地工作模式 / 工作区」，粘贴并发送；不要使用普通对话模式。',
        [{ text: '知道了' }],
      )
    } catch {
      appAlert('复制失败', '请稍后在令牌输入弹窗里点「复制给 AI 的指令」再试一次。')
    }
  }

  const goPasteToken = () => {
    router.replace({ pathname: '/(tabs)/life', params: { segment: 'charge', openLogin: '1' } })
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 112 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={
            mode === 'dark'
              ? ['#065f46', '#047857', '#0f766e']
              : ['#059669', '#10b981', '#14b8a6']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + 8 }]}
        >
          <View style={styles.heroTop}>
            <PressableScale onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
              <ChevronLeft size={20} color="#fff" />
            </PressableScale>
            <Text style={styles.heroTopTitle}>小白图文教程</Text>
            <View style={{ width: 34 }} />
          </View>
          <View style={styles.heroBadge}>
            <BookOpen size={16} color="#fff" />
            <Text style={styles.heroBadgeText}>电动车充电 · 获取登录令牌</Text>
          </View>
          <Text style={styles.heroTitle}>用电脑微信 + AI 助手{'\n'}一步步拿到充电登录令牌</Text>
          <Text style={styles.heroSub}>
            跟着下面 10 步操作，大约 5 分钟；每步都有示意图，点击图片可以放大查看。
          </Text>
          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>10 步 · 约 5 分钟</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>令牌约 30 天有效</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>仅保存在本机</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.prepareCard}>
            <Text style={styles.cardTitle}>开始前准备</Text>
            <View style={styles.prepareRow}>
              <View style={styles.prepareIcon}>
                <Monitor size={16} color="#059669" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prepareLabel}>一台电脑</Text>
                <Text style={styles.prepareText}>已登录电脑微信，用来打开充电页面。</Text>
              </View>
            </View>
            <View style={styles.prepareRow}>
              <View style={[styles.prepareIcon, { backgroundColor: colors.skySoft }]}>
                <BookOpen size={16} color={colors.sky} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prepareLabel}>电脑上的 AI 助手</Text>
                <Text style={styles.prepareText}>
                  推荐 Qoder 桌面版，并切换到本地工作模式（工作区），不要使用普通对话。
                </Text>
              </View>
            </View>
            <View style={styles.prepareRow}>
              <View style={[styles.prepareIcon, { backgroundColor: colors.indigoSoft }]}>
                <Smartphone size={16} color={colors.indigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prepareLabel}>手机上的湖工通</Text>
                <Text style={styles.prepareText}>用来复制指令、读取令牌并验证登录。</Text>
              </View>
            </View>
            <View style={styles.safetyNote}>
              <ShieldCheck size={15} color="#059669" />
              <Text style={styles.safetyNoteText}>
                全程只在你自己的电脑本地处理；拿到令牌后让 AI 恢复代理并删除临时证书，令牌只保存在本机。
              </Text>
            </View>
          </View>

          <View style={styles.modeNote}>
            <AlertTriangle size={16} color={colors.red} />
            <View style={{ flex: 1 }}>
              <Text style={styles.modeNoteTitle}>
                必须使用 AI 的「本地工作模式」，不要使用普通「对话」
              </Text>
              <Text style={styles.modeNoteText}>
                普通对话模式无法执行你电脑上的本地命令，不能安装工具或修改系统代理。推荐使用 Qoder 桌面版：打开本地文件夹 / 工作区，在本地工作模式里发送指令。
              </Text>
            </View>
          </View>

          <View style={styles.quickCard}>
            <Text style={styles.quickTitle}>第一步先复制指令</Text>
            <Text style={styles.quickText}>
              点一下按钮，把完整指令复制到剪贴板；第 3 步在电脑 AI 的「本地工作模式 / 工作区」输入框里粘贴（Ctrl + V）并发送，不要在普通对话里发送。
            </Text>
            <PressableScale
              onPress={() => void copyPrompt()}
              style={[styles.quickBtn, copied && styles.quickBtnDone]}
            >
              {copied ? <Check size={16} color="#fff" /> : <Copy size={16} color="#fff" />}
              <Text style={styles.quickBtnText}>
                {copied ? '已复制，去电脑上粘贴给 AI' : '复制给 AI 的指令'}
              </Text>
            </PressableScale>
          </View>

          <View style={styles.stepsHead}>
            <Text style={styles.stepsHeadTitle}>图文步骤（共 10 步）</Text>
            <Text style={styles.stepsHeadSub}>AI 需用本地工作模式</Text>
          </View>

          {STEPS.map((step) => (
            <View key={step.no} style={styles.stepCard}>
              <View style={styles.stepHead}>
                <View style={styles.stepNo}>
                  <Text style={styles.stepNoText}>{step.no}</Text>
                </View>
                <Text style={styles.stepTitle}>{step.title}</Text>
              </View>
              {step.lead ? <Text style={styles.stepLead}>{step.lead}</Text> : null}
              <View style={styles.detailList}>
                {step.details.map((line, index) => (
                  <View key={index} style={styles.detailRow}>
                    <View style={styles.detailDot} />
                    <Text style={styles.detailText}>{line}</Text>
                  </View>
                ))}
              </View>
              {step.tip ? (
                <View style={styles.stepTip}>
                  <Lightbulb size={14} color={colors.amber} />
                  <Text style={styles.stepTipText}>{step.tip}</Text>
                </View>
              ) : null}
              {step.url ? (
                <View style={styles.urlCard}>
                  <Text style={styles.urlLabel}>充电页面网址（在电脑微信里打开）</Text>
                  <Text style={styles.urlText} selectable>
                    {step.url}
                  </Text>
                  <PressableScale
                    onPress={() => void copyPageUrl(step.url!)}
                    style={[styles.urlCopyBtn, copiedUrl && styles.quickBtnDone]}
                  >
                    {copiedUrl ? <Check size={14} color="#fff" /> : <Copy size={14} color="#fff" />}
                    <Text style={styles.urlCopyText}>
                      {copiedUrl ? '已复制网址' : '复制网址'}
                    </Text>
                  </PressableScale>
                </View>
              ) : null}
              <PressableScale
                onPress={() => setZoom({ src: step.image, title: `步骤 ${step.no} · ${step.title}` })}
                style={styles.imageWrap}
              >
                <View style={styles.imageBox}>
                  <Image source={step.image} style={styles.image} resizeMode="cover" />
                </View>
                <View style={styles.zoomHint}>
                  <Text style={styles.zoomHintText}>示意图 · 点击放大</Text>
                </View>
              </PressableScale>
            </View>
          ))}

          <View style={styles.faqCard}>
            <View style={styles.faqHead}>
              <HelpCircle size={17} color="#059669" />
              <Text style={styles.cardTitle}>常见问题</Text>
            </View>
            {FAQS.map((item, index) => (
              <View
                key={item.q}
                style={[styles.faqItem, index === FAQS.length - 1 && { marginBottom: 0 }]}
              >
                <Text style={styles.faqQ}>问：{item.q}</Text>
                <Text style={styles.faqA}>答：{item.a}</Text>
              </View>
            ))}
          </View>

          <View style={styles.warnCard}>
            <AlertTriangle size={15} color={colors.amber} />
            <Text style={styles.warnText}>
              令牌相当于你的充电账户登录凭证。不要发给陌生人，不要粘贴到公开页面或群聊，也不要用在线“代抓”服务。
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 10 }]}>
        <PressableScale onPress={() => void copyPrompt()} style={styles.bottomCopy}>
          {copied ? <Check size={15} color="#059669" /> : <Copy size={15} color="#059669" />}
          <Text style={styles.bottomCopyText}>{copied ? '已复制指令' : '复制给 AI 的指令'}</Text>
        </PressableScale>
        <PressableScale onPress={goPasteToken} style={styles.bottomGo}>
          <KeyRound size={15} color="#fff" />
          <Text style={styles.bottomGoText}>我已拿到令牌，去粘贴</Text>
        </PressableScale>
      </View>

      <Modal
        visible={zoom !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setZoom(null)}
      >
        <PressableScale style={styles.zoomBackdrop} onPress={() => setZoom(null)}>
          {zoom ? (
            <View style={styles.zoomBox}>
              <Image source={zoom.src} style={styles.zoomImage} resizeMode="contain" />
            </View>
          ) : null}
          <Text style={styles.zoomTitle}>{zoom?.title}</Text>
          <Text style={styles.zoomClose}>点击任意处关闭</Text>
        </PressableScale>
      </Modal>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    hero: {
      paddingHorizontal: 18,
      paddingBottom: 24,
      borderBottomLeftRadius: 28,
      borderBottomRightRadius: 28,
    },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    backBtn: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    heroTopTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
    heroBadge: {
      marginTop: 18,
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      height: 28,
      borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    heroBadgeText: { color: '#fff', fontSize: 10.5, fontWeight: '700' },
    heroTitle: {
      marginTop: 10,
      color: '#fff',
      fontSize: 21,
      fontFamily: 'serif',
      fontWeight: '800',
      lineHeight: 30,
      letterSpacing: 0.2,
    },
    heroSub: {
      marginTop: 8,
      color: 'rgba(255,255,255,0.86)',
      fontSize: 10.5,
      fontFamily: 'sans-serif-medium',
      lineHeight: 17,
    },
    heroPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
    heroPill: {
      paddingHorizontal: 9,
      height: 24,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.18)',
    },
    heroPillText: { color: '#fff', fontSize: 9, fontWeight: '700' },
    body: { marginTop: -14, paddingHorizontal: 14 },
    cardTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    prepareCard: {
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    prepareRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 12,
    },
    prepareIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenSoft,
    },
    prepareLabel: { color: colors.text, fontSize: 11.5, fontWeight: '800' },
    prepareText: { marginTop: 2, color: colors.muted, fontSize: 9.5, lineHeight: 15 },
    safetyNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      marginTop: 14,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.greenSoft,
    },
    safetyNoteText: { flex: 1, color: '#047857', fontSize: 9.5, lineHeight: 15 },
    modeNote: {
      marginTop: 12,
      padding: 13,
      borderRadius: 18,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      backgroundColor: colors.redSoft,
      borderWidth: 1.5,
      borderColor: colors.red + '55',
    },
    modeNoteTitle: { color: colors.red, fontSize: 12, fontWeight: '800', lineHeight: 18 },
    modeNoteText: { marginTop: 4, color: colors.red, fontSize: 10, lineHeight: 16.5, opacity: 0.92 },
    quickCard: {
      marginTop: 12,
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.green + '55',
    },
    quickTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    quickText: { marginTop: 5, color: colors.muted, fontSize: 10, lineHeight: 16 },
    quickBtn: {
      marginTop: 12,
      height: 46,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: '#059669',
    },
    quickBtnDone: { backgroundColor: '#047857' },
    quickBtnText: { color: '#fff', fontSize: 12.5, fontWeight: '800' },
    stepsHead: {
      marginTop: 20,
      marginBottom: 10,
      paddingHorizontal: 4,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    stepsHeadTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    stepsHeadSub: { color: colors.subtle, fontSize: 9 },
    stepCard: {
      marginBottom: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    stepHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    stepNo: {
      width: 26,
      height: 26,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#059669',
    },
    stepNoText: { color: '#fff', fontSize: 12.5, fontWeight: '800' },
    stepTitle: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '800', lineHeight: 19 },
    stepLead: {
      marginTop: 9,
      color: colors.text,
      fontSize: 11,
      fontFamily: 'sans-serif',
      fontWeight: '700',
      lineHeight: 17,
    },
    detailList: { marginTop: 6, gap: 6 },
    detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
    detailDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      marginTop: 6,
      backgroundColor: colors.green,
    },
    detailText: { flex: 1, color: colors.muted, fontSize: 10.5, lineHeight: 17 },
    stepTip: {
      marginTop: 10,
      padding: 10,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      backgroundColor: colors.amber + '20',
    },
    stepTipText: { flex: 1, color: colors.amber, fontSize: 9.5, lineHeight: 15.5, fontWeight: '600' },
    urlCard: {
      marginTop: 10,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.green + '33',
    },
    urlLabel: { color: colors.text, fontSize: 10, fontWeight: '800' },
    urlText: {
      marginTop: 5,
      color: colors.green,
      fontSize: 10.5,
      fontFamily: 'sans-serif',
      fontWeight: '700',
      lineHeight: 16,
    },
    urlCopyBtn: {
      marginTop: 9,
      alignSelf: 'flex-start',
      height: 34,
      paddingHorizontal: 13,
      borderRadius: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: '#059669',
    },
    urlCopyText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
    imageWrap: {
      marginTop: 12,
      borderRadius: 15,
      overflow: 'hidden',
      backgroundColor: colors.surfaceAlt,
    },
    imageBox: { width: '100%', aspectRatio: 800 / 520, overflow: 'hidden' },
    image: { width: '100%', height: '100%' },
    zoomHint: {
      position: 'absolute',
      right: 8,
      top: 8,
      paddingHorizontal: 8,
      height: 22,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(15,23,42,0.62)',
    },
    zoomHintText: { color: '#fff', fontSize: 8.5, fontWeight: '700' },
    faqCard: {
      marginTop: 6,
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
    },
    faqHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
    faqItem: { marginBottom: 12 },
    faqQ: { color: colors.text, fontSize: 11, fontWeight: '800', lineHeight: 17 },
    faqA: { marginTop: 4, color: colors.muted, fontSize: 10, lineHeight: 16.5 },
    warnCard: {
      marginTop: 12,
      padding: 12,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.amber + '22',
    },
    warnText: { flex: 1, color: colors.amber, fontSize: 10, lineHeight: 16, fontWeight: '600' },
    bottomBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 14,
      paddingTop: 10,
      flexDirection: 'row',
      gap: 8,
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    bottomCopy: {
      flex: 1,
      height: 46,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: colors.greenSoft,
    },
    bottomCopyText: { color: '#059669', fontSize: 11.5, fontWeight: '800' },
    bottomGo: {
      flex: 1.15,
      height: 46,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: '#059669',
    },
    bottomGoText: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
    zoomBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(2,6,23,0.94)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
    },
    zoomBox: { width: '100%', aspectRatio: 800 / 520 },
    zoomImage: { width: '100%', height: '100%' },
    zoomTitle: {
      marginTop: 16,
      color: '#fff',
      fontSize: 12.5,
      fontFamily: 'serif',
      fontWeight: '700',
      textAlign: 'center',
    },
    zoomClose: { marginTop: 6, color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

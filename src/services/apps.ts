import type { LucideIcon } from 'lucide-react-native'
import {
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  CloudSun,
  CreditCard,
  Droplets,
  FileSearch,
  FileText,
  FlaskConical,
  Globe,
  GraduationCap,
  Heart,
  HelpCircle,
  KeyRound,
  Landmark,
  LayoutGrid,
  Mail,
  Monitor,
  Newspaper,
  QrCode,
  ReceiptText,
  RotateCcw,
  School,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCog,
  Users,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react-native'
import type { HbeuAppItem } from './hbeu'

export type ServiceCategory = '常用' | '学习' | '生活' | '办事' | '信息' | '图书馆'
export type ServiceSource = 'hbeu' | 'ehall' | 'mobile' | 'desktop'

export interface ServiceApp {
  id: string
  name: string
  desc: string
  url: string
  icon: LucideIcon
  color: string
  bg: string
  category: ServiceCategory
  hot?: boolean
  /** 需要一卡通校园服务登录态，打开时附带令牌参数 */
  requiresLogin?: boolean
  /** 网页需要定位能力，打开前申请系统定位权限 */
  needsLocation?: boolean
  source: ServiceSource
  /** 应用内原生页面路由，设置后不走网页 */
  nativeRoute?: '/deepseek'
  hbeuApp?: HbeuAppItem
}

interface AppMeta {
  icon: LucideIcon
  color: string
  bg: string
  category: ServiceCategory
  desc: string
  hot?: boolean
}

const HBEU_APP_META: Record<string, AppMeta> = {
  'card-lost': {
    icon: CreditCard,
    color: '#dc2626',
    bg: '#fee2e2',
    category: '办事',
    desc: '挂失与解挂校园卡',
    hot: true,
  },
  'change-password': {
    icon: KeyRound,
    color: '#d97706',
    bg: '#fef3c7',
    category: '办事',
    desc: '修改一卡通查询密码',
  },
  tianqi: {
    icon: CloudSun,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '信息',
    desc: '校园天气查询',
  },
  sousuo: {
    icon: Search,
    color: '#6366f1',
    bg: '#eef2ff',
    category: '信息',
    desc: '搜索服务与应用',
  },
  richeng: {
    icon: CalendarDays,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '学习',
    desc: '课程与日程安排',
    hot: true,
  },
  'pay-code': {
    icon: QrCode,
    color: '#059669',
    bg: '#d1fae5',
    category: '生活',
    desc: '校园码付款',
    hot: true,
  },
  'card-bag': {
    icon: CreditCard,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '生活',
    desc: '一卡通余额 · 卡包',
    hot: true,
  },
  bill: {
    icon: ReceiptText,
    color: '#f59e0b',
    bg: '#fef3c7',
    category: '生活',
    desc: '一卡通消费账单',
    hot: true,
  },
  'help-center': {
    icon: HelpCircle,
    color: '#64748b',
    bg: '#f1f5f9',
    category: '办事',
    desc: '常见问题与使用帮助',
  },
  billMercacc: {
    icon: ReceiptText,
    color: '#0f766e',
    bg: '#ccfbf1',
    category: '生活',
    desc: '商户消费账单',
  },
  statistics: {
    icon: ClipboardCheck,
    color: '#2563eb',
    bg: '#eff6ff',
    category: '信息',
    desc: '消费统计查询',
  },
  'card-recharge': {
    icon: Wallet,
    color: '#f97316',
    bg: '#ffedd5',
    category: '生活',
    desc: '一卡通在线充值',
    hot: true,
  },
  'merchant-center': {
    icon: Briefcase,
    color: '#6d28d9',
    bg: '#ede9fe',
    category: '办事',
    desc: '商户中心',
  },
  water: {
    icon: Droplets,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '生活',
    desc: '同大南水费缴纳',
  },
  electricity: {
    icon: Zap,
    color: '#f59e0b',
    bg: '#fef3c7',
    category: '生活',
    desc: '宿舍电费查询与充值',
    hot: true,
  },
}

const DEFAULT_META: AppMeta = {
  icon: LayoutGrid,
  color: '#4f46e5',
  bg: '#eef2ff',
  category: '生活',
  desc: '一卡通校园服务',
}

export const HBEU_APPS_FALLBACK: HbeuAppItem[] = [
  { appName: '卡包', appCode: 'card-bag', website: '/campus-card/?name=campusCard', bh: 14, appOrder: 1, flagIsLoginRequired: 1 },
  { appName: '账单', appCode: 'bill', website: '/campus-card/?name=billList', bh: 16, appOrder: 2, flagIsLoginRequired: 1 },
  { appName: '付款', appCode: 'pay-code', website: '/plat?name=pay', bh: 12, appOrder: 3, flagIsLoginRequired: 1 },
  { appName: '卡片充值', appCode: 'card-recharge', website: '/campus-card/?name=cardRecharge', bh: 27, appOrder: 4, flagIsLoginRequired: 1 },
  { appName: '挂失·解挂', appCode: 'card-lost', website: '/campus-card/?name=cardOperation', bh: 3, appOrder: 5, flagIsLoginRequired: 1 },
  { appName: '修改查询密码', appCode: 'change-password', website: '/campus-card/?name=cardSetPwd', bh: 6, appOrder: 6, flagIsLoginRequired: 1 },
  { appName: '日程', appCode: 'richeng', website: '/schedule/schedule', bh: 10, appOrder: 7, flagIsLoginRequired: 1 },
  { appName: '天气', appCode: 'tianqi', website: '/weather/selectCity', bh: 8, appOrder: 10, flagIsLoginRequired: 1 },
  { appName: '帮助中心', appCode: 'help-center', website: '/plat?name=help', bh: 19, appOrder: 11, flagIsLoginRequired: 1 },
  { appName: '搜索', appCode: 'sousuo', website: '/plat?name=search', bh: 9, appOrder: 12, flagIsLoginRequired: 1 },
]

export function toHbeuServiceApps(items: HbeuAppItem[]): ServiceApp[] {
  const sorted = [...items].sort((a, b) => Number(a.appOrder ?? 999) - Number(b.appOrder ?? 999))
  const result: ServiceApp[] = []
  const seen = new Set<string>()
  for (const item of sorted) {
    const rawUrl = (item.website || '').trim()
    if (!rawUrl) continue
    const code = item.appCode || item.appName
    if (!code || seen.has(code)) continue
    if (/^(electricity|water)/i.test(code) || /电费缴纳|水费/.test(item.appName || '')) continue
    const metaKey = code.startsWith('electricity') ? 'electricity' : code
    const meta = HBEU_APP_META[metaKey] ?? DEFAULT_META
    seen.add(code)
    result.push({
      id: `hbeu:${code}`,
      name: item.appName || meta.desc,
      desc: item.appDesc?.trim() || meta.desc,
      url: rawUrl,
      icon: meta.icon,
      color: meta.color,
      bg: meta.bg,
      category: meta.category,
      hot: meta.hot,
      requiresLogin: Number(item.flagIsLoginRequired ?? 1) !== 0,
      source: 'hbeu',
      hbeuApp: item,
    })
  }
  return result
}

export function buildHbeuAppUrl(app: ServiceApp, token?: string | null): string {
  const raw = app.url.trim()
  if (!raw) return ''
  if (!app.hbeuApp) return raw
  const chargeMatch = /\/charge\/feeitem\/toAppitem\?.*feeitemid=(\d+)/i.exec(raw)
  if (chargeMatch) {
    return `https://hghxyx.hbeu.edu.cn/charge-app/?name=pays&id=${chargeMatch[1]}${
      token ? `&token=${encodeURIComponent(token)}` : ''
    }`
  }
  let url = raw.startsWith('http')
    ? raw
    : `https://hghxyx.hbeu.edu.cn${raw.startsWith('/') ? '' : '/'}${raw}`
  if (token) {
    const hashIndex = url.indexOf('#')
    const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url
    const hash = hashIndex >= 0 ? url.slice(hashIndex) : ''
    const params = [
      `synjones-auth=${encodeURIComponent(token)}`,
      'loginFrom=h5',
      'synAccessSource=h5',
    ]
    if (app.hbeuApp.bh) params.push(`appId=${app.hbeuApp.bh}`)
    url = `${base}${base.includes('?') ? '&' : '?'}${params.join('&')}${hash}`
  }
  return url
}

const EXTRA_APPS: ServiceApp[] = [
  {
    id: 'home',
    name: '学校主页',
    desc: '湖北工程学院官网',
    url: 'https://www.hbeu.edu.cn/',
    icon: Building2,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '信息',
    source: 'mobile',
  },
  {
    id: 'zhihuishu',
    name: '智慧树',
    desc: '在线课程学习',
    url: 'https://hbeu.zhihuishu.com/',
    icon: Monitor,
    color: '#16a34a',
    bg: '#dcfce7',
    category: '学习',
    hot: true,
    source: 'mobile',
  },
  {
    id: 'authserver',
    name: '统一身份认证',
    desc: '账号与安全设置',
    url: 'https://authserver.hbeu.edu.cn/authserver/login',
    icon: ShieldCheck,
    color: '#4338ca',
    bg: '#e0e7ff',
    category: '办事',
    source: 'mobile',
  },
  {
    id: 'retrieve',
    name: '找回密码',
    desc: '统一认证密码找回',
    url: 'https://authserver.hbeu.edu.cn/retrieve-password/passwordMobile/index.html',
    icon: RotateCcw,
    color: '#475569',
    bg: '#e2e8f0',
    category: '办事',
    source: 'mobile',
  },
]

const DESKTOP_APPS: ServiceApp[] = [
  {
    id: 'mail',
    name: '校园邮箱',
    desc: '网易企业邮箱（电脑版）',
    url: 'http://mail.hbeu.edu.cn/',
    icon: Mail,
    color: '#dc2626',
    bg: '#fee2e2',
    category: '生活',
    hot: true,
    source: 'desktop',
  },
  {
    id: 'jiuye',
    name: '就业创业网',
    desc: '招聘信息 · 就业指导',
    url: 'http://hbeu.91wllm.cn/',
    icon: Briefcase,
    color: '#0f766e',
    bg: '#d1fae5',
    category: '生活',
    source: 'desktop',
  },
  {
    id: 'xgb',
    name: '学工在线',
    desc: '学生工作 · 心理健康',
    url: 'http://xgb.hbeu.edu.cn/',
    icon: Heart,
    color: '#e11d48',
    bg: '#ffe4e6',
    category: '生活',
    source: 'desktop',
  },
  {
    id: 'bylw',
    name: '毕业论文',
    desc: '毕业论文管理系统',
    url: 'https://bylw.hbeu.edu.cn/',
    icon: FileText,
    color: '#6366f1',
    bg: '#e0e7ff',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'xksc',
    name: '学科竞赛',
    desc: '竞赛报名与管理',
    url: 'https://bylw.hbeu.edu.cn:8443/',
    icon: Trophy,
    color: '#ca8a04',
    bg: '#fef9c3',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'obe',
    name: 'OBE 管理平台',
    desc: '成果导向教学管理',
    url: 'https://obeiplat.hbeu.edu.cn/login',
    icon: ClipboardCheck,
    color: '#0891b2',
    bg: '#cffafe',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'zhjs',
    name: '个人网络空间',
    desc: '巡课与教学空间',
    url: 'https://zhjs.hbeu.edu.cn/space/#/',
    icon: Globe,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'gmsstu',
    name: '研究生系统',
    desc: '研究生学生端',
    url: 'https://gmsstu.hbeu.edu.cn/stu/',
    icon: Users,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'gmsadm',
    name: '研究生导师端',
    desc: '导师与培养管理',
    url: 'https://gmsadm.hbeu.edu.cn/adm/',
    icon: UserCog,
    color: '#6d28d9',
    bg: '#ede9fe',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'yzbm',
    name: '研究生考生入口',
    desc: '硕士招生报名',
    url: 'https://yzbm.hbeu.edu.cn/yzbm/logon',
    icon: ScrollText,
    color: '#0369a1',
    bg: '#e0f2fe',
    category: '学习',
    source: 'desktop',
  },
  {
    id: 'personcenter',
    name: '个人中心',
    desc: '个人信息与账号管理',
    url: 'https://authserver.hbeu.edu.cn/personalInfo/personCenter/index.html',
    icon: UserCog,
    color: '#1d4ed8',
    bg: '#dbeafe',
    category: '办事',
    source: 'desktop',
  },
  {
    id: 'cjxy',
    name: '继续教育',
    desc: '继续教育学院',
    url: 'https://cjxy.hbeu.edu.cn/',
    icon: BookOpen,
    color: '#0f766e',
    bg: '#ccfbf1',
    category: '办事',
    source: 'desktop',
  },
  {
    id: 'news',
    name: '新闻网',
    desc: '校园新闻与通知',
    url: 'http://hgnews.hbeu.edu.cn/',
    icon: Newspaper,
    color: '#b91c1c',
    bg: '#fee2e2',
    category: '信息',
    source: 'desktop',
  },
  {
    id: 'jwc',
    name: '教务处',
    desc: '教学通知与文件',
    url: 'http://jwc.hbeu.edu.cn/',
    icon: CalendarDays,
    color: '#2563eb',
    bg: '#eff6ff',
    category: '信息',
    source: 'desktop',
  },
  {
    id: 'xxzx',
    name: '信息技术中心',
    desc: '网络服务与 VPN 指南',
    url: 'https://xxzx.hbeu.edu.cn/',
    icon: Wrench,
    color: '#64748b',
    bg: '#f1f5f9',
    category: '信息',
    source: 'desktop',
  },
  {
    id: 'kfy',
    name: '科技处',
    desc: '科研管理与通知',
    url: 'https://kfy.hbeu.edu.cn/',
    icon: FlaskConical,
    color: '#7c3aed',
    bg: '#ede9fe',
    category: '信息',
    source: 'desktop',
  },
  {
    id: 'xxgk',
    name: '信息公开',
    desc: '校务公开信息',
    url: 'https://xxgk.hbeu.edu.cn/',
    icon: FileSearch,
    color: '#0369a1',
    bg: '#e0f2fe',
    category: '信息',
    source: 'desktop',
  },
  {
    id: 'xb',
    name: '学报编辑部',
    desc: '湖北工程学院学报',
    url: 'https://xb.hbeu.edu.cn/',
    icon: BookOpen,
    color: '#92400e',
    bg: '#fef3c7',
    category: '信息',
    source: 'desktop',
  },
  {
    id: 'zs',
    name: '招生信息网',
    desc: '本科招生信息',
    url: 'https://zs.hbeu.edu.cn/',
    icon: School,
    color: '#be123c',
    bg: '#ffe4e6',
    category: '信息',
    source: 'desktop',
  },
]

export const EXTRA_SERVICE_APPS = EXTRA_APPS
export const DESKTOP_SERVICE_APPS = DESKTOP_APPS

export const EHALL_SERVICE_APPS: ServiceApp[] = [
  {
    id: 'ehall-home',
    name: '办事大厅',
    desc: '统一认证 · 全部办事应用',
    url: 'https://ehall.hbeu.edu.cn/',
    icon: Landmark,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '办事',
    hot: true,
    source: 'ehall',
  },
  {
    id: 'ehall-jwgl',
    name: '教务系统',
    desc: '成绩 · 选课 · 课表',
    url: 'http://219.138.200.19/sso/jziotlogin',
    icon: GraduationCap,
    color: '#2563eb',
    bg: '#eff6ff',
    category: '学习',
    hot: true,
    requiresLogin: true,
    source: 'ehall',
  },
  {
    id: 'ehall-exam',
    name: '考试查询',
    desc: '考试时间 · 考场安排',
    url: 'http://219.138.200.19/jwglxt/pkmdgl/ksmdglMobile_cxKsmdglIndex.html?gnmkdm=Y357005',
    icon: CalendarDays,
    color: '#ea580c',
    bg: '#ffedd5',
    category: '学习',
    requiresLogin: true,
    source: 'ehall',
  },
  {
    id: 'ehall-score',
    name: '学生成绩查询',
    desc: '课程成绩 · 学分绩点',
    url: 'http://219.138.200.19/jwglxt/cjcx/cjcxMobile_cxDgXscj.html?gnmkdm=Y305005',
    icon: ClipboardCheck,
    color: '#059669',
    bg: '#d1fae5',
    category: '学习',
    requiresLogin: true,
    source: 'ehall',
  },
  {
    id: 'ehall-card',
    name: '一卡通',
    desc: '余额 · 账单 · 充值',
    url: 'https://hghxyx.hbeu.edu.cn/berserker-auth/cas/login/wisedu?targetUrl=https%3A%2F%2Fhghxyx.hbeu.edu.cn%2Fplat%3Fname%3DloginTransit',
    icon: CreditCard,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '生活',
    hot: true,
    requiresLogin: true,
    source: 'ehall',
  },
  {
    id: 'ehall-secondclass',
    name: '第二课堂',
    desc: '第二课堂活动与学分',
    url: 'https://xgxt.hbeu.edu.cn/xsfw/sys/swmdektapp/*default/index.do?wxType=1',
    icon: Trophy,
    color: '#ca8a04',
    bg: '#fef9c3',
    category: '学习',
    hot: true,
    requiresLogin: true,
    source: 'ehall',
  },
  {
    id: 'ehall-holiday',
    name: '节假日离返校',
    desc: '学工系统 · 离校返校登记',
    url: 'https://xgxt.hbeu.edu.cn/xsfw/sys/swmjjrlfxapp/*default/index.do?wxType=1',
    icon: CalendarDays,
    color: '#ea580c',
    bg: '#ffedd5',
    category: '办事',
    requiresLogin: true,
    source: 'ehall',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    desc: '校园 AI 智能体 · 原生对话',
    url: '',
    icon: Sparkles,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '学习',
    hot: true,
    requiresLogin: true,
    nativeRoute: '/deepseek',
    source: 'ehall',
  },
  {
    id: 'ehall-leave',
    name: '学生请假',
    desc: '学工系统 · 请假申请',
    url: 'https://xgxt.hbeu.edu.cn/xsfw/sys/swmxsqjapp/*default/index.do?wxType=1',
    icon: ClipboardCheck,
    color: '#059669',
    bg: '#d1fae5',
    category: '办事',
    hot: true,
    requiresLogin: true,
    needsLocation: true,
    source: 'ehall',
  },
]

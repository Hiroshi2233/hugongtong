import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  BookOpen,
  Bookmark,
  CalendarDays,
  CreditCard,
  GraduationCap,
  HelpCircle,
  Library,
  Package,
  Search,
  Sparkles,
  Trophy,
  UserCog,
} from 'lucide-react-native'
import type { ServiceApp } from './apps'

export const LIBRARY_LOGIN_KEY = 'hgt.library.login.v1'

export const LIBRARY_LOGIN_URL =
  'https://authserver.hbeu.edu.cn/authserver/login?service=http%3A%2F%2Flsp-s.chaoxing.com%2Flogin_auth%2Fcas%2Fhbgcxy%2Findex'

export const LIBRARY_LIBSP_BRIDGE_URL =
  'https://v1.chaoxing.com/mobileSet/redirectUrlMobile?mAppId=11616102&fid=25361'

export const LIBRARY_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

const CHAOXING_MOBILE_REDIRECT =
  'https://v1.chaoxing.com/mobileSet/redirectUrlMobile?fid=25361&mAppId='

export const LIBRARY_APPS: ServiceApp[] = [
  {
    id: 'library-bind',
    name: '账号绑定',
    desc: '超星账号与单位绑定',
    url: 'https://i.chaoxing.com/base',
    icon: UserCog,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-credential',
    name: '我的电子证',
    desc: '电子借阅证二维码',
    url: `${CHAOXING_MOBILE_REDIRECT}11616102`,
    icon: CreditCard,
    color: '#0d9488',
    bg: '#ccfbf1',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-loan',
    name: '我的借阅',
    desc: '当前借阅与续借',
    url: 'https://mfindhbeu.libsp.com/#/personalCenter',
    icon: Bookmark,
    color: '#2563eb',
    bg: '#dbeafe',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-guide',
    name: '读者指南',
    desc: '开馆时间与借阅规则',
    url: 'http://lib.hbeu.edu.cn/engine2/general/more?appId=5782278&currentBranch=0&pageId=63966&typeId=13534567&websiteId=49263&wfwfid=25361',
    icon: HelpCircle,
    color: '#64748b',
    bg: '#f1f5f9',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-seat',
    name: '座位预约',
    desc: '座位预约规则与入口',
    url: 'http://lib.hbeu.edu.cn/engine2/d/29204149/489830/0/350814?p=63966&t=2704035',
    icon: CalendarDays,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-locker',
    name: '存包柜预约',
    desc: '申领办法与预约入口',
    url: 'https://hbeulib.lib.letoochina.cn/My/article.html?id=4',
    icon: Package,
    color: '#0f766e',
    bg: '#d1fae5',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-search',
    name: '图书检索',
    desc: '馆藏书目检索',
    url: 'https://mfindhbeu.libsp.com/',
    icon: Search,
    color: '#0284c7',
    bg: '#e0f2fe',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-newbooks',
    name: '新书推荐',
    desc: '新书通报与推荐',
    url: 'https://mfindhbeu.libsp.com/#/newBookInform',
    icon: BookOpen,
    color: '#ea580c',
    bg: '#ffedd5',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-suggest',
    name: '我的推荐',
    desc: '资源荐购与推荐记录',
    url: 'https://mfindhbeu.libsp.com/#/purderRec',
    icon: Sparkles,
    color: '#ca8a04',
    bg: '#fef9c3',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-chineseall',
    name: '书香中国',
    desc: '中文电子图书阅读',
    url: 'https://hbgcxy.chineseall.cn/',
    icon: Library,
    color: '#b91c1c',
    bg: '#fee2e2',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-cqvip-kaoyan',
    name: '维普考研',
    desc: '考研学习资源',
    url: 'https://xuexi.cqvip.com/',
    icon: GraduationCap,
    color: '#059669',
    bg: '#d1fae5',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
  {
    id: 'library-cqvip-exam',
    name: '维普考试',
    desc: '考试题库与练习',
    url: `${CHAOXING_MOBILE_REDIRECT}18202429`,
    icon: Trophy,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '图书馆',
    requiresLogin: true,
    source: 'mobile',
  },
]

export async function readLibraryLogin(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(LIBRARY_LOGIN_KEY)) === '1'
  } catch {
    return false
  }
}

export async function saveLibraryLogin(logged: boolean): Promise<void> {
  try {
    if (logged) await AsyncStorage.setItem(LIBRARY_LOGIN_KEY, '1')
    else await AsyncStorage.removeItem(LIBRARY_LOGIN_KEY)
  } catch {
    /* 登录态写入失败不影响当前会话 */
  }
}

/** 应用名称与标语 */
export const APP_NAME = '湖工通'
export const APP_TAGLINE = '课表 · 水电 · 生活 · 服务大厅'

/**
 * 自建更新通道（Qoder Sites 静态站点，版本清单为 /version.json）。
 * 留空时“检查更新”会提示已是最新版本，不影响使用。
 */
export const UPDATE_BASE_URL =
  (process.env.EXPO_PUBLIC_UPDATE_URL ?? '').trim() ||
  'https://hugongtong-update-98k0ohsdfxs.qoder.zone'

/** 开源项目主页 */
export const PROJECT_URL = 'https://github.com/Hiroshi2233/hugongtong'

/** GitHub 加速镜像（按实测速度排序，第三方公益节点，失败会自动切换下一个） */
export const GITHUB_MIRROR_PREFIXES = [
  'https://xsadwsd.kdns.fr/',
  'https://tvv.tw/',
  'https://fastgit.cc/',
  'https://github.ednovas.xyz/',
  'https://gh-proxy.org/',
  'https://ghproxy.net/',
  'https://gh-proxy.com/',
]

/**
 * 和风天气（国内分钟级数据源），通过环境变量注入，避免把 Key 提交到仓库。
 *
 * 在项目根目录的 .env.local（已被 .gitignore 忽略）中配置：
 *   EXPO_PUBLIC_QWEATHER_API_KEY=你的和风天气 Key
 *   EXPO_PUBLIC_QWEATHER_API_HOST=你的 API Host（形如 xxxx.qweatherapi.com）
 *
 * 未配置时 App 自动回退到 Open-Meteo，无需任何密钥即可运行。
 */
const env = process.env as Record<string, string | undefined>

export const QWEATHER_API_KEY = (env.EXPO_PUBLIC_QWEATHER_API_KEY ?? '').trim()

export const QWEATHER_API_HOST = (env.EXPO_PUBLIC_QWEATHER_API_HOST ?? '').trim()

export const hasQWeatherKey =
  QWEATHER_API_KEY.length > 0 && QWEATHER_API_HOST.length > 0

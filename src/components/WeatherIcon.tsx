import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  Cloudy,
  Haze,
  Snowflake,
  Sun,
  Wind,
  type LucideIcon,
} from 'lucide-react-native'
import type { WeatherKind } from '../types'

const ICONS: Record<WeatherKind, LucideIcon> = {
  sunny: Sun,
  partly: CloudSun,
  cloudy: Cloudy,
  overcast: Cloud,
  lightRain: CloudDrizzle,
  moderateRain: CloudRain,
  heavyRain: CloudRainWind,
  rainstorm: CloudRainWind,
  thunderstorm: CloudLightning,
  lightSnow: CloudSnow,
  moderateSnow: Snowflake,
  heavySnow: Snowflake,
  sleet: CloudHail,
  fog: CloudFog,
  haze: Haze,
  dust: Wind,
}

const COLORS: Record<WeatherKind, string> = {
  sunny: '#f59e0b',
  partly: '#f59e0b',
  cloudy: '#94a3b8',
  overcast: '#7c8598',
  lightRain: '#38bdf8',
  moderateRain: '#3b82f6',
  heavyRain: '#2563eb',
  rainstorm: '#1d4ed8',
  thunderstorm: '#7c3aed',
  lightSnow: '#60a5fa',
  moderateSnow: '#3b82f6',
  heavySnow: '#1d4ed8',
  sleet: '#38bdf8',
  fog: '#94a3b8',
  haze: '#ca8a04',
  dust: '#b45309',
}

export function WeatherIcon({
  kind,
  size = 14,
  color,
  strokeWidth = 2.1,
}: {
  kind: WeatherKind
  size?: number
  color?: string
  strokeWidth?: number
}) {
  const Icon = ICONS[kind]
  return (
    <Icon size={size} strokeWidth={strokeWidth} color={color ?? COLORS[kind]} />
  )
}
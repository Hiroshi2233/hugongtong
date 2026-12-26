import { StyleSheet, Text, View } from 'react-native'
import { MapPin } from 'lucide-react-native'
import type { CurrentWeather } from '../types'
import { WEATHER_TEXT } from '../services/weather'
import type { PrecipSummary } from '../utils/precip'

export function formatRelativeTime(
  timestamp: number | null | undefined,
  now: number,
): string {
  if (!timestamp || !Number.isFinite(timestamp)) return '更新中'
  const diff = Math.max(0, now - timestamp)
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`
  return `${Math.floor(diff / 86400000)}天前`
}

function amountText(amount: number): string {
  if (amount <= 0) return '0'
  if (amount < 10) return amount.toFixed(1).replace(/\.0$/, '')
  return String(Math.round(amount))
}

export function WeatherInline({
  current,
  locationName,
  observedAt,
  now,
}: {
  current: CurrentWeather | null
  locationName: string
  observedAt: number | null
  now: number
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.locationRow}>
        <MapPin size={10} color="rgba(255,255,255,0.82)" />
        <Text style={styles.location} numberOfLines={1}>
          {locationName}
        </Text>
      </View>
      <View style={styles.tempRow}>
        <Text style={styles.temp}>{current ? current.temp : '--'}</Text>
        <Text style={styles.degree}>°</Text>
      </View>
      <Text style={styles.text}>
        {current ? WEATHER_TEXT[current.kind] : '更新中'}
      </Text>
      <Text style={styles.time}>
        数据 {formatRelativeTime(observedAt, now)}
      </Text>
    </View>
  )
}

export function PrecipChart({ summary }: { summary: PrecipSummary }) {
  const max = Math.max(...summary.bars.map((bar) => bar.amount), 0)
  return (
    <View style={styles.panel}>
      <Text style={styles.timing} numberOfLines={2}>
        {summary.label}
      </Text>
      <View style={styles.chartHead}>
        <Text style={styles.chartTitle}>{summary.windowLabel}</Text>
        <Text style={styles.chartTotal}>
          {summary.total > 0 ? `共 ${amountText(summary.total)}mm` : '无降水'}
        </Text>
      </View>
      <View style={styles.bars}>
        {summary.bars.map((bar, index) => {
          const ratio = max > 0 ? bar.amount / max : 0
          const height = bar.amount > 0 ? 4 + ratio * 30 : 3
          return (
            <View key={`${bar.label}-${index}`} style={styles.barSlot}>
              <View
                style={[
                  styles.bar,
                  {
                    height,
                    backgroundColor:
                      bar.amount <= 0
                        ? 'rgba(255,255,255,0.24)'
                        : bar.active
                          ? '#BAE6FD'
                          : '#7DD3FC',
                  },
                ]}
              />
            </View>
          )
        })}
      </View>
      <View style={styles.labels}>
        {summary.bars.map((bar, index) => (
          <Text key={`label-${index}`} style={styles.barLabel} numberOfLines={1}>
            {bar.label}
          </Text>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'flex-end',
    width: 182,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
    maxWidth: 182,
  },
  location: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 9.5,
    fontFamily: 'sans-serif',
    fontWeight: '600',
    textShadowColor: 'rgba(8,16,40,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  tempRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 1,
  },
  temp: {
    color: '#fff',
    fontSize: 38,
    fontFamily: 'sans-serif-medium',
    fontWeight: '800',
    letterSpacing: -1.2,
    lineHeight: 41,
    textShadowColor: 'rgba(8,16,40,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 7,
  },
  degree: {
    marginTop: 3,
    color: '#fff',
    fontSize: 17,
    fontFamily: 'sans-serif',
    fontWeight: '700',
  },
  text: {
    marginTop: 2,
    color: 'rgba(255,255,255,0.96)',
    fontSize: 11.5,
    fontFamily: 'sans-serif',
    fontWeight: '700',
    textShadowColor: 'rgba(8,16,40,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  time: {
    marginTop: 2,
    color: 'rgba(255,255,255,0.72)',
    fontSize: 8.5,
    fontFamily: 'sans-serif-medium',
    textShadowColor: 'rgba(8,16,40,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  panel: {
    width: 174,
    paddingHorizontal: 8,
    paddingTop: 7,
    paddingBottom: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(10,20,45,0.22)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  timing: {
    minHeight: 11,
    color: 'rgba(255,255,255,0.92)',
    fontSize: 8.5,
    fontFamily: 'sans-serif',
    lineHeight: 11,
    fontWeight: '600',
  },
  chartHead: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chartTitle: {
    color: 'rgba(255,255,255,0.64)',
    fontSize: 7.5,
    fontFamily: 'serif',
  },
  chartTotal: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 7.5,
    fontFamily: 'sans-serif',
    fontWeight: '700',
  },
  bars: {
    marginTop: 3,
    height: 36,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  barSlot: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '72%',
    maxWidth: 11,
    borderRadius: 2.5,
  },
  labels: {
    marginTop: 2,
    flexDirection: 'row',
    gap: 3,
  },
  barLabel: {
    flex: 1,
    color: 'rgba(255,255,255,0.52)',
    fontSize: 6,
    fontFamily: 'sans-serif-medium',
    textAlign: 'center',
  },
})
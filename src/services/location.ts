import type { WeatherLocation } from '../types'

/** 天气固定定位到湖北工程学院主校区（孝感市孝南区交通大道 272 号）。 */
export const SCHOOL_LOCATION: WeatherLocation = {
  id: 'hbeu',
  name: '湖北工程学院',
  city: '孝感市',
  province: '湖北省',
  lat: 30.935015,
  lon: 113.911207,
  source: 'default',
}

export const DEFAULT_LOCATION = SCHOOL_LOCATION

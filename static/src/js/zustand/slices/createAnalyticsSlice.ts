import { ImmerStateCreator } from '../types'

export type AnalyticsSlice = {
  /** The Analytics Slice of the store */
  analytics: {
    /** UTM source parameter from initial page load */
    utmSource?: string
    /** UTM medium parameter from initial page load */
    utmMedium?: string
  }
}

const createAnalyticsSlice: ImmerStateCreator<AnalyticsSlice> = () => ({
  analytics: {
    utmSource: undefined,
    utmMedium: undefined
  }
})

export default createAnalyticsSlice

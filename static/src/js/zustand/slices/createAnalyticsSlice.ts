import { ImmerStateCreator } from '../types'

export type AnalyticsSlice = {
  /** The Analytics Slice of the store */
  analytics: {
    /** UTM source parameter from initial page load */
    // eslint-disable-next-line camelcase
    utm_source?: string
    /** UTM medium parameter from initial page load */
    // eslint-disable-next-line camelcase
    utm_medium?: string
  }
}

const createAnalyticsSlice: ImmerStateCreator<AnalyticsSlice> = () => ({
  analytics: {
    utm_source: undefined,
    utm_medium: undefined
  }
})

export default createAnalyticsSlice

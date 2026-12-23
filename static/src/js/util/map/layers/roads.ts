import vectorTileLayer from './vectorTileLayer'

import { ProjectionCode } from '../../../types/sharedTypes'

import roadsStyleConfig from './roadsStyleConfig.json'

/**
 * Builds the roads layer
 * https://www.arcgis.com/home/item.html?id=a70340a048224752915ddbed9d2101a7
 * @param {Object} params
 * @param {String} params.projectionCode
 * @param {String} params.visible
 */
const roads = async ({
  projectionCode,
  visible
}: {
  /** The projection code for the layer */
  projectionCode: ProjectionCode
  /** The visibility flag for the layer */
  visible: boolean
}) => vectorTileLayer({
  attributions: 'Sources: Esri, TomTom, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors, and the GIS User Community',
  className: 'roads-layer',
  projectionCode,
  style: roadsStyleConfig,
  visible,
  zIndex: 5
})

export default roads

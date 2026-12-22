import { ImageTile, Map } from 'ol'
import LayerGroup from 'ol/layer/Group'
import TileLayer from 'ol/layer/Tile'
import VectorSource from 'ol/source/Vector'
import { WMTS } from 'ol/source'
import TileState from 'ol/TileState'

import drawGranuleBackgroundsAndImagery from '../drawGranuleBackgroundsAndImagery'
import { crsProjections } from '../crs'
import {
  backgroundGranuleStyle,
  granuleStyle,
  highlightedGranuleStyle
} from '../styles'

import projectionCodes from '../../../constants/projectionCodes'
import { GibsLayersByCollection, MapGranule } from '../../../types/sharedTypes'

// Draws a granule with GIBS imagery, and returns the source of the imagery layer that was added
const setup = ({
  granuleId,
  time
}: {
  /** The id of the granule to draw */
  granuleId: string
  /** The start time of the granule */
  time: string
}) => {
  const granuleImageryLayerGroup = new LayerGroup()

  drawGranuleBackgroundsAndImagery({
    gibsLayersByCollection: {
      'C1000-EDSC': [{
        format: 'png',
        geographic: true,
        geographic_resolution: '2km',
        isVisible: true,
        layerPeriod: 'Daily',
        opacity: 1,
        product: 'mock-product',
        title: 'Mock Product'
      }]
    } as unknown as GibsLayersByCollection,
    granuleImageryLayerGroup,
    granulesMetadata: [{
      backgroundGranuleStyle,
      collectionId: 'C1000-EDSC',
      formattedTemporal: [time, time],
      granuleId,
      granuleStyle: granuleStyle(0),
      highlightedStyle: highlightedGranuleStyle(0),
      spatial: {
        type: 'Feature',
        geometry: {
          type: 'MultiPolygon',
          coordinates: [[[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]]]
        },
        properties: {}
      },
      time
    }] as unknown as MapGranule[],
    map: new Map({}),
    projectionCode: projectionCodes.geographic,
    vectorSource: new VectorSource()
  })

  const [layer] = granuleImageryLayerGroup.getLayers().getArray()

  return (layer as TileLayer).getSource() as WMTS
}

const getTile = (source: WMTS, [z, x, y]: number[]) => source.getTile(
  z,
  x,
  y,
  1,
  crsProjections[projectionCodes.geographic]
) as ImageTile

describe('drawGranuleBackgroundsAndImagery', () => {
  describe('when loading an imagery tile', () => {
    test('does not mark the tile as loaded until the image has loaded', () => {
      const source = setup({
        granuleId: 'G1000-EDSC',
        time: '2020-01-01T00:00:00.000Z'
      })
      const tile = getTile(source, [0, 0, 0])

      const image = tile.getImage() as HTMLImageElement

      tile.load()

      expect(image.src).toContain('TIME=2020-01-01')
      expect(tile.getState()).toEqual(TileState.LOADING)
    })

    test('marks the tile as an error when the image fails to load', () => {
      // OpenLayers draws a blank image for the tile when there is an error, and jsdom has no canvas
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        fillRect: vi.fn()
      } as unknown as CanvasRenderingContext2D)

      const source = setup({
        granuleId: 'G1001-EDSC',
        time: '2020-01-02T00:00:00.000Z'
      })
      const tile = getTile(source, [0, 0, 0])

      const image = tile.getImage() as HTMLImageElement

      tile.load()

      image.dispatchEvent(new Event('error'))

      expect(tile.getState()).toEqual(TileState.ERROR)
    })

    test('uses the cached image when another granule needs the same tile', () => {
      const firstSource = setup({
        granuleId: 'G1002-EDSC',
        time: '2020-01-03T00:00:00.000Z'
      })
      const firstTile = getTile(firstSource, [0, 0, 0])

      const image = firstTile.getImage() as HTMLImageElement

      firstTile.load()
      image.dispatchEvent(new Event('load'))

      const secondSource = setup({
        granuleId: 'G1003-EDSC',
        time: '2020-01-03T12:00:00.000Z'
      })
      const secondTile = getTile(secondSource, [0, 0, 0])

      secondTile.load()

      expect(secondTile.getImage()).toBe(image)
      expect(secondTile.getState()).toEqual(TileState.LOADED)
    })
  })

  describe('when a tile is outside of the world', () => {
    test('does not request the tile', () => {
      const source = setup({
        granuleId: 'G1004-EDSC',
        time: '2020-01-04T00:00:00.000Z'
      })

      expect(getTile(source, [0, -1, 0]).getState()).toEqual(TileState.EMPTY)
      expect(getTile(source, [0, 0, -1]).getState()).toEqual(TileState.EMPTY)
      expect(getTile(source, [0, 0, 1]).getState()).toEqual(TileState.EMPTY)
    })
  })
})

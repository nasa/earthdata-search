import { getTileGrid } from '../getTileGrid'

import projectionCodes from '../../../constants/projectionCodes'

describe('getTileGrid', () => {
  describe('when the projection is geographic', () => {
    test('only includes the tiles that exist in GIBS', () => {
      const tileGrid = getTileGrid(projectionCodes.geographic, '2km')

      // At zoom level 0 GIBS has 2 columns and 1 row of tiles
      expect(tileGrid.getFullTileRange(0)).toEqual({
        minX: 0,
        maxX: 1,
        minY: 0,
        maxY: 0
      })

      // At zoom level 1 GIBS has 3 columns and 2 rows of tiles
      expect(tileGrid.getFullTileRange(1)).toEqual({
        minX: 0,
        maxX: 2,
        minY: 0,
        maxY: 1
      })
    })
  })

  describe.each([
    ['arctic', projectionCodes.arctic],
    ['antarctic', projectionCodes.antarctic]
  ])('when the projection is %s', (name, projectionCode) => {
    test('only includes the tiles that exist in GIBS', () => {
      const tileGrid = getTileGrid(projectionCode, '1km')

      // At zoom level 0 GIBS has 2 columns and 2 rows of tiles
      expect(tileGrid.getFullTileRange(0)).toEqual({
        minX: 0,
        maxX: 1,
        minY: 0,
        maxY: 1
      })
    })
  })
})

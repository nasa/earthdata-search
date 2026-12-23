const config = [
  ['CALIPSO', 'CALIPSO', 'orbit', 'path'],
  ['MISR', 'MISR', 'path', 'block'],
  ['MODIS Tile EASE', 'MODIS EASE Grid', 'h', 'v'],
  ['MODIS Tile SIN', 'MODIS Sinusoidal', 'h', 'v'],
  ['WELD ALASKA Tile', 'WELD ALASKA Tile', 'h', 'v'],
  ['WELD CONUS Tile', 'WELD CONUS Tile', 'h', 'v'],
  ['WRS-1', 'WRS-1 (Landsat 1-3)', 'path', 'row'],
  ['WRS-2', 'WRS-2 (Landsat 4+)', 'path', 'row'],
  ['Military Grid Reference System', 'Military Grid Reference System', 'h', 'v']
]

export const availableSystems = config.map((item) => {
  const [
    name,
    label,
    axis0label,
    axis1label
  ] = item

  return {
    name,
    label,
    axis0label,
    axis1label
  }
})

export const findGridByName = (name) => availableSystems.find((grid) => grid.name === name)

// The highest horizontal and vertical tile numbers in the MODIS Sinusoidal grid
const maxModisSinHorizontal = 35
const maxModisSinVertical = 17

/**
 * Converts MODIS Tile SIN grid coordinates into CMR additional attribute (`attribute[]`) values.
 *
 * Collections advertise the MODIS Tile SIN tiling system, but their granules are not indexed by it in CMR,
 * so searching with `two_d_coordinate_system` never matches. The granules do have a `TileID` additional
 * attribute, which is `51` followed by the three digit horizontal and vertical tile numbers.
 * For example h20v05 is `51020005`.
 * @param {String} gridCoords Encoded grid coordinates, e.g. `20-20:5-5,10-11:3-4`
 * @returns {Array} Attribute values, one for each horizontal tile number in each set of coordinates
 */
export const getModisSinTileAttributes = (gridCoords) => {
  if (!gridCoords) return []

  return gridCoords.split(',').flatMap((tile) => {
    const match = tile.match(/^(\d+)-(\d+):(\d+)-(\d+)$/)
    if (!match) return []

    const [minH, maxH, minV, maxV] = match.slice(1).map(Number)
    const lastH = Math.min(maxH, maxModisSinHorizontal)
    const lastV = Math.min(maxV, maxModisSinVertical)

    // Skip coordinates that are outside of the grid
    if (minV > lastV) return []

    const attributes = []
    for (let h = minH; h <= lastH; h += 1) {
      const [firstTileId, lastTileId] = [minV, lastV].map((v) => (
        `51${String(h).padStart(3, '0')}${String(v).padStart(3, '0')}`
      ))

      // CMR rejects ranges where the minimum and maximum are equal, so use a single value for one tile
      attributes.push(
        firstTileId === lastTileId
          ? `int,TileID,${firstTileId}`
          : `int,TileID,${firstTileId},${lastTileId}`
      )
    }

    return attributes
  })
}

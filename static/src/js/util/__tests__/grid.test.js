import { getModisSinTileAttributes } from '../grid'

describe('#getModisSinTileAttributes', () => {
  test('returns an empty array when there are no coordinates', () => {
    expect(getModisSinTileAttributes('')).toEqual([])
    expect(getModisSinTileAttributes(undefined)).toEqual([])
  })

  test('returns a single value for one tile, ignoring leading zeros', () => {
    expect(getModisSinTileAttributes('20-20:05-05')).toEqual(['int,TileID,51020005'])
  })

  test('returns a value for each tile when there are multiple tiles', () => {
    expect(getModisSinTileAttributes('2-2:3-3,5-5:7-7')).toEqual([
      'int,TileID,51002003',
      'int,TileID,51005007'
    ])
  })

  test('returns a vertical range for each horizontal tile number', () => {
    expect(getModisSinTileAttributes('20-21:5-6')).toEqual([
      'int,TileID,51020005,51020006',
      'int,TileID,51021005,51021006'
    ])
  })

  test('limits ranges to the size of the grid', () => {
    expect(getModisSinTileAttributes('34-99999999:16-99999999')).toEqual([
      'int,TileID,51034016,51034017',
      'int,TileID,51035016,51035017'
    ])
  })

  test('ignores coordinates that are not valid tiles', () => {
    expect(getModisSinTileAttributes('36-36:5-5')).toEqual([])
    expect(getModisSinTileAttributes('20-20:18-18')).toEqual([])
    expect(getModisSinTileAttributes('20-20:6-5')).toEqual([])
    expect(getModisSinTileAttributes('20-20')).toEqual([])
    expect(getModisSinTileAttributes('h20v05')).toEqual([])
  })
})

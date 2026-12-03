import { metricsCollectionSearch } from '../metricsCollectionSearch'

describe('metricsCollectionSearch', () => {
  test('pushes the correct event to the dataLayer', () => {
    const dataLayerPushSpy = vi.spyOn(window.dataLayer, 'push')

    metricsCollectionSearch({
      changedParams: 'boundingBox',
      initialQuery: false,
      query: {
        includeFacets: 'v2',
        includeGranuleCounts: true,
        includeHasGranules: true,
        includeTags: 'edsc.*,opensearch.granule.osdd',
        options: {},
        pageSize: 20,
        sortKey: [
          'has_granules_or_cwic',
          '-score',
          '-create-data-date'
        ],
        consortium: [],
        hasGranulesOrCwic: true,
        pageNum: 1,
        serviceType: [],
        tagKey: [
          'edsc.extra.serverless.gibs'
        ]
      },
      searchMode: 'traditional'
    })

    expect(dataLayerPushSpy).toHaveBeenCalledTimes(1)
    expect(dataLayerPushSpy).toHaveBeenCalledWith({
      changedParams: 'boundingBox',
      consortium: [],
      event: 'collectionSearch',
      hasGranulesOrCwic: true,
      includeFacets: 'v2',
      includeGranuleCounts: true,
      includeHasGranules: true,
      includeTags: 'edsc.*,opensearch.granule.osdd',
      initialQuery: false,
      options: {},
      pageNum: 1,
      pageSize: 20,
      pathname: '/',
      searchMode: 'traditional',
      serviceType: [],
      sortKey: [
        'has_granules_or_cwic',
        '-score',
        '-create-data-date'
      ],
      tagKey: [
        'edsc.extra.serverless.gibs'
      ]
    })
  })
})

import nock from 'nock'

import {
  openSearchGranuleErrorResponse,
  openSearchGranuleResponse,
  openSearchOsddErrorResponse,
  openSearchOsddResponse
} from './mocks'

import openSearchGranuleSearch from '../handler'

describe('handler', () => {
  const responseHeaders = {
    'Access-Control-Allow-Credentials': true,
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/xml'
  }

  const event = {
    body: JSON.stringify({
      params: {
        echoCollectionId: 'C1597928934-NOAA_NCEI'
      }
    })
  }

  describe('when the collection request returns CMR errors', () => {
    test('returns the CMR errors and status code', async () => {
      nock(/cmr/)
        .get(/search\/collections.json/)
        .reply(400, {
          errors: ['Invalid concept_id']
        })

      const response = await openSearchGranuleSearch(event)

      expect(response).toEqual({
        body: JSON.stringify({
          errors: ['Invalid concept_id']
        }),
        headers: responseHeaders,
        isBase64Encoded: false,
        statusCode: 400
      })
    })
  })

  describe('when the collection is not found', () => {
    test('returns a 404', async () => {
      nock(/cmr/)
        .get(/search\/collections.json/)
        .reply(200, {
          feed: {
            entry: []
          }
        })

      const response = await openSearchGranuleSearch(event)

      expect(response).toEqual({
        body: JSON.stringify({
          errors: ['Collection C1597928934-NOAA_NCEI not found']
        }),
        headers: responseHeaders,
        isBase64Encoded: false,
        statusCode: 404
      })
    })
  })

  describe('when the collection has no OpenSearch OSDD', () => {
    test('returns a 404', async () => {
      nock(/cmr/)
        .get(/search\/collections.json/)
        .reply(200, {
          feed: {
            entry: [{
              id: 'C1597928934-NOAA_NCEI',
              has_granules: true,
              links: []
            }]
          }
        })

      const response = await openSearchGranuleSearch(event)

      expect(response).toEqual({
        body: JSON.stringify({
          errors: ['No OpenSearch OSDD found for collection C1597928934-NOAA_NCEI']
        }),
        headers: responseHeaders,
        isBase64Encoded: false,
        statusCode: 404
      })
    })
  })

  describe('when the OSDD does not contain a granule template', () => {
    test('returns a 500', async () => {
      nock(/cmr/)
        .get(/search\/collections.json/)
        .reply(200, {
          feed: {
            entry: [{
              id: 'C1597928934-NOAA_NCEI',
              has_granules: true,
              links: [{
                rel: 'http://esipfed.org/ns/fedsearch/1.1/search#',
                href: 'https://cwic.wgiss.ceos.org/opensearch/datasets/C1597928934-NOAA_NCEI/osdd.xml?clientId=eed-edsc-dev'
              }]
            }]
          }
        })

      nock(/cwic/)
        .get(/opensearch\/datasets/)
        .reply(200, '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/"></OpenSearchDescription>', {
          'Content-Type': 'application/opensearchdescription+xml'
        })

      const response = await openSearchGranuleSearch(event)

      expect(response).toEqual({
        body: JSON.stringify({
          errors: ['OpenSearch OSDD for collection C1597928934-NOAA_NCEI does not contain a granule search template']
        }),
        headers: responseHeaders,
        isBase64Encoded: false,
        statusCode: 500
      })
    })
  })

  describe('when retrieving the osdd fails', () => {
    test('returns the error', async () => {
      nock(/cmr/)
        .get(/search\/collections.json/)
        .reply(500)

      const response = await openSearchGranuleSearch(event)

      expect(response).toEqual({
        body: JSON.stringify({
          errors: ['Unknown Error']
        }),
        headers: {
          'Access-Control-Allow-Credentials': true,
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Origin': '*',
          'Content-Type': 'application/xml'
        },
        isBase64Encoded: false,
        statusCode: 500
      })
    })
  })

  describe('when retrieving the collection url fails', () => {
    test('returns the error', async () => {
      nock(/cmr/)
        .get(/search\/collections.json/)
        .reply(200, {
          feed: {
            entry: [{
              id: 'C1597928934-NOAA_NCEI',
              has_granules: true,
              links: [{
                rel: 'http://esipfed.org/ns/fedsearch/1.1/search#',
                href: 'https://cwic.wgiss.ceos.org/opensearch/datasets/C1597928934-NOAA_NCEI/osdd.xml?clientId=eed-edsc-dev'
              }]
            }]
          }
        })

      nock(/cwic/)
        .get(/opensearch/)
        .reply(400, openSearchOsddErrorResponse, {
          'Content-Type': 'application/opensearchdescription+xml'
        })

      const response = await openSearchGranuleSearch(event)

      expect(response).toEqual({
        body: JSON.stringify({
          errors: ['REQUEST_EXCEPTION: INVALID_DATASET - Unrecognized dataset']
        }),
        headers: {
          'Access-Control-Allow-Credentials': true,
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Origin': '*',
          'Content-Type': 'application/xml'
        },
        isBase64Encoded: false,
        statusCode: 400
      })
    })
  })

  describe('when retrieving the collection url succeeds', () => {
    describe('when retrieving the granules succeeds', () => {
      test('returns the granules', async () => {
        nock(/cmr/)
          .get(/search\/collections.json/)
          .reply(200, {
            feed: {
              entry: [{
                id: 'C1597928934-NOAA_NCEI',
                has_granules: true,
                links: [{
                  rel: 'http://esipfed.org/ns/fedsearch/1.1/search#',
                  href: 'https://cwic.wgiss.ceos.org/opensearch/datasets/C1597928934-NOAA_NCEI/osdd.xml?clientId=eed-edsc-dev'
                }]
              }]
            }
          })

        nock(/cwic/)
          .get(/opensearch\/datasets/)
          .reply(200, openSearchOsddResponse, {
            'Content-Type': 'application/opensearchdescription+xml'
          })

        nock(/cwic/)
          .get(/opensearch\/granules/)
          .reply(200, openSearchGranuleResponse, {
            'Content-Type': 'application/opensearchdescription+xml'
          })

        const response = await openSearchGranuleSearch(event)

        const {
          statusCode,
          body
        } = response

        expect(statusCode).toEqual(200)
        expect(body).toEqual(openSearchGranuleResponse)
      })
    })

    describe('when retrieving the granules fails', () => {
      test('returns an error', async () => {
        nock(/cmr/)
          .get(/search\/collections.json/)
          .reply(200, {
            feed: {
              entry: [{
                id: 'C1597928934-NOAA_NCEI',
                has_granules: true,
                links: [{
                  rel: 'http://esipfed.org/ns/fedsearch/1.1/search#',
                  href: 'https://cwic.wgiss.ceos.org/opensearch/datasets/C1597928934-NOAA_NCEI/osdd.xml?clientId=eed-edsc-dev'
                }]
              }]
            }
          })

        nock(/cwic/)
          .get(/opensearch\/datasets/)
          .reply(200, openSearchOsddResponse, {
            'Content-Type': 'application/opensearchdescription+xml'
          })

        nock(/cwic/)
          .get(/opensearch\/granules/)
          .reply(400, openSearchGranuleErrorResponse, {
            'Content-Type': 'application/opensearchdescription+xml'
          })

        const response = await openSearchGranuleSearch(event)

        const {
          statusCode,
          body
        } = response

        expect(statusCode).toEqual(400)
        expect(body).toEqual(JSON.stringify({
          statusCode: 400,
          errors: ['An error occurred searching granules: datasetName is required']
        }))
      })
    })
  })
})

import axios from 'axios'
import camelcaseKeys from 'camelcase-keys'

import { getApplicationConfig } from '../../../sharedUtils/config'
import { getClientId } from '../../../sharedUtils/getClientId'
import { getOpenSearchGranulesUrl } from './getOpenSearchGranulesUrl'
import { parseError } from '../../../sharedUtils/parseError'
import { pick } from '../util/pick'
import { prepareExposeHeaders } from '../util/cmr/prepareExposeHeaders'
import { renderOpenSearchTemplate } from './renderOpenSearchTemplate'
import { requestTimeout } from '../util/requestTimeout'
import { wrapAxios } from '../util/wrapAxios'
import { getOpenSearchOsddLink } from '../../../sharedUtils/getOpenSearchOsddLink'
import { doSearchRequest } from '../util/cmr/doSearchRequest'
import { getAuthorizerContext } from '../util/getAuthorizerContext'
import { determineEarthdataEnvironment } from '../util/determineEarthdataEnvironment'

const wrappedAxios = wrapAxios(axios)

/**
 * Retrieve granules from OpenSearch
 * @param {Object} event Details about the HTTP request that it received
 */
const openSearchGranuleSearch = async (event) => {
  // The headers we'll send back regardless of our response
  const { defaultResponseHeaders } = getApplicationConfig()
  const responseHeaders = {
    ...defaultResponseHeaders,
    'Content-Type': 'application/xml'
  }

  const { body, headers } = event

  const { jwtToken } = getAuthorizerContext(event)
  const earthdataEnvironment = determineEarthdataEnvironment(headers)
  const { params, requestId } = JSON.parse(body)

  const { echoCollectionId } = params

  // Whitelist parameters supplied by the request
  const permittedOpenSearchParams = [
    'boundingBox',
    'echoCollectionId',
    'openSearchOsdd',
    'pageNum',
    'pageSize',
    'point',
    'temporal'
  ]

  console.log(`Parameters received: ${Object.keys(params)}`)

  const obj = pick(params, permittedOpenSearchParams)

  console.log(`Filtered parameters: ${Object.keys(obj)}`)

  const buildErrorResponse = (statusCode, errors) => ({
    isBase64Encoded: false,
    statusCode,
    headers: responseHeaders,
    body: JSON.stringify({
      errors
    })
  })

  let openSearchUrlResponse

  try {
    // Fetch the collection metadata to find the openSearchOsdd
    const collectionResult = await doSearchRequest({
      earthdataEnvironment,
      jwtToken,
      method: 'get',
      requestId,
      path: '/search/collections.json',
      params: {
        concept_id: echoCollectionId,
        include_has_granules: true,
        include_tags: 'opensearch.granule.osdd'
      }
    })

    const { body: collectionResultBody, statusCode: collectionStatusCode } = collectionResult

    // The doSearchRequest helper does not throw, it returns a parsed error response on failure
    if (collectionStatusCode !== 200) {
      const { errors = ['Unknown Error'] } = JSON.parse(collectionResultBody)

      console.log(`Collection metadata request for ${echoCollectionId} failed with status ${collectionStatusCode}`)

      return buildErrorResponse(collectionStatusCode, errors)
    }

    const { feed = {} } = JSON.parse(collectionResultBody)
    const { entry = [] } = feed
    const [collectionMetadata] = entry

    if (!collectionMetadata) {
      return buildErrorResponse(404, [`Collection ${echoCollectionId} not found`])
    }

    const openSearchOsddUrl = getOpenSearchOsddLink(camelcaseKeys(collectionMetadata))

    if (!openSearchOsddUrl) {
      return buildErrorResponse(404, [`No OpenSearch OSDD found for collection ${echoCollectionId}`])
    }

    openSearchUrlResponse = await getOpenSearchGranulesUrl(echoCollectionId, openSearchOsddUrl)

    console.log(`Completed OSDD request with status ${openSearchUrlResponse.statusCode}.`)
  } catch (error) {
    console.log('Error occurred while fetching OpenSearch granules URL:', error)

    return buildErrorResponse(500, [error.message])
  }

  if (openSearchUrlResponse.statusCode !== 200) {
    const { body: jsonBody } = openSearchUrlResponse

    const parsedResponse = JSON.parse(jsonBody)

    return buildErrorResponse(openSearchUrlResponse.statusCode, parsedResponse.errors)
  }

  const { template } = openSearchUrlResponse.body || {}

  if (!template) {
    return buildErrorResponse(500, [`OpenSearch OSDD for collection ${echoCollectionId} does not contain a granule search template`])
  }

  const renderedTemplate = renderOpenSearchTemplate(template, obj)

  console.log(`OpenSearch Granule Query: ${renderedTemplate}`)

  try {
    // The value for timeout here should match the value defined in the serverless config
    const granuleResponse = await wrappedAxios({
      method: 'get',
      url: renderedTemplate,
      timeout: requestTimeout({
        definedTimeout: 60
      }),
      headers: {
        'Client-Id': getClientId().lambda
      }
    })

    const { config, data } = granuleResponse
    const { elapsedTime } = config

    console.log(`OpenSearch Granule Request took ${elapsedTime} ms`)

    return {
      isBase64Encoded: false,
      statusCode: granuleResponse.status,
      headers: {
        ...responseHeaders,
        'access-control-expose-headers': prepareExposeHeaders(responseHeaders)
      },
      body: data
    }
  } catch (error) {
    const { code, config } = error
    const { timeout } = config

    // Handle timeouts specifically so that we can use a more human
    // readable error, the default uses millisecond
    if (code === 'ECONNABORTED') {
      return {
        isBase64Encoded: false,
        headers: defaultResponseHeaders,
        statusCode: 504,
        body: JSON.stringify({
          errors: [
            `Timeout of ${timeout / 1000}s exceeded`
          ]
        })
      }
    }

    return {
      isBase64Encoded: false,
      headers: defaultResponseHeaders,
      ...parseError(error)
    }
  }
}

export default openSearchGranuleSearch

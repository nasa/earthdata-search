import { test, expect } from 'playwright-test-coverage'

import collectionsGraphJson from './__mocks__/collections_graph.json'
import harmonyCapabilitiesDocument from './__mocks__/harmonyCapabilitiesDocument.json'
import granules from './__mocks__/granules.json'
import retrieval from './__mocks__/retrieval.json'
import retrievalCollection from './__mocks__/retrievalCollection.json'
import timeline from './__mocks__/timeline.json'

import { setupTests } from '../../support/setupTests'
import { login, MockGetUserRoute } from '../../support/login'
import { getAuthHeaders } from '../../support/getAuthHeaders'

test.describe('Download spec', () => {
  test('get to the download page', async ({ page, context }) => {
    await setupTests({
      page,
      context
    })

    await login(page, context)

    const authHeaders = getAuthHeaders()

    const downloadLinks = [
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/006/MYD04_3K.A2020006.1720.061.2020008170450.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/006/MYD04_3K.A2020006.1900.061.2020008170003.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/007/MYD04_3K.A2020007.1805.061.2020008182434.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/008/MYD04_3K.A2020008.1850.061.2020010183913.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/009/MYD04_3K.A2020009.1755.061.2020010200250.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/010/MYD04_3K.A2020010.1835.061.2020011153413.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/011/MYD04_3K.A2020011.1740.061.2020012150910.hdf',
      'https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/61/MYD04_3K/2020/012/MYD04_3K.A2020012.1825.061.2020013152621.hdf'
    ]

    await page.route(/graphql.*\/api/, async (route) => {
      await route.fulfill({
        json: collectionsGraphJson.body,
        headers: authHeaders
      })
    })

    await page.route('**/graphql', async (route) => {
      const request = JSON.parse(route.request().postData())
      const { query, variables } = request

      if (query.includes('query GetUser')) {
        await MockGetUserRoute(route)
      } else if (query.includes('mutation CreateRetrieval')) {
        await route.fulfill({
          json: {
            data: {
              createRetrieval: {
                environment: 'prod',
                obfuscatedId: '3154092254'
              }
            }
          },
          headers: {
            'content-type': 'application/json'
          }
        })
      } else if (query.includes('query GetRetrieval(')) {
        await route.fulfill({
          json: retrieval,
          headers: {
            'content-type': 'application/json'
          }
        })
      } else if (query.includes('query GetRetrievalCollection')) {
        await route.fulfill({
          json: retrievalCollection,
          headers: {
            'content-type': 'application/json'
          }
        })
      } else if (query.includes('query GetRetrievalGranuleLinks')) {
        if (variables.cursor === null) {
          await route.fulfill({
            json: {
              data: {
                retrieveGranuleLinks: {
                  cursor: 'mock-cursor',
                  done: null,
                  links: {
                    browse: [],
                    download: downloadLinks,
                    s3: []
                  }
                }
              }
            },
            headers: {
              'content-type': 'application/json'
            }
          })
        } else {
          await route.fulfill({
            json: {
              data: {
                retrieveGranuleLinks: {
                  cursor: null,
                  done: null,
                  links: {
                    browse: [],
                    download: [],
                    s3: []
                  }
                }
              }
            },
            headers: {
              'content-type': 'application/json'
            }
          })
        }
      } else {
        await route.fallback()
      }
    })

    await page.route(/timeline/, async (route) => {
      await route.fulfill({
        json: timeline.body,
        headers: authHeaders
      })
    })

    await page.route(/dqs/, async (route) => {
      await route.fulfill({
        json: []
      })
    })

    await page.route(/granules\.json/, async (route) => {
      await route.fulfill({
        json: granules.body,
        headers: {
          ...authHeaders,
          'access-control-expose-headers': 'cmr-hits',
          'cmr-hits': '42'
        }
      })
    })

    await page.route(/saved_access_configs/, async (route) => {
      await route.fulfill({
        json: {}
      })
    })

    await page.route('**/capabilities**', async (route) => {
      await route.fulfill({
        json: harmonyCapabilitiesDocument
      })
    })

    await page.goto('/project?p=!C1443528505-LAADS&sb=-77.15071%2C38.78817%2C-76.89801%2C38.99784&lat=37.64643450971326&long=-77.407470703125&zoom=7&qt=2020-01-06T04%3A15%3A27.310Z%2C2020-01-13T07%3A32%3A50.962Z&ff=Map%20Imagery&tl=1563377338!4!!')

    await page.getByText('Download all data').click()

    // Click the done panel
    await page.getByRole('button', { name: 'Done' }).click()

    await expect(page.getByTestId('panels-section')).toBeVisible()

    // Click the Download Data button
    await page.getByTestId('project-download-data').click()

    // Make sure all links that are in the download list are visible on the page
    await Promise.all(downloadLinks.map(async (link) => {
      await expect(page.getByText(link).first()).toBeVisible()
    }))
  })
})

import fs from 'fs'
import path from 'path'
import { expect } from 'playwright-test-coverage'

const getImageFileName = (url) => {
  let filename
  // For the arcgis images, don't return the real image, just mock a single image that will repeat
  // This gives the screenshots some context without needing to keep hundreds of images
  if (url.includes('arcgis.com')) {
    if (url.includes('World_Imagery')) {
      filename = 'world-imagery-mock'
    } else if (url.includes('World_Basemap')) {
      filename = 'world-basemap-mock'
    }
  }

  if (url.includes('CorrectedReflectance')) {
    return 'corrected-reflectance-mock'
  }

  if (url.includes('Reference_Features_15m')) {
    return 'reference-features-15-m-mock'
  }

  if (url.includes('DoS_International_Boundaries')) {
    return 'dos-international-boundaries-mock'
  }

  if (url.includes('Coastlines_15m')) {
    return 'coastlines-15-m-mock'
  }

  if (url.includes('earthdata.nasa.gov')) {
    filename = url.split('earthdata.nasa.gov/')[1].replace(/\//g, '_')
  }

  return filename
}

// This function can be used to download an image and save it locall to be mocked.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const saveImage = async (route, page) => {
  const response = await page.request.fetch(route.request())
  const buffer = await response.body()

  const url = route.request().url()
  const filename = getImageFileName(url)
  const imagePath = path.join('./tests/fixtures/images', filename)
  fs.writeFileSync(imagePath, buffer)
}

// Return the image from disk
const mockImage = async (route) => {
  // Load the image from the file system
  const url = route.request().url()
  const filename = getImageFileName(url)
  const imagePath = path.join('./tests/fixtures/images', filename)

  try {
    const image = fs.readFileSync(imagePath)

    return route.fulfill({
      contentType: 'image/png',
      body: image
    })
  } catch {
    return route.abort()
  }
}

// Handles saving and mocking images
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const handleImage = async (route, page) => {
  // Uncomment this call to save images downloaded during a test
  // await saveImage(route, page)

  // Return the image from disk
  await mockImage(route)
}

/**
 * Sets up Playwright tests to prevent loading the map and disable the tour by default.
 * @param {object} options - The options for setting up the test environment.
 * @param {BrowserContext} options.context - The Playwright context for the test.
 * @param {boolean} [options.dontShowTour=true] - A flag to prevent the tour from starting.
 * @param {Page} options.page - The Playwright page instance.
 */
export const setupTests = async ({
  context,
  dontShowTour = true,
  page,
  mockNlpStatus = true
}) => {
  // Set the 'dontShowTour' flag in localStorage
  await context.addInitScript((value) => {
    const previousValue = window.localStorage.getItem('dontShowTour')

    // If we already provided a value, we don't want to overwrite any changes that have been made
    if (previousValue) return

    window.localStorage.setItem('dontShowTour', value)
  }, dontShowTour.toString())

  // Prevent loading of images and map tiles to speed up tests
  await page.route('**/*.{png,jpg,jpeg,pbf}', (route) => {
    // If the request for the image is from localhost, allow it to continue
    if (route.request().url().includes('localhost')) {
      route.continue()
    } else {
      route.abort()
    }
  })

  // Prevent loading analytics scripts to speed up tests
  await page.route('**googletagmanager**', (route) => route.abort())
  await page.route('**google-analytics**', (route) => route.abort())
  await page.route('**digitalgov**', (route) => route.abort())
  await page.route('**tophat**', (route) => route.abort())

  await page.route('**/arcgis/**', async (route) => {
    await handleImage(route, page)
  })

  await page.route('**/wmts.cgi**', async (route) => {
    await handleImage(route, page)
  })

  await page.route('**/scale/**', (route) => route.abort())

  // Mock requests to the status app
  await page.route(/status\.earthdata\.nasa\.gov/, (route) => route.fulfill({
    status: 200,
    json: '{"success":true,"notifications":[]}'
  }))

  // Mock requests to the relevancy_logger lambda
  await page.route(/relevancy_logger/, (route) => route.fulfill({
    status: 200
  }))

  if (mockNlpStatus) {
    await page.route(/graphql/, async (route) => {
      const request = JSON.parse(route.request().postData())

      // Apollo Client calls have the query here
      let { query } = request

      if (!query) {
        // Axios GraphQL calls have the query here
        const { data } = request;
        ({ query } = data)
      }

      console.log('🚀 ~ setupTests.js:150 ~ setupTests ~ query:', query)

      if (query.includes('query NlpSearchStatus')) {
        await route.fulfill({
          json: {
            data: {
              nlpSearchStatus: {
                disabled: false
              }
            }
          },
          headers: {
            'content-type': 'application/json'
          }
        })
      } else {
        await route.fallback()
      }
    })
  }
}

/**
 * Waits for the map to finish rendering on the page.
 * @param {Page} page - The Playwright page instance.
 * @param {object} options - The options object.
 * @param {number} [options.timeout=30000] - The timeout for waiting for the map render to complete.
 */
export const waitForMapRenderComplete = async (page, { timeout = 30000 } = {}) => {
  await expect(page.locator('.map')).toHaveAttribute('data-render-complete', 'true', { timeout })

  // Additional short wait to ensure map has finished animating
  await page.waitForTimeout(250)
}

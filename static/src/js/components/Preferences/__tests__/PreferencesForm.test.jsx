import { screen } from '@testing-library/react'
import { ApolloError } from '@apollo/client'

import PreferencesForm from '../PreferencesForm'
import setupTest from '../../../../../../vitestConfigs/setupTest'
import UPDATE_PREFERENCES from '../../../operations/mutations/updatePreferences'
import addToast from '../../../util/addToast'
import * as config from '../../../../../../sharedUtils/config'

vi.mock('../../../util/addToast')

const defaultZustandState = {
  errors: {
    handleError: vi.fn()
  },
  user: {
    sitePreferences: {
      panelState: 'default',
      collectionListView: 'default',
      granuleListView: 'default',
      collectionSort: 'default',
      granuleSort: 'default',
      homeSearchMode: 'default',
      mapView: {
        baseLayer: 'worldImagery',
        latitude: 0,
        longitude: 0,
        overlayLayers: [
          'internationalBoundaries',
          'placeLabels'
        ],
        projection: 'epsg4326',
        rotation: 0,
        zoom: 3
      }
    },
    setSitePreferences: vi.fn()
  }
}

const setup = setupTest({
  Component: PreferencesForm,
  defaultZustandState,
  withApolloClient: true
})

describe('PreferencesForm component', () => {
  test('renders a Form component', () => {
    setup()

    expect(screen.getByRole('button', { name: /submit/i })).toBeInTheDocument()

    expect(screen.getByText(/Panel State/i)).toBeInTheDocument()
    expect(screen.getByText(/Collection.*Sort/i)).toBeInTheDocument()
    expect(screen.getByText(/Granule.*Sort/i)).toBeInTheDocument()
    expect(screen.getByText(/Home Search Mode/i)).toBeInTheDocument()
    expect(screen.getByText(/Collection List View/i)).toBeInTheDocument()
    expect(screen.getByText(/Granule List View/i)).toBeInTheDocument()
    expect(screen.getByText(/Map View/i)).toBeInTheDocument()

    const panelStateDefault = screen.getByLabelText('Default', { selector: '[name="panelState"]' })
    expect(panelStateDefault).toBeChecked()

    const collectionSortDefault = screen.getByLabelText('Default', { selector: '[name="collectionSort"]' })
    expect(collectionSortDefault).toBeChecked()

    const granuleSortDefault = screen.getByLabelText('Default', { selector: '[name="granuleSort"]' })
    expect(granuleSortDefault).toBeChecked()

    const homeSearchModeDefault = screen.getByLabelText('Default', { selector: '[name="homeSearchMode"]' })
    expect(homeSearchModeDefault).toBeChecked()

    const aiEnhancedSearch = screen.getByLabelText('AI Enhanced Search', { selector: '[name="homeSearchMode"]' })
    expect(aiEnhancedSearch).not.toBeChecked()

    const collectionListViewDefault = screen.getByLabelText('Default', { selector: '[name="collectionListView"]' })
    expect(collectionListViewDefault).toBeChecked()

    const granuleListViewDefault = screen.getByLabelText('Default', { selector: '[name="granuleListView"]' })
    expect(granuleListViewDefault).toBeChecked()

    const numberInputs = screen.getAllByRole('spinbutton')

    const latitudeInput = numberInputs.find((input) => input.name === 'latitude')
    expect(latitudeInput).toHaveValue(0)

    const longitudeInput = numberInputs.find((input) => input.name === 'longitude')
    expect(longitudeInput).toHaveValue(0)

    const zoomInput = numberInputs.find((input) => input.name === 'zoom')
    expect(zoomInput).toHaveValue(3)

    const geographicProjection = screen.getByLabelText('Geographic (Equirectangular)', { selector: '[name="projection"]' })
    expect(geographicProjection).toBeChecked()

    const worldImageryLayer = screen.getByLabelText('World Imagery', { selector: '[name="baseLayer"]' })
    expect(worldImageryLayer).toBeChecked()

    expect(screen.getByText(/Overlay Layers/i)).toBeInTheDocument()
  })

  describe('when nlpSearch is disabled', () => {
    test('does not render or submit the home search mode preference', async () => {
      const getApplicationConfigMock = vi.spyOn(config, 'getApplicationConfig').mockImplementation(() => ({
        nlpSearch: 'false'
      }))

      try {
        const { user } = setup({
          overrideApolloClientMocks: [
            {
              request: {
                query: UPDATE_PREFERENCES,
                variables: {
                  preferences: {
                    collectionSort: 'default',
                    granuleSort: 'default',
                    panelState: 'default',
                    collectionListView: 'default',
                    granuleListView: 'default',
                    mapView: {
                      latitude: 0,
                      longitude: 0,
                      zoom: 3,
                      projection: 'epsg4326',
                      baseLayer: 'worldImagery',
                      overlayLayers: ['internationalBoundaries', 'placeLabels'],
                      rotation: 0
                    }
                  }
                }
              },
              result: {
                data: {
                  updatePreferences: {
                    id: 42,
                    sitePreferences: {
                      ...defaultZustandState.user.sitePreferences,
                      homeSearchMode: 'nlp'
                    },
                    ursId: 'testuser',
                    ursProfile: null
                  }
                }
              }
            }
          ],
          overrideZustandState: {
            user: {
              sitePreferences: {
                ...defaultZustandState.user.sitePreferences,
                homeSearchMode: 'nlp'
              }
            }
          }
        })

        expect(screen.queryByText(/Home Search Mode/i)).not.toBeInTheDocument()
        expect(screen.queryByLabelText('AI Enhanced Search', { selector: '[name="homeSearchMode"]' })).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: /submit/i }))

        expect(addToast).toHaveBeenCalledWith('Preferences saved!', {
          appearance: 'success',
          autoDismiss: true
        })
      } finally {
        getApplicationConfigMock.mockRestore()
      }
    })
  })

  describe('when submitting the form', () => {
    test('submits the form successfully', async () => {
      const { user } = setup({
        overrideApolloClientMocks: [
          {
            request: {
              query: UPDATE_PREFERENCES,
              variables: {
                preferences: {
                  collectionSort: '-score',
                  granuleSort: '-start_date',
                  homeSearchMode: 'nlp',
                  panelState: 'collapsed',
                  collectionListView: 'default',
                  granuleListView: 'default',
                  mapView: {
                    latitude: 45,
                    longitude: -95,
                    zoom: 3,
                    projection: 'epsg3413',
                    baseLayer: 'worldImagery',
                    overlayLayers: ['internationalBoundaries', 'placeLabels'],
                    rotation: 0
                  }
                }
              }
            },
            result: {
              data: {
                updatePreferences: {
                  id: 42,
                  sitePreferences: {
                    panelState: 'collapsed',
                    collectionListView: 'default',
                    granuleListView: 'default',
                    collectionSort: '-score',
                    granuleSort: '-start_date',
                    homeSearchMode: 'nlp',
                    mapView: {
                      baseLayer: 'worldImagery',
                      latitude: 45,
                      longitude: -95,
                      overlayLayers: [
                        'internationalBoundaries',
                        'placeLabels'
                      ],
                      projection: 'epsg3413',
                      rotation: 0,
                      zoom: 3
                    }
                  },
                  ursId: 'testuser',
                  ursProfile: null
                }
              }
            }
          }
        ]
      })

      const collapsedPanelOption = screen.getByLabelText('Collapsed', { selector: '[name="panelState"]' })
      expect(collapsedPanelOption).not.toBeChecked()

      await user.click(collapsedPanelOption)
      expect(collapsedPanelOption).toBeChecked()

      const relevanceOption = screen.getByLabelText('Relevance', { selector: '[name="collectionSort"]' })
      expect(relevanceOption).not.toBeChecked()

      await user.click(relevanceOption)
      expect(relevanceOption).toBeChecked()

      const newestFirstOption = screen.getByLabelText('Start Date, Newest First', { selector: '[name="granuleSort"]' })
      expect(newestFirstOption).not.toBeChecked()

      await user.click(newestFirstOption)
      expect(newestFirstOption).toBeChecked()

      const aiEnhancedSearch = screen.getByLabelText('AI Enhanced Search', { selector: '[name="homeSearchMode"]' })
      await user.click(aiEnhancedSearch)
      expect(aiEnhancedSearch).toBeChecked()

      const numberInputs = screen.getAllByRole('spinbutton')
      const latitudeInput = numberInputs.find((input) => input.name === 'latitude')

      await user.clear(latitudeInput)
      await user.type(latitudeInput, '45')
      expect(latitudeInput).toHaveValue(45)

      const longitudeInput = numberInputs.find((input) => input.name === 'longitude')

      await user.clear(longitudeInput)
      await user.type(longitudeInput, '-95')
      expect(longitudeInput).toHaveValue(-95)

      const polarProjection = screen.getByLabelText('North Polar Stereographic', { selector: '[name="projection"]' })
      expect(polarProjection).not.toBeChecked()

      await user.click(polarProjection)
      expect(polarProjection).toBeChecked()

      const submitButton = screen.getByRole('button', { name: /submit/i })
      expect(submitButton).not.toBeDisabled()

      await user.click(submitButton)

      expect(addToast).toHaveBeenCalledTimes(1)
      expect(addToast).toHaveBeenCalledWith('Preferences saved!', {
        appearance: 'success',
        autoDismiss: true
      })
    })

    describe('when the mutation fails', () => {
      test('calls onHandleError', async () => {
        const { user, zustandState } = setup({
          overrideApolloClientMocks: [
            {
              request: {
                query: UPDATE_PREFERENCES,
                variables: {
                  preferences: {
                    collectionSort: 'default',
                    granuleSort: 'default',
                    homeSearchMode: 'default',
                    panelState: 'default',
                    collectionListView: 'default',
                    granuleListView: 'default',
                    mapView: {
                      latitude: 0,
                      longitude: 0,
                      zoom: 3,
                      projection: 'epsg4326',
                      baseLayer: 'worldImagery',
                      overlayLayers: ['internationalBoundaries', 'placeLabels'],
                      rotation: 0
                    }
                  }
                }
              },
              error: new ApolloError({ errorMessage: 'GraphQL error' })
            }
          ]
        })

        const submitButton = screen.getByRole('button', { name: /submit/i })
        expect(submitButton).not.toBeDisabled()

        await user.click(submitButton)

        expect(zustandState.errors.handleError).toHaveBeenCalledTimes(1)
        expect(zustandState.errors.handleError).toHaveBeenCalledWith({
          error: new ApolloError({ errorMessage: 'GraphQL error' }),
          action: 'updatePreferences',
          resource: 'preferences',
          requestObject: null,
          notificationType: 'toast'
        })
      })
    })
  })
})

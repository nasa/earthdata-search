import { useEffect, useMemo } from 'react'
import PropTypes from 'prop-types'
import { useLocation, useNavigate } from 'react-router'
import { useMutation } from '@apollo/client'

import { changePath } from '../../util/url/changePath'
import { changeUrl } from '../../util/url/changeUrl'
import { encodeUrlQuery, urlPathsWithoutUrlParams } from '../../util/url/url'
import isPath from '../../util/isPath'

import useEdscStore from '../../zustand/useEdscStore'
import { getCollectionsQuery, getSelectedRegionQuery } from '../../zustand/selectors/query'
import { getEarthdataEnvironment } from '../../zustand/selectors/earthdataEnvironment'
import { getCollectionId, getCollectionsMetadata } from '../../zustand/selectors/collection'
import { getGranuleId } from '../../zustand/selectors/granule'
import { getMapPreferences, getCollectionSortPreference } from '../../zustand/selectors/user'

import CREATE_PROJECT from '../../operations/mutations/createProject'
import UPDATE_PROJECT from '../../operations/mutations/updateProject'

import { routes } from '../../constants/routes'

const UrlQueryContainer = ({
  children
}) => {
  const location = useLocation()
  const {
    pathname,
    search
  } = location

  const navigate = useNavigate()

  const {
    savedProject,
    setProject
  } = useEdscStore((state) => ({
    savedProject: state.savedProject.project,
    setProject: state.savedProject.setProject
  }))

  const zustandValues = useEdscStore((state) => ({
    collectionsMetadata: getCollectionsMetadata(state),
    collectionsQuery: getCollectionsQuery(state),
    collectionSortPreference: getCollectionSortPreference(state),
    earthdataEnvironment: getEarthdataEnvironment(state),
    featureFacets: state.facetParams.featureFacets,
    focusedCollection: getCollectionId(state),
    focusedGranule: getGranuleId(state),
    granuleDataFormatFacets: state.facetParams.cmrFacets.granule_data_format_h,
    horizontalDataResolutionRangeFacets:
      state.facetParams.cmrFacets.horizontal_data_resolution_range,
    instrumentFacets: state.facetParams.cmrFacets.instrument_h,
    latency: state.facetParams.cmrFacets.latency,
    mapPreferences: getMapPreferences(state),
    mapView: state.map.mapView,
    organizationFacets: state.facetParams.cmrFacets.data_center_h,
    platformFacets: state.facetParams.cmrFacets.platforms_h,
    portalId: state.portal.portalId,
    processingLevelFacets: state.facetParams.cmrFacets.processing_level_id_h,
    projectCollections: state.project.collections,
    projectFacets: state.facetParams.cmrFacets.project_h,
    scienceKeywordFacets: state.facetParams.cmrFacets.science_keywords_h,
    selectedFeatures: state.shapefile.selectedFeatures,
    selectedRegion: getSelectedRegionQuery(state),
    shapefileId: state.shapefile.shapefileId,
    // TODO Add this back during EDSC-4569
    // timelineQuery: state.timeline.query,
    twoDCoordinateSystemNameFacets: state.facetParams.cmrFacets.two_d_coordinate_system_name,
    // eslint-disable-next-line camelcase
    utm_source: state.analytics.utm_source,
    // eslint-disable-next-line camelcase
    utm_medium: state.analytics.utm_medium
  }))

  // Encode the URL values
  const encodedUrl = useMemo(() => (
    encodeUrlQuery({
      ...zustandValues,
      pathname
    })
  ), [
    pathname,
    // Use the stringified values to ensure we only encode the values when they change
    JSON.stringify(zustandValues)
  ])

  // When the page loads, call changePath to load the values from the URL
  useEffect(() => {
    // If the user is on the /projects path and there is a search string, redirect to /project
    if (pathname === routes.PROJECTS && search !== '') {
      const newUrl = `${routes.PROJECT}${search}`

      // React-router's navigate doesn't seem to work here, so using window.location.replace
      window.location.replace(newUrl)

      return
    }

    changePath([pathname, search].filter(Boolean).join(''))
  }, [])

  const [createProjectMutation] = useMutation(CREATE_PROJECT)
  const [updateProjectMutation] = useMutation(UPDATE_PROJECT)

  // When the Zustand state changes, encode the values and call changeUrl to update the URL
  useEffect(() => {
    const doAsyncWork = async () => {
      if (encodedUrl !== '') {
        const {
          id: projectId,
          path: projectPath
        } = savedProject

        const shouldSaveProject = !isPath(encodedUrl, urlPathsWithoutUrlParams)
        // We don't want projects to use the `/projects` path, but we don't want to add it to
        // `urlPathsWithoutUrlParams` because that would affect other functionality
        && !isPath(encodedUrl, [routes.PROJECTS])

        if (projectId && shouldSaveProject) {
          const updatedNextUrl = encodedUrl.replace('/projects?', '/project?')

          if (projectPath !== encodedUrl) {
            // If there is a projectId call updateProjectMutation
            updateProjectMutation({
              variables: {
                obfuscatedId: projectId,
                path: updatedNextUrl
              },
              onCompleted: (data) => {
                const { updateProject } = data
                const {
                  name,
                  obfuscatedId,
                  path
                } = updateProject

                setProject({
                  id: obfuscatedId,
                  name,
                  path
                })

                // Update the URL with the new projectId
                const newUrl = `${updatedNextUrl.split('?')[0]}?projectId=${obfuscatedId}`

                navigate(newUrl, { replace: true })
              }
            })
          } else {
            const newUrl = `${updatedNextUrl.split('?')[0]}?projectId=${projectId}`

            navigate(newUrl, { replace: true })
          }
        } else if (encodedUrl.length > 2000 && shouldSaveProject) {
          // If there is more than 2000 characters in the URL, call createProjectMutation
          createProjectMutation({
            variables: {
              path: encodedUrl
            },
            onCompleted: (data) => {
              const { createProject } = data
              const {
                name,
                obfuscatedId,
                path
              } = createProject

              setProject({
                id: obfuscatedId,
                name,
                path
              })

              // If the projectId has changed, update the URL
              if (projectId !== obfuscatedId) {
                const newUrl = `${encodedUrl.split('?')[0]}?projectId=${obfuscatedId}`

                navigate(newUrl, { replace: true })
              }
            }
          })
        } else {
          // Else call changeUrl to update the URL values. The path has already been
          // updated here, so we only need to update the query parameters
          const [, params] = encodedUrl.split('?')
          await changeUrl(`${window.location.pathname}?${params || ''}`)
        }
      }
    }

    doAsyncWork()
  }, [encodedUrl])

  return children
}

UrlQueryContainer.propTypes = {
  children: PropTypes.node.isRequired
}

export default UrlQueryContainer

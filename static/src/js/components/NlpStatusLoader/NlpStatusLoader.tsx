import React from 'react'
import { useQuery } from '@apollo/client'

// @ts-expect-error: Types do not exist for this file
import { getApplicationConfig } from '../../../../../sharedUtils/config'

import NLP_SEARCH_STATUS from '../../operations/queries/nlpSearchStatus'
import Spinner from '../Spinner/Spinner'

/**
 * NLP search status GraphQL query result type
 */
export interface NlpSearchStatusQueryData {
  nlpSearchStatus: {
    /** Whether NLP search is temporarily disabled */
    disabled: boolean
  }
}

/**
 * Renders a loading spinner while the NLP search status is being fetched.
 * Once the status is known, it renders the children components.
 *
 * The value will be cached in the Apollo client cache and then used again in `Home` component.
 */
const NlpStatusLoader = ({ children }: { children: React.ReactNode }) => {
  const {
    nlpSearch: nlpSearchEnabled
  } = getApplicationConfig()

  // Check if NLP search is enabled.
  const isNlpEnabled = nlpSearchEnabled === 'true'

  // Check whether NLP search has been temporarily disabled. The page waits for this
  // result so it doesn't render the children components until the status is known.
  const {
    loading: isNlpSearchStatusLoading
  } = useQuery<NlpSearchStatusQueryData>(NLP_SEARCH_STATUS, {
    skip: !isNlpEnabled
  })

  if (isNlpSearchStatusLoading) {
    return (
      <Spinner
        type="dots"
        className="root__spinner spinner spinner--dots spinner--small"
      />
    )
  }

  return children
}

export default NlpStatusLoader

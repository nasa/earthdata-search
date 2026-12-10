import React from 'react'
import { screen } from '@testing-library/react'

import setupTest from '../../../../../../vitestConfigs/setupTest'

import NlpStatusLoader from '../NlpStatusLoader'
import NLP_SEARCH_STATUS from '../../../operations/queries/nlpSearchStatus'

import Spinner from '../../Spinner/Spinner'

// @ts-expect-error: Types do not exist for this file
import { getApplicationConfig } from '../../../../../../sharedUtils/config'

vi.mock('../../../components/Spinner/Spinner', () => ({
  default: vi.fn(() => <div />)
}))

vi.mock('../../../../../../sharedUtils/config', async () => ({
  ...(await vi.importActual('../../../../../../sharedUtils/config')),
  getApplicationConfig: vi.fn(() => ({
    nlpSearch: 'true'
  }))
}))

const setup = setupTest({
  Component: NlpStatusLoader,
  defaultProps: {
    children: <div>Child Component</div>
  },
  defaultApolloClientMocks: [{
    request: {
      query: NLP_SEARCH_STATUS
    },
    result: {
      data: {
        nlpSearchStatus: {
          disabled: false
        }
      }
    }
  }],
  withApolloClient: true
})

describe('NlpStatusLoader', () => {
  describe('when the NLP status is loading', () => {
    test('renders the spinner and then the children', async () => {
      setup()

      expect(Spinner).toHaveBeenCalledTimes(1)
      expect(Spinner).toHaveBeenCalledWith({
        className: 'root__spinner spinner spinner--dots spinner--small',
        type: 'dots'
      }, {})

      expect(await screen.findByText('Child Component')).toBeInTheDocument()
    })
  })

  describe('when the NLP is disabled', () => {
    test('renders the children', async () => {
      getApplicationConfig.mockReturnValue({
        nlpSearch: 'false'
      })

      setup()

      expect(Spinner).toHaveBeenCalledTimes(0)

      expect(await screen.findByText('Child Component')).toBeInTheDocument()
    })
  })
})

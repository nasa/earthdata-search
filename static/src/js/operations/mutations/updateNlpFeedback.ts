import { gql } from '@apollo/client'

const UPDATE_NLP_FEEDBACK = gql`
  mutation UpdateNlpFeedback(
    $incomplete: Boolean
    $keyword: Boolean
    $nlpRequestId: String!
    $relevancy: Boolean
    $spatial: Boolean
    $temporal: Boolean
  ) {
    updateNlpFeedback(
      incomplete: $incomplete
      keyword: $keyword
      nlpRequestId: $nlpRequestId
      relevancy: $relevancy
      spatial: $spatial
      temporal: $temporal
    )
  }
`

export default UPDATE_NLP_FEEDBACK

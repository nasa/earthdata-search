import { mockClient } from 'aws-sdk-client-mock'
import {
  GetParameterCommand,
  PutParameterCommand,
  SSMClient
} from '@aws-sdk/client-ssm'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'

import setNlpSearchStatus from '../handler'

const ssmClientMock = mockClient(SSMClient)
const snsClientMock = mockClient(SNSClient)

const topicArn = 'arn:aws:sns:us-east-1:123456789012:earthdata-search-test-bedrock-budget-notifications'

const OLD_ENV = process.env

const snsEvent = {
  Records: [{
    EventSource: 'aws:sns',
    Sns: {
      Subject: 'AWS Budgets: earthdata-search-test-bedrock has exceeded your alert threshold',
      Message: 'Budget notification message'
    }
  }]
}

beforeEach(() => {
  ssmClientMock.reset()
  snsClientMock.reset()
  snsClientMock.on(PublishCommand).resolves({ MessageId: 'mock-message-id' })

  process.env = { ...OLD_ENV }
  process.env.BEDROCK_BUDGET_NOTIFICATION_TOPIC_ARN = topicArn
  process.env.NLP_SEARCH_DISABLED_PARAMETER_NAME = '/earthdata-search/test/nlp-search-disabled'
  process.env.STAGE_NAME = 'test'
})

afterEach(() => {
  process.env = OLD_ENV
})

describe('setNlpSearchStatus', () => {
  describe('when triggered by the budget SNS topic', () => {
    test('sets the NLP search disabled SSM parameter to true', async () => {
      const consoleMock = vi.spyOn(console, 'log').mockImplementation(() => {})

      ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'false' } })
      ssmClientMock.on(PutParameterCommand).resolves({ Version: 2 })

      const result = await setNlpSearchStatus(snsEvent)

      expect(result).toEqual({
        parameterName: '/earthdata-search/test/nlp-search-disabled',
        updated: true,
        value: 'true'
      })

      const putCalls = ssmClientMock.commandCalls(PutParameterCommand)
      expect(putCalls).toHaveLength(1)
      expect(putCalls[0].args[0].input).toEqual({
        Name: '/earthdata-search/test/nlp-search-disabled',
        Overwrite: true,
        Type: 'String',
        Value: 'true'
      })

      const publishCalls = snsClientMock.commandCalls(PublishCommand)
      expect(publishCalls).toHaveLength(1)
      expect(publishCalls[0].args[0].input).toEqual({
        TopicArn: topicArn,
        Subject: 'Earthdata Search test: NLP search has been disabled',
        Message: [
          'The Bedrock budget shut off threshold has been reached. NLP search has been disabled in the Earthdata Search test environment.',
          'NLP search will be automatically re-enabled when the budget resets at the start of next month. To re-enable it sooner, set the SSM parameter /earthdata-search/test/nlp-search-disabled to "false".',
          'Original budget notification:',
          'Budget notification message'
        ].join('\n\n')
      })

      expect(consoleMock).toHaveBeenCalledTimes(4)
      expect(consoleMock).toHaveBeenNthCalledWith(1, 'Received budget notification: AWS Budgets: earthdata-search-test-bedrock has exceeded your alert threshold')
      expect(consoleMock).toHaveBeenNthCalledWith(2, 'Budget notification message')
      expect(consoleMock).toHaveBeenNthCalledWith(3, 'Set SSM parameter /earthdata-search/test/nlp-search-disabled to true, NLP search has been disabled')
      expect(consoleMock).toHaveBeenNthCalledWith(4, `Sent NLP search disabled notification to ${topicArn}`)
    })

    describe('when the notification topic ARN is not set', () => {
      test('disables NLP search without sending a notification', async () => {
        const consoleMock = vi.spyOn(console, 'log').mockImplementation(() => {})

        delete process.env.BEDROCK_BUDGET_NOTIFICATION_TOPIC_ARN

        ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'false' } })
        ssmClientMock.on(PutParameterCommand).resolves({ Version: 2 })

        const result = await setNlpSearchStatus(snsEvent)

        expect(result).toEqual({
          parameterName: '/earthdata-search/test/nlp-search-disabled',
          updated: true,
          value: 'true'
        })

        expect(snsClientMock.commandCalls(PublishCommand)).toHaveLength(0)
        expect(consoleMock).toHaveBeenLastCalledWith('BEDROCK_BUDGET_NOTIFICATION_TOPIC_ARN is not set, no notification sent')
      })
    })

    describe('when the notification fails to send', () => {
      test('still disables NLP search and logs the error', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {})
        const consoleErrorMock = vi.spyOn(console, 'error').mockImplementation(() => {})

        ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'false' } })
        ssmClientMock.on(PutParameterCommand).resolves({ Version: 2 })

        const error = new Error('AuthorizationError')
        snsClientMock.on(PublishCommand).rejects(error)

        const result = await setNlpSearchStatus(snsEvent)

        expect(result).toEqual({
          parameterName: '/earthdata-search/test/nlp-search-disabled',
          updated: true,
          value: 'true'
        })

        expect(consoleErrorMock).toHaveBeenCalledTimes(1)
        expect(consoleErrorMock).toHaveBeenCalledWith(`Failed to send NLP search disabled notification to ${topicArn}:`, error)
      })
    })

    describe('when NLP search is already disabled', () => {
      test('does not update the SSM parameter', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {})

        ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'true' } })

        const result = await setNlpSearchStatus(snsEvent)

        expect(result).toEqual({
          parameterName: '/earthdata-search/test/nlp-search-disabled',
          updated: false,
          value: 'true'
        })

        expect(ssmClientMock.commandCalls(PutParameterCommand)).toHaveLength(0)
        expect(snsClientMock.commandCalls(PublishCommand)).toHaveLength(0)
      })
    })
  })

  describe('when triggered by the monthly schedule', () => {
    test('sets the NLP search disabled SSM parameter to false', async () => {
      const consoleMock = vi.spyOn(console, 'log').mockImplementation(() => {})

      ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'true' } })
      ssmClientMock.on(PutParameterCommand).resolves({ Version: 3 })

      const result = await setNlpSearchStatus({ action: 'enable' })

      expect(result).toEqual({
        parameterName: '/earthdata-search/test/nlp-search-disabled',
        updated: true,
        value: 'false'
      })

      const getCalls = ssmClientMock.commandCalls(GetParameterCommand)
      expect(getCalls).toHaveLength(1)
      expect(getCalls[0].args[0].input).toEqual({
        Name: '/earthdata-search/test/nlp-search-disabled'
      })

      const putCalls = ssmClientMock.commandCalls(PutParameterCommand)
      expect(putCalls).toHaveLength(1)
      expect(putCalls[0].args[0].input).toEqual({
        Name: '/earthdata-search/test/nlp-search-disabled',
        Overwrite: true,
        Type: 'String',
        Value: 'false'
      })

      const publishCalls = snsClientMock.commandCalls(PublishCommand)
      expect(publishCalls).toHaveLength(1)
      expect(publishCalls[0].args[0].input).toEqual({
        TopicArn: topicArn,
        Subject: 'Earthdata Search test: NLP search has been re-enabled',
        Message: [
          'The Bedrock budget has reset for the new month.',
          'NLP search has been automatically re-enabled in the Earthdata Search test environment.'
        ].join('\n\n')
      })

      expect(consoleMock).toHaveBeenCalledTimes(2)
      expect(consoleMock).toHaveBeenNthCalledWith(1, 'Set SSM parameter /earthdata-search/test/nlp-search-disabled to false, NLP search has been enabled')
      expect(consoleMock).toHaveBeenNthCalledWith(2, `Sent NLP search enabled notification to ${topicArn}`)
    })

    describe('when NLP search is already enabled', () => {
      test('does not update the SSM parameter', async () => {
        const consoleMock = vi.spyOn(console, 'log').mockImplementation(() => {})

        ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'false' } })

        const result = await setNlpSearchStatus({ action: 'enable' })

        expect(result).toEqual({
          parameterName: '/earthdata-search/test/nlp-search-disabled',
          updated: false,
          value: 'false'
        })

        expect(ssmClientMock.commandCalls(PutParameterCommand)).toHaveLength(0)
        expect(snsClientMock.commandCalls(PublishCommand)).toHaveLength(0)

        expect(consoleMock).toHaveBeenCalledTimes(1)
        expect(consoleMock).toHaveBeenCalledWith('SSM parameter /earthdata-search/test/nlp-search-disabled is already set to false, no update needed')
      })
    })
  })

  describe('when the event is not recognized', () => {
    test('does not read or update the SSM parameter', async () => {
      const consoleMock = vi.spyOn(console, 'log').mockImplementation(() => {})

      const result = await setNlpSearchStatus({ foo: 'bar' })

      expect(result).toEqual({
        parameterName: '/earthdata-search/test/nlp-search-disabled',
        updated: false
      })

      expect(ssmClientMock.commandCalls(GetParameterCommand)).toHaveLength(0)
      expect(ssmClientMock.commandCalls(PutParameterCommand)).toHaveLength(0)

      expect(consoleMock).toHaveBeenCalledTimes(1)
      expect(consoleMock).toHaveBeenCalledWith('Unrecognized event, no action taken:', '{"foo":"bar"}')
    })
  })

  describe('when the SSM parameter cannot be written', () => {
    test('throws an error', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})

      ssmClientMock.on(GetParameterCommand).resolves({ Parameter: { Value: 'false' } })
      ssmClientMock.on(PutParameterCommand).rejects(new Error('AccessDenied'))

      await expect(setNlpSearchStatus(snsEvent)).rejects.toThrow('AccessDenied')

      expect(snsClientMock.commandCalls(PublishCommand)).toHaveLength(0)
    })
  })
})

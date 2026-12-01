import {
  GetParameterCommand,
  PutParameterCommand,
  SSMClient
} from '@aws-sdk/client-ssm'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'

let ssmClient
let snsClient

/**
 * Determines whether NLP search should be disabled or enabled based on the event source.
 * - SNS events are published by the Bedrock AWS Budget when the spend threshold is reached
 * - The monthly EventBridge schedule passes `{ action: 'enable' }` when the budget resets
 * @param {Object} event SNS event or scheduled event input
 * @returns {String|null} `disable`, `enable`, or null if the event is not recognized
 */
const getAction = (event = {}) => {
  const { Records: records = [], action } = event

  if (records.some(({ EventSource: eventSource }) => eventSource === 'aws:sns')) return 'disable'

  if (action === 'enable' || action === 'disable') return action

  return null
}

/**
 * Builds the email notification sent after NLP search has been disabled or enabled
 * @param {String} action `disable` or `enable`
 * @param {Object} event SNS event or scheduled event input
 * @returns {Object} Subject and Message for the SNS publish
 */
const buildNotification = (action, event) => {
  const { STAGE_NAME: stageName } = process.env

  if (action === 'enable') {
    return {
      Subject: `Earthdata Search ${stageName}: NLP search has been re-enabled`,
      Message: [
        'The Bedrock budget has reset for the new month.',
        `NLP search has been automatically re-enabled in the Earthdata Search ${stageName} environment.`
      ].join('\n\n')
    }
  }

  const { Records: records = [] } = event

  const budgetMessages = records
    .map(({ Sns: snsMessage = {} }) => snsMessage.Message)
    .filter(Boolean)

  return {
    Subject: `Earthdata Search ${stageName}: NLP search has been disabled`,
    Message: [
      `The Bedrock budget shut off threshold has been reached. NLP search has been disabled in the Earthdata Search ${stageName} environment.`,
      'NLP search will be automatically re-enabled when the budget resets at the start of next month. To re-enable it sooner, set the SSM parameter '
        + `${process.env.NLP_SEARCH_DISABLED_PARAMETER_NAME} to "false".`,
      ...(budgetMessages.length > 0 ? ['Original budget notification:', ...budgetMessages] : [])
    ].join('\n\n')
  }
}

/**
 * Publishes an email notification to the Bedrock budget notification topic. Failures
 * are logged but not thrown, the NLP search status has already been updated and
 * throwing would cause the invocation to be retried.
 * @param {String} action `disable` or `enable`
 * @param {Object} event SNS event or scheduled event input
 */
const sendNotification = async (action, event) => {
  const { BEDROCK_BUDGET_NOTIFICATION_TOPIC_ARN: topicArn } = process.env

  if (!topicArn) {
    console.log('BEDROCK_BUDGET_NOTIFICATION_TOPIC_ARN is not set, no notification sent')

    return
  }

  if (!snsClient) {
    snsClient = new SNSClient({ region: 'us-east-1' })
  }

  try {
    await snsClient.send(new PublishCommand({
      TopicArn: topicArn,
      ...buildNotification(action, event)
    }))

    console.log(`Sent NLP search ${action}d notification to ${topicArn}`)
  } catch (error) {
    console.error(`Failed to send NLP search ${action}d notification to ${topicArn}:`, error)
  }
}

/**
 * Sets the NLP search disabled SSM parameter.
 * - After the parameter is updated an email notification is published to the
 *   Bedrock budget notification topic
 * - Triggered by an SNS message from the Bedrock AWS Budget when actual spending reaches
 *   the configured threshold, which disables NLP search
 * - Triggered by a schedule at the start of each month when the budget resets, which
 *   re-enables NLP search
 * @param {Object} event SNS event or scheduled event input
 */
const setNlpSearchStatus = async (event) => {
  const { NLP_SEARCH_DISABLED_PARAMETER_NAME: parameterName } = process.env

  const action = getAction(event)

  if (!action) {
    console.log('Unrecognized event, no action taken:', JSON.stringify(event))

    return {
      parameterName,
      updated: false
    }
  }

  if (action === 'disable') {
    const { Records: records = [] } = event

    records.forEach(({ Sns: snsMessage = {} }) => {
      const { Subject: subject, Message: message } = snsMessage

      console.log(`Received budget notification: ${subject}`)
      console.log(message)
    })
  }

  const value = action === 'disable' ? 'true' : 'false'

  if (!ssmClient) {
    ssmClient = new SSMClient({ region: 'us-east-1' })
  }

  const { Parameter: parameter = {} } = await ssmClient.send(new GetParameterCommand({
    Name: parameterName
  }))

  // Avoid creating a new parameter version when the value is already set
  if (parameter.Value === value) {
    console.log(`SSM parameter ${parameterName} is already set to ${value}, no update needed`)

    return {
      parameterName,
      updated: false,
      value
    }
  }

  await ssmClient.send(new PutParameterCommand({
    Name: parameterName,
    Overwrite: true,
    Type: 'String',
    Value: value
  }))

  console.log(`Set SSM parameter ${parameterName} to ${value}, NLP search has been ${action}d`)

  await sendNotification(action, event)

  return {
    parameterName,
    updated: true,
    value
  }
}

export default setNlpSearchStatus

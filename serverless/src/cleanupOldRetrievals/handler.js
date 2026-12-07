import 'pg'

import { getDbConnection } from '../util/database/getDbConnection'

// Number of rows removed per DELETE statement
const BATCH_SIZE = 1000

// Stop starting new batches when the Lambda has less than this much time left (ms)
const TIMEOUT_SAFETY_MARGIN_MS = 10000

/**
 * Repeatedly deletes rows from `tableName` in batches of `batchSize` until no matching rows remain.
 * Postgres does not support `DELETE ... LIMIT`, so each batch selects a limited set of ids
 * in a subquery and deletes those.
 * @param {Object} params
 * @param {Object} params.dbConnection Knex connection
 * @param {String} params.tableName Table to delete from
 * @param {Function} params.applyFilter Function that receives a query builder and applies the WHERE clause
 * @param {Number} params.batchSize Max rows to delete per batch
 * @param {Function} params.hasTimeRemaining Returns false when the function should stop early
 * @param {String} params.label Label used in log output
 * @returns {Promise<{ deleted: Number, batches: Number, complete: Boolean }>}
 */
const deleteInBatches = async ({
  dbConnection,
  tableName,
  applyFilter,
  batchSize,
  hasTimeRemaining,
  label
}) => {
  let totalDeleted = 0
  let batches = 0

  // Seed with a full batch so the loop runs at least once. A short batch means nothing is left
  let lastBatchCount = batchSize

  while (lastBatchCount === batchSize && hasTimeRemaining()) {
    const idSubquery = applyFilter(dbConnection(tableName).select('id'))
      .orderBy('id')
      .limit(batchSize)

    // eslint-disable-next-line no-await-in-loop
    lastBatchCount = await dbConnection(tableName)
      .whereIn('id', idSubquery)
      .delete()

    batches += 1
    totalDeleted += lastBatchCount

    console.log(`Deleted ${lastBatchCount} ${label} row(s) in batch ${batches} (running total: ${totalDeleted})`)
  }

  // The loop exits either because a short batch emptied the table or because we ran low on time
  const complete = lastBatchCount < batchSize

  if (!complete) {
    console.log(`Stopped ${label} cleanup early to avoid timeout after ${batches} batch(es), ${totalDeleted} row(s) deleted`)
  }

  return {
    deleted: totalDeleted,
    batches,
    complete
  }
}

/**
 * Removes retrieval entries that are older than one year, in batches. Deleting a retrieval cascades
 * (via ON DELETE CASCADE foreign keys) to its retrieval_collections and retrieval_orders if applicable.
 * @param {Object} event EventBridge event (scheduled event)
 * @param {Object} context Methods and properties that provide information about the invocation, function, and execution environment
 */
const cleanupOldRetrievals = async (event, context) => {
  // https://stackoverflow.com/questions/49347210/why-aws-lambda-keeps-timing-out-when-using-knex-js
  // eslint-disable-next-line no-param-reassign
  context.callbackWaitsForEmptyEventLoop = false

  // Retrieve a connection to the database
  const dbConnection = await getDbConnection()

  // Returns false once the Lambda is close to its timeout so we exit cleanly
  const hasTimeRemaining = () => {
    // https://docs.aws.amazon.com/lambda/latest/dg/nodejs-context.html
    // Is undefined in local testing, so we assume there is time remaining if it is not a function
    if (typeof context.getRemainingTimeInMillis !== 'function') return true

    return context.getRemainingTimeInMillis() > TIMEOUT_SAFETY_MARGIN_MS
  }

  try {
    // Calculate the date one year ago
    const oneYearAgo = new Date()
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1)
    console.log(`Cleaning up retrievals older than ${oneYearAgo.toISOString()} in batches of ${BATCH_SIZE}`)

    // Delete retrievals older than one year. Foreign keys on retrieval_collections and
    // retrieval_orders are ON DELETE CASCADE, so their related rows are removed automatically
    const retrievalsResult = await deleteInBatches({
      dbConnection,
      tableName: 'retrievals',
      applyFilter: (query) => query.where('updated_at', '<', oneYearAgo),
      batchSize: BATCH_SIZE,
      hasTimeRemaining,
      label: 'retrieval'
    })

    // Also remove orphaned retrieval_collections with no parent retrieval
    const orphanedResult = await deleteInBatches({
      dbConnection,
      tableName: 'retrieval_collections',
      applyFilter: (query) => query.whereNull('retrieval_id'),
      batchSize: BATCH_SIZE,
      hasTimeRemaining,
      label: 'orphaned retrieval collection'
    })

    const deletedCount = retrievalsResult.deleted
    const orphanedRetrievalCollectionsDeletedCount = orphanedResult.deleted
    const complete = retrievalsResult.complete && orphanedResult.complete

    console.log(deletedCount > 0
      ? `Successfully deleted ${deletedCount} retrieval(s) older than ${oneYearAgo.toISOString()} in ${retrievalsResult.batches} batch(es)`
      : `No retrievals older than ${oneYearAgo.toISOString()} found`)

    console.log(orphanedRetrievalCollectionsDeletedCount > 0
      ? `Successfully deleted ${orphanedRetrievalCollectionsDeletedCount} orphaned retrieval collection(s) in ${orphanedResult.batches} batch(es)`
      : 'No orphaned retrieval collections found')

    if (!complete) {
      console.log('Cleanup stopped before finishing; remaining rows will be removed on the next scheduled run')
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: `Cleanup ${complete ? 'complete' : 'partially complete'}. Deleted ${deletedCount} retrieval(s) and ${orphanedRetrievalCollectionsDeletedCount} orphaned retrieval collection(s).`,
        deletedRetrievals: deletedCount,
        deletedOrphanedRetrievalCollections: orphanedRetrievalCollectionsDeletedCount,
        complete
      })
    }
  } catch (error) {
    console.log('Error cleaning up old retrievals:', error)

    // Event Bridge will retry the function if an uncaught error is thrown
    // so we are catching an error and returning a 500 status code
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: 'Error cleaning up old retrievals',
        error: error.message
      })
    }
  }
}

export default cleanupOldRetrievals

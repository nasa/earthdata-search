import knex from 'knex'
import mockKnex from 'mock-knex'
import MockDate from 'mockdate'

import * as getDbConnection from '../../util/database/getDbConnection'

import cleanupOldRetrievals from '../handler'

let dbConnectionToMock
let dbTracker

const expectedDate = new Date('2023-01-15T10:00:00.000Z')

const retrievalsDeleteSql = 'delete from "retrievals" where "id" in (select "id" from "retrievals" where "updated_at" < $1 order by "id" asc limit $2)'
const orphanedDeleteSql = 'delete from "retrieval_collections" where "id" in (select "id" from "retrieval_collections" where "retrieval_id" is null order by "id" asc limit $1)'

/**
 * Builds a Lambda context with plenty of time remaining by default
 */
const createContext = (remainingTimeInMillis = 60000) => ({
  getRemainingTimeInMillis: vi.fn().mockReturnValue(remainingTimeInMillis)
})

/**
 * Responds to each query in order with the given values (row counts).
 * Any query beyond the list gets a response of 0.
 */
const respondInOrder = (responses) => {
  dbTracker.on('query', (query, step) => {
    const response = responses[step - 1]

    query.response(response === undefined ? 0 : response)
  })
}

beforeEach(() => {
  // Mock the current date to a fixed date for consistent testing
  MockDate.set('2024-01-15T10:00:00.000Z')

  vi.spyOn(getDbConnection, 'getDbConnection').mockImplementationOnce(() => {
    dbConnectionToMock = knex({
      client: 'pg',
      debug: false
    })

    // Mock the db connection
    mockKnex.mock(dbConnectionToMock)

    return dbConnectionToMock
  })

  dbTracker = mockKnex.getTracker()
  dbTracker.install()
})

afterEach(() => {
  dbTracker.uninstall()
  MockDate.reset()
  vi.restoreAllMocks()
})

describe('cleanupOldRetrievals', () => {
  test('deletes in a single batch when fewer rows than the batch size match', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()

    respondInOrder([5, 3])

    const result = await cleanupOldRetrievals({}, createContext())

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(2)

    expect(queries[0].sql).toEqual(retrievalsDeleteSql)
    expect(queries[0].bindings).toEqual([expectedDate, 1000])

    expect(queries[1].sql).toEqual(orphanedDeleteSql)
    expect(queries[1].bindings).toEqual([1000])

    expect(result).toEqual({
      statusCode: 200,
      body: JSON.stringify({
        message: 'Cleanup complete. Deleted 5 retrieval(s) and 3 orphaned retrieval collection(s).',
        deletedRetrievals: 5,
        deletedOrphanedRetrievalCollections: 3,
        complete: true
      })
    })

    expect(consoleMock).toHaveBeenCalledTimes(5)
    expect(consoleMock).toHaveBeenNthCalledWith(1, 'Cleaning up retrievals older than 2023-01-15T10:00:00.000Z in batches of 1000')
    expect(consoleMock).toHaveBeenNthCalledWith(2, 'Deleted 5 retrieval row(s) in batch 1 (running total: 5)')
    expect(consoleMock).toHaveBeenNthCalledWith(3, 'Deleted 3 orphaned retrieval collection row(s) in batch 1 (running total: 3)')
    expect(consoleMock).toHaveBeenNthCalledWith(4, 'Successfully deleted 5 retrieval(s) older than 2023-01-15T10:00:00.000Z in 1 batch(es)')
    expect(consoleMock).toHaveBeenNthCalledWith(5, 'Successfully deleted 3 orphaned retrieval collection(s) in 1 batch(es)')
  })

  test('correctly handles no retrievals found and logs a message', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()

    respondInOrder([0, 0])

    const result = await cleanupOldRetrievals({}, createContext())

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(2)
    expect(queries[0].sql).toEqual(retrievalsDeleteSql)
    expect(queries[0].bindings).toEqual([expectedDate, 1000])

    expect(result).toEqual({
      statusCode: 200,
      body: JSON.stringify({
        message: 'Cleanup complete. Deleted 0 retrieval(s) and 0 orphaned retrieval collection(s).',
        deletedRetrievals: 0,
        deletedOrphanedRetrievalCollections: 0,
        complete: true
      })
    })

    expect(consoleMock).toHaveBeenCalledTimes(5)
    expect(consoleMock).toHaveBeenNthCalledWith(1, 'Cleaning up retrievals older than 2023-01-15T10:00:00.000Z in batches of 1000')
    expect(consoleMock).toHaveBeenNthCalledWith(2, 'Deleted 0 retrieval row(s) in batch 1 (running total: 0)')
    expect(consoleMock).toHaveBeenNthCalledWith(3, 'Deleted 0 orphaned retrieval collection row(s) in batch 1 (running total: 0)')
    expect(consoleMock).toHaveBeenNthCalledWith(4, 'No retrievals older than 2023-01-15T10:00:00.000Z found')
    expect(consoleMock).toHaveBeenNthCalledWith(5, 'No orphaned retrieval collections found')
  })

  test('keeps deleting retrievals in batches until a partial batch is returned', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()

    // Retrievals: 1000, 1000, 250 (partial batch ends the loop). Orphans: 0
    respondInOrder([1000, 1000, 250, 0])

    const result = await cleanupOldRetrievals({}, createContext())

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(4)

    queries.slice(0, 3).forEach((query) => {
      expect(query.sql).toEqual(retrievalsDeleteSql)
      expect(query.bindings).toEqual([expectedDate, 1000])
    })

    expect(queries[3].sql).toEqual(orphanedDeleteSql)

    expect(JSON.parse(result.body)).toEqual({
      message: 'Cleanup complete. Deleted 2250 retrieval(s) and 0 orphaned retrieval collection(s).',
      deletedRetrievals: 2250,
      deletedOrphanedRetrievalCollections: 0,
      complete: true
    })

    expect(consoleMock).toHaveBeenCalledWith('Deleted 1000 retrieval row(s) in batch 1 (running total: 1000)')
    expect(consoleMock).toHaveBeenCalledWith('Deleted 1000 retrieval row(s) in batch 2 (running total: 2000)')
    expect(consoleMock).toHaveBeenCalledWith('Deleted 250 retrieval row(s) in batch 3 (running total: 2250)')
    expect(consoleMock).toHaveBeenCalledWith('Successfully deleted 2250 retrieval(s) older than 2023-01-15T10:00:00.000Z in 3 batch(es)')
  })

  test('runs one extra empty batch when the row count is an exact multiple of the batch size', async () => {
    vi.spyOn(console, 'log').mockImplementation()

    // Retrievals: 1000, then 0 confirms nothing is left. Orphans: 0
    respondInOrder([1000, 0, 0])

    const result = await cleanupOldRetrievals({}, createContext())

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(3)
    expect(queries[0].sql).toEqual(retrievalsDeleteSql)
    expect(queries[1].sql).toEqual(retrievalsDeleteSql)
    expect(queries[2].sql).toEqual(orphanedDeleteSql)

    expect(JSON.parse(result.body)).toMatchObject({
      deletedRetrievals: 1000,
      complete: true
    })
  })

  test('deletes orphaned retrieval collections in batches', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()

    // Retrievals: 0. Orphans: 1000, 400
    respondInOrder([0, 1000, 400])

    const result = await cleanupOldRetrievals({}, createContext())

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(3)
    expect(queries[0].sql).toEqual(retrievalsDeleteSql)
    expect(queries[1].sql).toEqual(orphanedDeleteSql)
    expect(queries[2].sql).toEqual(orphanedDeleteSql)

    expect(JSON.parse(result.body)).toEqual({
      message: 'Cleanup complete. Deleted 0 retrieval(s) and 1400 orphaned retrieval collection(s).',
      deletedRetrievals: 0,
      deletedOrphanedRetrievalCollections: 1400,
      complete: true
    })

    expect(consoleMock).toHaveBeenCalledWith('Successfully deleted 1400 orphaned retrieval collection(s) in 2 batch(es)')
  })

  test('does not run any queries when there is not enough time remaining', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()

    const context = {
      getRemainingTimeInMillis: vi.fn().mockReturnValue(5000)
    }

    const result = await cleanupOldRetrievals({}, context)

    expect(dbTracker.queries.queries).toHaveLength(0)

    expect(result).toEqual({
      statusCode: 200,
      body: JSON.stringify({
        message: 'Cleanup partially complete. Deleted 0 retrieval(s) and 0 orphaned retrieval collection(s).',
        deletedRetrievals: 0,
        deletedOrphanedRetrievalCollections: 0,
        complete: false
      })
    })

    expect(consoleMock).toHaveBeenCalledWith('Stopped retrieval cleanup early to avoid timeout after 0 batch(es), 0 row(s) deleted')
    expect(consoleMock).toHaveBeenCalledWith('Stopped orphaned retrieval collection cleanup early to avoid timeout after 0 batch(es), 0 row(s) deleted')
    expect(consoleMock).toHaveBeenCalledWith('Cleanup stopped before finishing; remaining rows will be removed on the next scheduled run')
  })

  test('stops between batches when the Lambda is close to timing out', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()

    // Enough time for the first batch only
    const context = {
      getRemainingTimeInMillis: vi.fn()
        .mockReturnValueOnce(60000)
        .mockReturnValue(5000)
    }

    respondInOrder([1000])

    const result = await cleanupOldRetrievals({}, context)

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(1)
    expect(queries[0].sql).toEqual(retrievalsDeleteSql)

    expect(JSON.parse(result.body)).toEqual({
      message: 'Cleanup partially complete. Deleted 1000 retrieval(s) and 0 orphaned retrieval collection(s).',
      deletedRetrievals: 1000,
      deletedOrphanedRetrievalCollections: 0,
      complete: false
    })

    expect(consoleMock).toHaveBeenCalledWith('Stopped retrieval cleanup early to avoid timeout after 1 batch(es), 1000 row(s) deleted')
  })

  test('keeps going while more than the safety margin remains', async () => {
    vi.spyOn(console, 'log').mockImplementation()

    const context = {
      getRemainingTimeInMillis: vi.fn().mockReturnValue(10001)
    }

    respondInOrder([1000, 10, 0])

    const result = await cleanupOldRetrievals({}, context)

    expect(dbTracker.queries.queries).toHaveLength(3)
    expect(JSON.parse(result.body)).toMatchObject({
      deletedRetrievals: 1010,
      complete: true
    })
  })

  test('correctly handles database errors and logs them', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()
    const dbError = new Error('Database connection failed')

    dbTracker.on('query', (query) => {
      query.reject(dbError)
    })

    const result = await cleanupOldRetrievals({}, createContext())

    expect(result.statusCode).toEqual(500)

    // Knex prefixes the error message with the failing SQL
    const body = JSON.parse(result.body)
    expect(body.message).toEqual('Error cleaning up old retrievals')
    expect(body.error).toContain('Database connection failed')

    const { queries } = dbTracker.queries

    expect(queries).toHaveLength(1)
    expect(queries[0].sql).toEqual(retrievalsDeleteSql)
    expect(queries[0].bindings).toEqual([expectedDate, 1000])

    expect(consoleMock).toHaveBeenCalledWith('Error cleaning up old retrievals:', dbError)
  })

  test('returns a 500 and stops when a later batch fails', async () => {
    const consoleMock = vi.spyOn(console, 'log').mockImplementation()
    const dbError = new Error('Lock timeout')

    dbTracker.on('query', (query, step) => {
      if (step === 1) {
        query.response(1000)
      } else {
        query.reject(dbError)
      }
    })

    const result = await cleanupOldRetrievals({}, createContext())

    expect(result.statusCode).toEqual(500)
    expect(JSON.parse(result.body).error).toContain('Lock timeout')

    // The orphaned collections cleanup never runs
    expect(dbTracker.queries.queries).toHaveLength(2)
    expect(dbTracker.queries.queries[1].sql).toEqual(retrievalsDeleteSql)

    expect(consoleMock).toHaveBeenCalledWith('Deleted 1000 retrieval row(s) in batch 1 (running total: 1000)')
    expect(consoleMock).toHaveBeenCalledWith('Error cleaning up old retrievals:', dbError)
  })
})

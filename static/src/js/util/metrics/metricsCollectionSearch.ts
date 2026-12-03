const { dataLayer = [] } = window

/**
 * Pushes a collectionSearch event to the dataLayer
 * @param initialQuery - Indicates if this is the first query
 * @param query - The query parameters used for the collection search
 * @param changedParams - A comma-separated string of the parameters that changed
 */
export const metricsCollectionSearch = ({
  changedParams,
  initialQuery,
  query,
  searchMode
}: {
  changedParams: string
  initialQuery: boolean,
  query: Record<string, unknown>,
  searchMode: string
}) => {
  const { pathname } = window.location
  const isHomePage = pathname === '/'

  const metricsObject = {
    event: 'collectionSearch',
    searchMode: isHomePage ? searchMode : 'traditional',
    pathname,
    initialQuery,
    changedParams,
    ...query // Send each key-value pair in the query as separate properties
  }

  dataLayer.push(metricsObject)
}

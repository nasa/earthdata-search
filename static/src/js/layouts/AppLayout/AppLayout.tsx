import React from 'react'
import { Outlet } from 'react-router'

// @ts-expect-error The file does not have types
import EdlTokenLoader from '../../components/EdlTokenLoader/EdlTokenLoader'
// @ts-expect-error The file does not have types
import ErrorBanner from '../../components/ErrorBanner/ErrorBanner'
// @ts-expect-error The file does not have types
import Footer from '../../components/Footer/Footer'
// @ts-expect-error The file does not have types
import HistoryContainer from '../../containers/HistoryContainer/HistoryContainer'
// @ts-expect-error The file does not have types
import MetricsContainer from '../../containers/MetricsContainer/MetricsContainer'
// @ts-expect-error The file does not have types
import PortalContainer from '../../containers/PortalContainer/PortalContainer'
// @ts-expect-error The file does not have types
import SecondaryToolbar from '../../components/SecondaryToolbar/SecondaryToolbar'
// @ts-expect-error The file does not have types
import UrlQueryContainer from '../../containers/UrlQueryContainer/UrlQueryContainer'
// @ts-expect-error The file does not have types
import WrappingContainer from '../../containers/WrappingContainer/WrappingContainer'
import UserLoader from '../../components/UserLoader/UserLoader'
import NlpSearchUnavailableBanner from '../../components/NlpSearchUnavailableBanner/NlpSearchUnavailableBanner'
import NlpStatusLoader from '../../components/NlpStatusLoader/NlpStatusLoader'

const AppLayout = () => (
  <>
    <PortalContainer />
    <HistoryContainer />
    <MetricsContainer />
    <ErrorBanner />
    <NlpSearchUnavailableBanner />
    <EdlTokenLoader>
      <UserLoader>
        <NlpStatusLoader>
          <UrlQueryContainer>
            <WrappingContainer>
              <SecondaryToolbar />
              <Outlet />
            </WrappingContainer>
            <Footer />
          </UrlQueryContainer>
        </NlpStatusLoader>
      </UserLoader>
    </EdlTokenLoader>
  </>
)

export default AppLayout

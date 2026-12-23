import {Table, Tbody, Text, Thead, Tr, useDisclosure} from '@chakra-ui/react'
import React from 'react'
import {useTranslation} from 'react-i18next'
import {useQueryClient} from 'react-query'
import Layout from '../../../shared/components/layout'
import {
  PageHeader,
  PageCloseButton,
} from '../../../screens/oracles/ads/components'
import {
  Page,
  PageTitle,
  RoundedTh,
  Tooltip,
} from '../../../shared/components/components'
import {AdsIcon, InfoIcon} from '../../../shared/components/icons'
import {
  EmptyState,
  ErrorState,
  LoadingRows,
} from '../../../shared/components/states'
import {calculateTotalAdScore} from '../../../screens/oracles/ads/utils'
import {useProtoProfileDecoder} from '../../../screens/oracles/ads/use-profile-coding'
import {
  useApprovedBurntCoins,
  useBurntCoins,
} from '../../../screens/oracles/ads/use-rotating-ads'
import {AdOfferListItem} from '../../../screens/oracles/ads/offer-list-item'
import {BurnDrawer} from '../../../screens/oracles/ads/burn-drawer'

export default function AdOfferList() {
  const {t} = useTranslation()

  const queryClient = useQueryClient()

  // The approved offers are read after all of them: until then (or if that first read fails) they stay idle.
  const allOffers = useBurntCoins()
  const approvedOffers = useApprovedBurntCoins()
  const {data: burntCoins, status: burntCoinsStatus} = approvedOffers

  const failedRead = [allOffers, approvedOffers].find(
    ({status}) => status === 'error'
  )

  const {decodeAdTarget} = useProtoProfileDecoder()

  const orderedBurntCoins = React.useMemo(
    () =>
      (burntCoins ?? [])
        .map((burn) => ({
          ...burn,
          totalScore: calculateTotalAdScore({
            target: decodeAdTarget(burn?.target),
            burnAmount: burn?.amount,
          }),
        }))
        .sort((a, b) => b.totalScore - a.totalScore),
    [burntCoins, decodeAdTarget]
  )

  const isFetched = burntCoinsStatus === 'success'

  const isEmpty = isFetched && burntCoins.length === 0

  const [selectedAd, setSelectedAd] = React.useState({})

  const burnDisclosure = useDisclosure()
  const {onOpen: onOpenBurnDisclosure, onClose: onCloseBurnDisclosure} =
    burnDisclosure

  const handlePreviewBurn = React.useCallback(
    (ad) => {
      setSelectedAd(ad)
      onOpenBurnDisclosure()
    },
    [onOpenBurnDisclosure]
  )

  const handleBurn = React.useCallback(() => {
    onCloseBurnDisclosure()
    queryClient.invalidateQueries(['bcn_burntCoins', []])
  }, [onCloseBurnDisclosure, queryClient])

  return (
    <Layout skipBanner>
      <Page>
        <PageHeader>
          <PageTitle mb={0}>{t('All offers')}</PageTitle>
          <PageCloseButton href="/oracles/ads/list" />
        </PageHeader>

        <Table>
          <Thead>
            <Tr>
              <RoundedTh isLeft>{t('Ad')}</RoundedTh>
              <RoundedTh>{t('Website')}</RoundedTh>
              <RoundedTh>
                <Text w="24">
                  {t('Targeting coefficient')}{' '}
                  <Tooltip
                    label={t(
                      'Targeting coefficient increases total score if targeting parameters are set'
                    )}
                  >
                    <InfoIcon cursor="help" flex={1} />
                  </Tooltip>
                </Text>
              </RoundedTh>
              <RoundedTh>{t('Burn', {context: 'amount'})}</RoundedTh>
              <RoundedTh>
                <Text w="14">
                  {t('Total score')}{' '}
                  <Tooltip label={t('Total score = Burn * Coefficient')}>
                    <InfoIcon cursor="help" />
                  </Tooltip>
                </Text>
              </RoundedTh>
              <RoundedTh isRight />
            </Tr>
          </Thead>
          <Tbody>
            {isFetched &&
              orderedBurntCoins.map((burn) => (
                <AdOfferListItem
                  key={burn.key}
                  burn={burn}
                  onBurn={handlePreviewBurn}
                />
              ))}
          </Tbody>
        </Table>

        {!isFetched && !failedRead && <LoadingRows mt="2" />}

        {failedRead && (
          <ErrorState
            title={t('The offers could not be read from your node.')}
            error={failedRead.error}
            isRetrying={failedRead.isFetching}
            onRetry={() => failedRead.refetch()}
          />
        )}

        {isEmpty && <EmptyState icon={AdsIcon} title={t('No active offers')} />}

        <BurnDrawer ad={selectedAd} onBurn={handleBurn} {...burnDisclosure} />
      </Page>
    </Layout>
  )
}

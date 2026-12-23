import React from 'react'
import {Flex, HStack, useDisclosure, Button} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useRouter} from 'next/router'
import NextLink from 'next/link'
import {useQueryClient} from 'react-query'
import {
  AdList,
  EmptyAdList,
  AdStatNumber,
  LoadingAdList,
} from '../../../screens/oracles/ads/components'
import {OraclesSectionHeader} from '../../../screens/oracles/section-header'
import Layout from '../../../shared/components/layout'
import {AdStatus} from '../../../screens/oracles/ads/types'
import {copyAdAsDraft} from '../../../screens/oracles/ads/drafts'
import {RemoveAdDialog} from '../../../screens/oracles/ads/remove-ad-dialog'
import {
  FilterButton,
  FilterButtonList,
  Page,
  Skeleton,
  VDivider,
} from '../../../shared/components/components'
import {PlusSolidIcon, RefreshIcon} from '../../../shared/components/icons'
import {useClosableToast, useFailToast} from '../../../shared/hooks/use-toast'
import {dexieDb} from '../../../shared/utils/dexieDb'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {useBalance, useCoinbase} from '../../../shared/hooks/use-node-query'
import {
  usePersistedAds,
  useProfileAds,
} from '../../../screens/oracles/ads/use-saved-ads'
import {BlockAdStat} from '../../../screens/oracles/ads/stats'
import {AdPreview} from '../../../screens/oracles/ads/preview'
import {AdListItem} from '../../../screens/oracles/ads/list-item'
import {ReviewAdDrawer} from '../../../screens/oracles/ads/review-drawer'
import {PublishAdDrawer} from '../../../screens/oracles/ads/publish-drawer'
import {BurnDrawer} from '../../../screens/oracles/ads/burn-drawer'

export default function AdListPage() {
  const {t} = useTranslation()

  const formatDna = useFormatDna()

  const reviewDisclosure = useDisclosure()
  const publishDisclosure = useDisclosure()
  const burnDisclosure = useDisclosure()

  const coinbase = useCoinbase()

  const balance = useBalance(coinbase)

  const [filter, setFilter] = React.useState(() =>
    typeof window === 'undefined'
      ? AdStatus.Approved
      : localStorage?.getItem('adListFilter') ?? AdStatus.Approved
  )

  React.useEffect(() => {
    localStorage.setItem('adListFilter', filter)
  }, [filter])

  const {
    data: profileAds,
    refetch: refetchProfileAds,
    status: profileAdsStatus,
  } = useProfileAds()

  const {
    data: persistedAds,
    refetch: refetchPersistedAds,
    status: persistedAdsStatus,
  } = usePersistedAds()

  const loadingStatus =
    profileAdsStatus === 'loading' || persistedAdsStatus === 'loading'
      ? 'loading'
      : 'done'

  const ads = [
    ...profileAds,
    ...(persistedAds?.filter(
      (a) => profileAds.findIndex((b) => a?.cid === b?.cid) < 0
    ) ?? []),
  ].filter((ad) => ad?.status === filter)

  const [selectedAd, setSelectedAd] = React.useState({})

  const refetchAds = React.useCallback(() => {
    refetchProfileAds()
    refetchPersistedAds()
  }, [refetchPersistedAds, refetchProfileAds])

  const {toast, close: closeToast} = useClosableToast()
  const failToast = useFailToast()

  const {onClose: onClosePublishDisclosure} = publishDisclosure

  const handlePublish = React.useCallback(async () => {
    try {
      await dexieDb.table('ads').update(selectedAd.id, {
        status: AdStatus.Published,
      })

      refetchAds()

      toast({
        title: t('Ad campaign is successfully created'),
        actionContent: t(`View 'Campaigns'`),
        onAction: () => {
          setFilter(AdStatus.Published)
          closeToast()
        },
      })
    } catch {
      console.error('Error updating persisted ads', {id: selectedAd?.id})
    } finally {
      onClosePublishDisclosure()
    }
  }, [closeToast, onClosePublishDisclosure, refetchAds, selectedAd, t, toast])

  const {onClose: onCloseReviewDisclosure} = reviewDisclosure

  const handleStartVoting = React.useCallback(
    async ({cid, contract}) => {
      try {
        await dexieDb.table('ads').update(selectedAd.id, {
          status: AdStatus.Reviewing,
          cid,
          contract,
        })

        refetchAds()

        toast({
          title: t('Ad has been sent to oracles review'),
          actionContent: t(`View 'On review'`),
          onAction: () => {
            setFilter(AdStatus.Reviewing)
            closeToast()
          },
        })
      } catch (e) {
        console.error(e)
        console.error('Error updating persisted ads', {
          id: selectedAd?.id,
        })
      } finally {
        onCloseReviewDisclosure()
      }
    },
    [closeToast, onCloseReviewDisclosure, refetchAds, selectedAd, t, toast]
  )

  const queryClient = useQueryClient()

  const {onClose: onCloseBurnDisclosure} = burnDisclosure

  const handleBurn = React.useCallback(() => {
    onCloseBurnDisclosure()
    queryClient.invalidateQueries(['bcn_burntCoins', []])
  }, [onCloseBurnDisclosure, queryClient])

  const {query, replace, push} = useRouter()

  React.useEffect(() => {
    if (query.from === 'new' && query.save) {
      toast({
        title: t('Ad has been saved to drafts'),
        actionContent: t(`View 'Drafts'`),
        onAction: () => {
          setFilter(AdStatus.Draft)
          closeToast()
          replace('/oracles/ads/list')
        },
      })
    }
  }, [closeToast, query, replace, t, toast])

  const handleDeployContract = React.useCallback(
    ({cid, contract}) => {
      dexieDb.table('ads').update(selectedAd?.id, {
        cid,
        contract,
        author: coinbase,
        status: AdStatus.Reviewing,
      })
      refetchPersistedAds()
    },
    [coinbase, refetchPersistedAds, selectedAd]
  )

  // This computer's copies of an ad: by its id, or (an ad read from the profile) by its content and voting.
  const removeStoredAd = React.useCallback(async (ad) => {
    if (ad.id) {
      await dexieDb.table('ads').delete(ad.id)
    } else {
      await dexieDb
        .table('ads')
        .filter((x) => x.cid === ad.cid && x.contract === ad.contract)
        .delete()
    }
  }, [])

  const removeAdDisclosure = useDisclosure()

  const handleRemoveAd = React.useCallback(
    async (ad) => {
      // A campaign is in the profile: it goes once the profile changes (RemoveAdDialog), else it comes back.
      if (ad.status === AdStatus.Published) {
        setSelectedAd(ad)
        removeAdDisclosure.onOpen()
        return
      }
      try {
        await removeStoredAd(ad)
      } catch {
        console.error({ad}, 'failed to delete ad')
        failToast(t('The ad could not be deleted'))
      } finally {
        refetchPersistedAds()
      }
    },
    [failToast, refetchPersistedAds, removeAdDisclosure, removeStoredAd, t]
  )

  const handleAdRemovedFromProfile = React.useCallback(
    async (ad) => {
      await removeStoredAd(ad).catch(() => {})
      refetchAds()
    },
    [refetchAds, removeStoredAd]
  )

  const handleEditAsDraft = React.useCallback(
    async (ad) => {
      try {
        const id = await copyAdAsDraft(ad.id, coinbase)
        push(`/oracles/ads/edit?id=${id}`)
      } catch (error) {
        failToast(error?.message)
      }
    },
    [coinbase, failToast, push]
  )

  const previewAdDisclosure = useDisclosure()

  React.useEffect(() => {
    if (query.filter) {
      setFilter(query.filter)
      replace('/oracles/ads/list')
    }
  }, [query, replace])

  return (
    <Layout>
      <Page pt={[4, 6]}>
        <OraclesSectionHeader />

        <HStack spacing={20} pb="2" pt="1">
          <BlockAdStat label={t('My balance')} w="2xs">
            <AdStatNumber fontSize="lg" lineHeight="5" isTruncated>
              <Skeleton isLoaded={Boolean(balance)}>
                {formatDna(balance)}
              </Skeleton>
            </AdStatNumber>
          </BlockAdStat>
        </HStack>

        <FilterButtonList value={filter} onChange={setFilter} w="full" mt={4}>
          <Flex
            align="center"
            justify="space-between"
            wrap="wrap"
            gap="2"
            w="full"
          >
            <Flex align="center" wrap="wrap" gap="2">
              <FilterButton value={AdStatus.Published}>
                {t('Campaigns')}
              </FilterButton>
              <VDivider />
              <FilterButton value={AdStatus.Draft}>{t('Drafts')}</FilterButton>
              <FilterButton value={AdStatus.Reviewing}>
                {t('On review')}
              </FilterButton>
              <FilterButton value={AdStatus.Approved}>
                {t('Approved')}
              </FilterButton>
              <FilterButton value={AdStatus.Rejected}>
                {t('Rejected')}
              </FilterButton>
            </Flex>

            <HStack spacing={1} align="center">
              <Button
                variant="ghost"
                colorScheme="blue"
                leftIcon={<RefreshIcon boxSize="5" />}
                px="1"
                onClick={refetchAds}
              >
                {t('Refresh')}
              </Button>
              <VDivider />
              <NextLink href="/oracles/ads/new">
                <Button
                  variant="ghost"
                  colorScheme="blue"
                  leftIcon={<PlusSolidIcon boxSize="5" />}
                  px="1"
                >
                  {t('New ad')}
                </Button>
              </NextLink>
            </HStack>
          </Flex>
        </FilterButtonList>

        {loadingStatus === 'done' && ads.length > 0 && (
          <AdList spacing={4} w="full" my="8">
            {ads.map((ad) => (
              <AdListItem
                key={`${ad.cid}!!${ad.id}!!${ad.target}`}
                ad={ad}
                onReview={() => {
                  setSelectedAd(ad)
                  reviewDisclosure.onOpen()
                }}
                onPublish={() => {
                  setSelectedAd(ad)
                  publishDisclosure.onOpen()
                }}
                onBurn={() => {
                  setSelectedAd(ad)
                  burnDisclosure.onOpen()
                }}
                onRemove={handleRemoveAd}
                onEditAsDraft={handleEditAsDraft}
                onPreview={() => {
                  setSelectedAd(ad)
                  previewAdDisclosure.onOpen()
                }}
              />
            ))}
          </AdList>
        )}

        {loadingStatus === 'loading' && <LoadingAdList />}

        {loadingStatus === 'done' && ads.length === 0 && (
          <EmptyAdList>
            {filter === AdStatus.Published
              ? t(`You haven't created any campaigns yet`)
              : t('No corresponding ads')}
          </EmptyAdList>
        )}

        <ReviewAdDrawer
          ad={selectedAd}
          onDeployContract={handleDeployContract}
          onStartVoting={handleStartVoting}
          {...reviewDisclosure}
        />

        <PublishAdDrawer
          ad={selectedAd}
          onPublish={handlePublish}
          {...publishDisclosure}
        />

        <BurnDrawer ad={selectedAd} onBurn={handleBurn} {...burnDisclosure} />

        <RemoveAdDialog
          ad={selectedAd}
          isOpen={removeAdDisclosure.isOpen}
          onClose={removeAdDisclosure.onClose}
          onDone={handleAdRemovedFromProfile}
          onError={(error) => failToast(error?.message)}
        />

        <AdPreview ad={selectedAd} {...previewAdDisclosure} />
      </Page>
    </Layout>
  )
}

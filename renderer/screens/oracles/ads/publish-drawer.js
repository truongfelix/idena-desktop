/* eslint-disable react/prop-types */
import React from 'react'
import {Stack, Text, Box, Heading, useBoolean} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  DrawerBody,
  DrawerFooter,
  DrawerHeader,
  ExternalLink,
  FillCenter,
  HDivider,
} from '../../../shared/components/components'
import {AdsIcon} from '../../../shared/components/icons'
import {useFailToast} from '../../../shared/hooks/use-toast'
import {AdImage} from './components'
import {PrimaryButton} from '../../../shared/components/button'
import {AdTarget} from '../../../shared/models/adKey'
import {useIdentity} from '../../../shared/providers/identity-context'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {useBalance} from '../../../shared/hooks/use-node-query'
import {adImageThumbSrc} from './ad-content'
import {useCompetingAds} from './use-rotating-ads'
import {usePublishAd} from './use-send-ad'
import {InlineAdStatGroup, InlineAdStat, SmallInlineAdStat} from './stats'
import {AdDrawer} from './drawer'

export function PublishAdDrawer({ad, onPublish, ...props}) {
  const {t} = useTranslation()

  const formatDna = useFormatDna()

  const failToast = useFailToast()

  const [{address}] = useIdentity()

  const balance = useBalance(address)

  const [isPending, {on: setIsPendingOn, off: setIsPendingOff}] = useBoolean()

  const {submit} = usePublishAd({
    onBeforeSubmit: setIsPendingOn,
    onMined: React.useCallback(() => {
      onPublish()
      setIsPendingOff()
    }, [onPublish, setIsPendingOff]),
    onError: React.useCallback(
      (error) => {
        failToast(error)
        setIsPendingOff()
      },
      [failToast, setIsPendingOff]
    ),
  })

  const competingAds = useCompetingAds(ad.cid, new AdTarget(ad))

  const competitorCount = competingAds?.length
  const maxCompetitor = competingAds?.sort((a, b) => b.amount - a.amount)[0]

  return (
    <AdDrawer isMining={isPending} {...props}>
      <DrawerHeader>
        <Stack spacing={4}>
          <FillCenter
            alignSelf="flex-start"
            bg="blue.012"
            w={12}
            minH={12}
            rounded="xl"
          >
            <AdsIcon boxSize={6} color="blue.500" />
          </FillCenter>
          <Heading fontSize="lg" fontWeight={500}>
            {t('Create ad campaign')}
          </Heading>
        </Stack>
      </DrawerHeader>
      <DrawerBody overflowY="auto" mx={-6} mb={10}>
        <Stack spacing="6" color="brandGray.500" fontSize="md" p={6} pt={0}>
          <Stack spacing="3">
            <Text>
              {t(
                'Your ad campaign is about to be created for the audience with the following target parameters:',
                {nsSeparator: '|'}
              )}
            </Text>
          </Stack>

          <Stack spacing="6" bg="gray.50" p={6} rounded="lg">
            <Stack isInline spacing={5} align="flex-start">
              <AdImage src={adImageThumbSrc(ad)} w="10" />
              <Box>
                <Text fontWeight={500}>{ad.title}</Text>
                <ExternalLink href={ad.url} maxW="48" noOfLines={1}>
                  {ad.url}
                </ExternalLink>
              </Box>
            </Stack>
            <Stack spacing={3}>
              <HDivider />
              <InlineAdStatGroup labelWidth="24">
                <InlineAdStat
                  label={t('Competitors')}
                  value={String(competitorCount)}
                />
                <InlineAdStat
                  label={t('Max bid')}
                  value={maxCompetitor ? formatDna(maxCompetitor.amount) : '--'}
                />
              </InlineAdStatGroup>
              <HDivider />
              <InlineAdStatGroup labelWidth="20">
                <SmallInlineAdStat label={t('Language')} value={ad.language} />
                <SmallInlineAdStat label={t('Min stake')} value={ad.stake} />
                <SmallInlineAdStat label={t('Min age')} value={ad.age} />
                <SmallInlineAdStat label={t('OS')} value={ad.os} />
              </InlineAdStatGroup>
            </Stack>
          </Stack>
        </Stack>
      </DrawerBody>
      <DrawerFooter>
        <PrimaryButton
          isLoading={isPending}
          loadingText={t('Creating...')}
          onClick={() => {
            if (balance > 0) {
              submit(ad)
            } else {
              failToast(t('Insufficient funds to start campaign'))
            }
          }}
        >
          {t('Create')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

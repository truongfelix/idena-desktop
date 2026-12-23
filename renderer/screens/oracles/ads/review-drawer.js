/* eslint-disable react/prop-types */
import React from 'react'
import {
  Stack,
  Text,
  Box,
  Heading,
  Center,
  FormControl,
  useBoolean,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useQuery} from 'react-query'
import {
  DrawerBody,
  DrawerFooter,
  DrawerHeader,
  ExternalLink,
  FormLabel,
  HDivider,
  Tooltip,
  DrawerFormHelper,
} from '../../../shared/components/components'
import {OracleIcon} from '../../../shared/components/icons'
import {useFailToast} from '../../../shared/hooks/use-toast'
import {AdImage} from './components'
import {PrimaryButton} from '../../../shared/components/button'
import {callRpc} from '../../../shared/utils/utils'
import {dexieDb} from '../../../shared/utils/dexieDb'
import {
  compressAdPictures,
  estimateReviewFees,
  reviewAdHex,
} from './review-fees'
import {DnaInput} from '../votings/number-inputs'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {useBalance, useCoinbase} from '../../../shared/hooks/use-node-query'
import {adImageThumbSrc, validateAd} from './ad-content'
import {useProtoProfileEncoder} from './use-profile-coding'
import {
  useReviewAd,
  useDeployContractAmount,
  useStartAdVotingAmount,
} from './use-send-ad'
import {InlineAdStatGroup, SmallInlineAdStat} from './stats'
import {AdDrawer} from './drawer'

export function ReviewAdDrawer({
  ad,
  onDeployContract,
  onStartVoting,
  ...props
}) {
  const {t} = useTranslation()

  const coinbase = useCoinbase()

  const balance = useBalance(coinbase)

  const failToast = useFailToast()

  const [isPending, {on: setIsPendingOn, off: setIsPendingOff}] = useBoolean()

  // One review at a time, from the click on: reading the ad and compressing its images come before the
  // mutation, and a second click there deployed a second review contract (another stake).
  const isSubmittingRef = React.useRef(false)
  const releaseSubmit = React.useCallback(() => {
    isSubmittingRef.current = false
    setIsPendingOff()
  }, [setIsPendingOff])

  const [rewardsFund, setRewardsFund] = React.useState(100)

  const {submit, start, deployed} = useReviewAd({
    rewardsFund,
    onBeforeSubmit: setIsPendingOn,
    onDeployContract,
    onStartVoting: React.useCallback(
      (data) => {
        onStartVoting(data)
        releaseSubmit()
      },
      [onStartVoting, releaseSubmit]
    ),
    onError: React.useCallback(
      (error) => {
        failToast(error)
        releaseSubmit()
      },
      [failToast, releaseSubmit]
    ),
  })

  const {data: deployAmount} = useDeployContractAmount()

  const {data: startAmount} = useStartAdVotingAmount()

  const formatDna = useFormatDna({maximumFractionDigits: 5})

  const {encodeAd} = useProtoProfileEncoder()

  // The ad whose review contract `submit` deployed: the drawer stays mounted from one ad to the next.
  const [deployedAdId, setDeployedAdId] = React.useState()
  const deployedHere = deployedAdId === ad.id ? deployed : undefined

  // The ad's review contract exists but its voting did not start (here, or before): Send only starts it.
  const startOnly = ad.reviewNotStarted || Boolean(deployedHere)

  // Storing the ad and deploying its contract, estimated on the pictures and voting Send would use.
  const {data: networkFees, isError: networkFeesUnknown} = useQuery(
    ['adReviewFees', ad.id, ad.title, deployAmount],
    async () => {
      const stored = await dexieDb.table('ads').get(ad.id)
      const pictures = await compressAdPictures(stored)
      return estimateReviewFees(
        (method, params) => callRpc(method, ...params),
        {
          from: coinbase,
          adHex: reviewAdHex({...ad, ...pictures}, encodeAd),
          title: ad.title,
          stake: deployAmount,
        }
      )
    },
    {
      enabled:
        Boolean(props.isOpen && ad.id && coinbase && deployAmount) &&
        !startOnly,
      retry: false,
      staleTime: 60 * 1000,
    }
  )

  return (
    <AdDrawer
      isMining={isPending}
      closeOnOverlayClick={!isPending}
      closeOnEsc={!isPending}
      isCloseable={!isPending}
      {...props}
    >
      <DrawerHeader>
        <Stack spacing={4}>
          <Center
            alignSelf="flex-start"
            bg="blue.012"
            w={12}
            minH={12}
            rounded="xl"
          >
            <OracleIcon boxSize={6} color="blue.500" />
          </Center>
          <Heading color="gray.500" fontSize="lg" fontWeight={500}>
            {t('Send to Oracle Voting')}
          </Heading>
        </Stack>
      </DrawerHeader>
      <DrawerBody overflowY="auto" mx={-6}>
        <Stack spacing={6} color="gray.500" fontSize="md" p={6} pt={0}>
          <Stack spacing={3}>
            <Text>
              {t(`Please keep in mind that you will not be able to edit the banner
              after it has been submitted for verification`)}
            </Text>
            {startOnly && (
              <Text fontWeight={500}>
                {t(
                  'The review contract of this ad is deployed, but its voting did not start. Send starts it.'
                )}
              </Text>
            )}
          </Stack>
          <Stack spacing={6} bg="gray.50" p={6} rounded="lg">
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
              <InlineAdStatGroup labelWidth="20">
                <SmallInlineAdStat label={t('Language')} value={ad.language} />
                <SmallInlineAdStat label={t('Min stake')} value={ad.stake} />
                <SmallInlineAdStat label={t('Min age')} value={ad.age} />
                <SmallInlineAdStat label={t('OS')} value={ad.os} />
              </InlineAdStatGroup>
            </Stack>
          </Stack>
          <form
            id="reviewForm"
            onSubmit={async (e) => {
              e.preventDefault()

              if (isSubmittingRef.current) return
              isSubmittingRef.current = true
              setIsPendingOn()

              // The contract is deployed (its stake paid) but its voting did not start: start it, nothing else.
              if (startOnly) {
                if (!startAmount) {
                  releaseSubmit()
                } else if (balance > startAmount + rewardsFund) {
                  start(deployedHere ?? ad)
                } else {
                  releaseSubmit()
                  failToast(
                    t(
                      `Insufficient funds to start reviewing ad. Please deposit at least {{missingAmount}}.`,
                      {
                        missingAmount: formatDna(
                          Math.abs(balance - startAmount - rewardsFund)
                        ),
                      }
                    )
                  )
                }
                return
              }

              const {thumb, media} = await dexieDb.table('ads').get(ad.id)

              const errors = validateAd({...ad, thumb, media})

              if (Object.values(errors).some(Boolean)) {
                releaseSubmit()
                failToast({
                  title: t('Unable to send invalid ad'),
                  description: t(`Please check {{fields}} fields`, {
                    fields: Object.entries(errors)
                      .filter(([, v]) => Boolean(v))
                      .map(([k]) => k)
                      .join(', '),
                  }),
                })
                return
              }

              if (deployAmount && startAmount) {
                const requiredAmount = deployAmount + startAmount + rewardsFund

                if (balance > requiredAmount) {
                  try {
                    setDeployedAdId(ad.id)
                    submit({
                      ...ad,
                      ...(await compressAdPictures({thumb, media})),
                    })
                  } catch (error) {
                    releaseSubmit()
                    failToast({
                      title: t('Error compressing images'),
                      description: error?.message,
                    })
                  }
                } else {
                  releaseSubmit()
                  failToast(
                    t(
                      `Insufficient funds to start reviewing ad. Please deposit at least {{missingAmount}}.`,
                      {
                        missingAmount: formatDna(
                          Math.abs(balance - requiredAmount)
                        ),
                      }
                    )
                  )
                }
              } else {
                // The stake or the deposit is not known yet: nothing sent, try again.
                releaseSubmit()
              }
            }}
          >
            <Stack spacing={4}>
              <FormControl>
                <FormLabel mb={2}>
                  <Tooltip
                    label={t(
                      'The total review fee that will be spent on reviewing your ad by the Oracles. The higher the fee, the faster the Oracles will review your ad.'
                    )}
                    placement="top"
                    zIndex="tooltip"
                  >
                    <Text
                      borderBottom="dotted 1px"
                      borderBottomColor="muted"
                      cursor="help"
                      as="span"
                    >
                      {t('Review fee')}
                    </Text>
                  </Tooltip>
                </FormLabel>
                <DnaInput
                  value={rewardsFund}
                  onChange={(e) => setRewardsFund(Number(e.target.value))}
                />
                <DrawerFormHelper
                  mt={4}
                  label={t('Refundable deposit')}
                  value={formatDna(startAmount)}
                />
                {startOnly ? (
                  <DrawerFormHelper
                    label={t('Stake')}
                    value={t('Paid, in the review contract')}
                  />
                ) : (
                  <DrawerFormHelper
                    label={t('Stake')}
                    value={formatDna(deployAmount)}
                  />
                )}
                {!startOnly && (
                  <DrawerFormHelper
                    label={t('Network fees')}
                    value={
                      // eslint-disable-next-line no-nested-ternary
                      networkFees
                        ? t('about {{fee}}', {
                            fee: formatDna(Number(networkFees.total)),
                          })
                        : networkFeesUnknown
                        ? t('Not estimated')
                        : t('Estimating…')
                    }
                  />
                )}
                <DrawerFormHelper
                  mt={6}
                  label={t('Total amount')}
                  value={formatDna(
                    (startOnly
                      ? 0
                      : deployAmount + Number(networkFees?.total ?? 0)) +
                      startAmount +
                      rewardsFund
                  )}
                />
              </FormControl>
              <Text color="muted" fontSize="sm">
                {t(
                  'The deposit comes back when the voting ends, whether the ad is approved or rejected. Half of the stake comes back when the voting is terminated, which anyone can do on its page some days after the review; the other half is burned.'
                )}{' '}
                {t(
                  'The network fees store the ad and deploy its voting; starting the voting costs a small fee more.'
                )}
              </Text>
            </Stack>
          </form>
        </Stack>
      </DrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="reviewForm"
          isLoading={isPending}
          loadingText={t('Mining...')}
        >
          {t('Send')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

/* eslint-disable react/prop-types */
import NextLink from 'next/link'
import {
  Flex,
  HStack,
  Stack,
  Text,
  MenuItem,
  Box,
  MenuDivider,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Menu, TextLink, VDivider} from '../../../shared/components/components'
import {
  DeleteIcon,
  EditIcon,
  EyeIcon,
  OracleIcon,
} from '../../../shared/components/icons'
import {AdImage} from './components'
import {SecondaryButton} from '../../../shared/components/button'
import {AdRotationStatus, AdStatus} from './types'
import {viewVotingHref} from '../votings/utils'
import {AdTarget} from '../../../shared/models/adKey'
import {AdBurnKey} from '../../../shared/models/adBurnKey'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {adImageThumbSrc} from './ad-content'
import {useCompetingAds, useBurntCoins} from './use-rotating-ads'
import {
  InlineAdStatGroup,
  InlineAdStat,
  SmallInlineAdStat,
  AdOverlayStatus,
  AdStatusText,
} from './stats'

export function AdListItem({
  ad,
  onReview,
  onPublish,
  onBurn,
  onRemove,
  onPreview,
  onEditAsDraft,
}) {
  const {id, cid, title, language, age, os, stake, status, contract} = ad

  const {t} = useTranslation()

  const formatDna = useFormatDna()

  const target = new AdTarget({language, age, os, stake})

  const competingAds = useCompetingAds(cid, target)

  const competitorCount = competingAds?.length
  const maxCompetitor = competingAds?.sort((a, b) => b.amount - a.amount)[0]

  const {data: burntCoins} = useBurntCoins()

  const orderedBurntCoins =
    burntCoins
      ?.sort((a, b) => b.amount - a.amount)
      .map((burn) => ({...burn, ...AdBurnKey.fromHex(burn?.key)})) ?? []

  const burnIndex = orderedBurntCoins.findIndex(
    (burn) => burn.cid === cid && burn.target === target.toHex()
  )
  const burnAmount = orderedBurntCoins[burnIndex]

  const rotationStatus =
    burnIndex > -1 ? AdRotationStatus.Showing : AdRotationStatus.NotShowing

  const eitherStatus = (...statuses) => statuses.includes(status)

  return (
    <HStack key={id} spacing="5" align="flex-start">
      <Stack spacing="2" w="60px" flexShrink={0}>
        <Box position="relative">
          <AdImage src={adImageThumbSrc(ad)} />
          {status === AdStatus.Published && (
            <AdOverlayStatus status={rotationStatus} />
          )}
        </Box>
        {status === AdStatus.Published && (
          <AdStatusText status={rotationStatus} />
        )}
      </Stack>
      <Stack spacing="5" w="full">
        <Flex justify="space-between">
          <Stack spacing="1">
            {eitherStatus(
              AdStatus.Reviewing,
              AdStatus.Approved,
              AdStatus.Published,
              AdStatus.Rejected
            ) ? (
              <Text
                color="gray.500"
                fontSize="mdx"
                fontWeight={500}
                lineHeight="shorter"
              >
                {title}
              </Text>
            ) : (
              <TextLink
                href={`/oracles/ads/edit?id=${id}`}
                color="gray.500"
                fontSize="mdx"
                fontWeight={500}
                lineHeight="shorter"
                _hover={{color: 'muted'}}
              >
                {title}
              </TextLink>
            )}
            <Text color="muted">{ad.desc}</Text>
          </Stack>

          <Stack isInline align="center">
            <Box>
              <Menu>
                <MenuItem
                  icon={<EyeIcon boxSize={5} color="blue.500" />}
                  onClick={onPreview}
                >
                  {t('Preview')}
                </MenuItem>

                {status === AdStatus.Draft && !ad.reviewNotStarted && (
                  <NextLink href={`/oracles/ads/edit?id=${id}`} passHref>
                    <MenuItem icon={<EditIcon boxSize={5} color="blue.500" />}>
                      {t('Edit')}
                    </MenuItem>
                  </NextLink>
                )}

                {/* Its review's content and voting stay with it: the changes go to a new draft. */}
                {status === AdStatus.Rejected && id && (
                  <MenuItem
                    icon={<EditIcon boxSize={5} color="blue.500" />}
                    onClick={() => onEditAsDraft?.(ad)}
                  >
                    {t('Edit as a new draft')}
                  </MenuItem>
                )}

                {/* Its stake and deposit come back from the voting's page (finish, terminate). */}
                {contract &&
                  eitherStatus(AdStatus.Approved, AdStatus.Published) && (
                    <NextLink href={viewVotingHref(contract)} passHref>
                      <MenuItem
                        icon={<OracleIcon boxSize={5} color="blue.500" />}
                      >
                        {t('View voting')}
                      </MenuItem>
                    </NextLink>
                  )}

                <MenuDivider />

                <MenuItem
                  icon={<DeleteIcon boxSize={5} />}
                  color="red.text"
                  onClick={() => {
                    // eslint-disable-next-line no-unused-expressions
                    onRemove?.(ad)
                  }}
                >
                  {t('Delete')}
                </MenuItem>
              </Menu>
            </Box>

            {status === AdStatus.Published && (
              <SecondaryButton onClick={onBurn}>{t('Burn')}</SecondaryButton>
            )}

            {status === AdStatus.Approved && (
              <SecondaryButton onClick={onPublish}>
                {t('Create campaign')}
              </SecondaryButton>
            )}

            {status === AdStatus.Draft && (
              <SecondaryButton onClick={onReview}>
                {ad.reviewNotStarted ? t('Start review') : t('Review')}
              </SecondaryButton>
            )}

            {eitherStatus(AdStatus.Reviewing, AdStatus.Rejected) && (
              <NextLink href={viewVotingHref(contract)}>
                <SecondaryButton>{t('View voting')}</SecondaryButton>
              </NextLink>
            )}
          </Stack>
        </Flex>

        <HStack
          align="flex-start"
          spacing={4}
          bg="gray.50"
          px="4"
          py="3"
          mt="5"
          rounded="md"
        >
          <HStack flex={1} alignSelf="center">
            <InlineAdStatGroup spacing="1.5" labelWidth="16" flex={1}>
              <InlineAdStat label={t('Language')} value={language} />
              <InlineAdStat label={t('Min stake')} value={stake} />
            </InlineAdStatGroup>
            <InlineAdStatGroup spacing="1.5" labelWidth="14" flex={1}>
              <InlineAdStat label={t('Min age')} value={age} />
              <InlineAdStat label={t('OS')} value={os} />
            </InlineAdStatGroup>
          </HStack>

          <VDivider minH={68} h="full" />

          <Stack flex={1} justify="center">
            {status === AdStatus.Published && (
              <InlineAdStatGroup spacing="2" labelWidth="28" flex={1}>
                <SmallInlineAdStat
                  label={t('Burnt, last 24 hours')}
                  value={burnAmount ? formatDna(burnAmount.amount) : '--'}
                  flex={0}
                />
                <SmallInlineAdStat
                  label={t('Competitors')}
                  value={String(competitorCount)}
                  flex={0}
                />
                <SmallInlineAdStat
                  label={t('Max bid')}
                  value={maxCompetitor ? formatDna(maxCompetitor.amount) : '--'}
                />
              </InlineAdStatGroup>
            )}
          </Stack>
        </HStack>
      </Stack>
    </HStack>
  )
}

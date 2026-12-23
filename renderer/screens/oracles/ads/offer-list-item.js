/* eslint-disable react/prop-types */
import React from 'react'
import {HStack, Stack, Text, Button, Tr, Td, Link} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Avatar, Skeleton, Tooltip} from '../../../shared/components/components'
import {ChevronRightIcon} from '../../../shared/components/icons'
import {AdImage} from './components'
import {SecondaryButton} from '../../../shared/components/button'
import {calculateTargetScore, calculateTotalAdScore} from './utils'
import {pick} from '../../../shared/utils/utils'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {useCoinbase} from '../../../shared/hooks/use-node-query'
import {adImageThumbSrc} from './ad-content'
import {useProtoProfileDecoder} from './use-profile-coding'
import {useIpfsAd} from './use-saved-ads'
import {AdOfferTargetingTooltip} from './offer-targeting-tooltip'

export function AdOfferListItem({
  burn: {cid, target, address, amount},
  onBurn,
}) {
  const {t} = useTranslation()

  const {decodeAd, decodeAdTarget} = useProtoProfileDecoder()

  const {
    data: ad,
    isLoading,
    isError,
  } = useIpfsAd(cid, {
    select: (data) => ({
      ...decodeAd(data),
      ...decodeAdTarget(target),
      cid,
      author: address,
    }),
  })

  const formatDna = useFormatDna()

  const targetValues = React.useMemo(
    () => Object.values(pick(ad ?? {}, ['language', 'os', 'age', 'stake'])),
    [ad]
  )

  const coinbase = useCoinbase()

  const isSelfAuthor = ad?.author === coinbase

  if (isLoading || isError) {
    return (
      <Tr fontWeight={500}>
        <Td colSpan={6} px={0}>
          <Skeleton h="10" />
        </Td>
      </Tr>
    )
  }

  return (
    <Tr fontWeight={500}>
      <Td borderColor="gray.300">
        <HStack>
          <AdImage src={adImageThumbSrc(ad)} boxSize="10" />
          <Stack spacing="1.5">
            <Text lineHeight={4} maxW="60" noOfLines={2}>
              {ad.title}
            </Text>
            <HStack spacing={1}>
              <Avatar
                address={ad.author}
                boxSize="4"
                borderWidth={1}
                borderColor="gray.016"
                borderRadius={['mobile', 'sm']}
              />
              <Text
                color="muted"
                fontSize="sm"
                fontWeight={500}
                lineHeight="shorter"
                w="32"
                noOfLines={1}
              >
                {ad.author}
              </Text>
            </HStack>
          </Stack>
        </HStack>
      </Td>
      <Td borderColor="gray.300">
        <Link
          href="#"
          color="blue.500"
          maxW="44"
          noOfLines={2}
          onClick={() => {
            global.openExternal(ad.url)
          }}
        >
          {ad.url}
        </Link>
      </Td>
      <Td borderColor="gray.300">
        {targetValues.some(Boolean) ? (
          <Stack spacing="1">
            <Text>{calculateTargetScore(ad)}</Text>
            <HStack align="baseline" spacing="1">
              <Text>{t('Set')}</Text>
              <Tooltip
                label={<AdOfferTargetingTooltip ad={ad} />}
                placement="right-start"
                arrowSize={8}
                offset={[-8, 6]}
              >
                <Button
                  variant="link"
                  rightIcon={<ChevronRightIcon />}
                  iconSpacing="0"
                  color="blue.500"
                  _hover={{
                    textDecoration: 'none',
                  }}
                >
                  {t('{{count}} targets', {
                    count: targetValues.filter(Boolean).length,
                  })}
                </Button>
              </Tooltip>
            </HStack>
          </Stack>
        ) : (
          <Stack spacing="1">
            <Text>{calculateTargetScore(ad)}</Text>
            <Tooltip
              label={<AdOfferTargetingTooltip ad={ad} />}
              placement="right-start"
              arrowSize={8}
              offset={[-8, 6]}
            >
              <Button
                variant="link"
                rightIcon={<ChevronRightIcon />}
                iconSpacing="0"
                color="blue.500"
                w="fit-content"
                _hover={{
                  textDecoration: 'none',
                }}
              >
                {t('Not set')}
              </Button>
            </Tooltip>
          </Stack>
        )}
      </Td>
      <Td borderColor="gray.300">{formatDna(amount)}</Td>
      <Td borderColor="gray.300">
        {calculateTotalAdScore({
          target: decodeAdTarget(target),
          burnAmount: amount,
        })}
      </Td>
      <Td borderColor="gray.300">
        {isSelfAuthor ? (
          <SecondaryButton
            onClick={() => {
              onBurn(ad)
            }}
          >
            {t('Burn')}
          </SecondaryButton>
        ) : null}
      </Td>
    </Tr>
  )
}

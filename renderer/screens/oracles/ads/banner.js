/* eslint-disable react/prop-types */
import React from 'react'
import NextLink from 'next/link'
import {
  Flex,
  HStack,
  Stack,
  Text,
  MenuItem,
  useDisclosure,
  useInterval,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  Avatar,
  Menu,
  Skeleton,
  VDivider,
} from '../../../shared/components/components'
import {PicIcon} from '../../../shared/components/icons'
import {AdImage} from './components'
import {
  bannerItems,
  DEV_NOTE,
  DevNoteBannerContent,
  DevNoteDialog,
} from './dev-note'
import {useRotatingAds} from './use-rotating-ads'

/** How long each item of the banner shows, in seconds (as on the phone app). */
const BANNER_ROTATION_SECONDS = 10

/** The banner on top of the pages: the approved ads for this identity in turn, then the developer's note. */
export function AdBanner() {
  const {t} = useTranslation()

  const ads = useRotatingAds()

  const items = bannerItems(ads)

  const [index, setIndex] = React.useState(0)

  useInterval(
    () => setIndex((current) => (current + 1) % items.length),
    items.length > 1 ? BANNER_ROTATION_SECONDS * 1000 : null
  )

  const item = items[index % items.length]

  const activeAd = item === DEV_NOTE ? null : item

  const devNoteDisclosure = useDisclosure()

  return (
    <Flex
      align="center"
      justify="space-between"
      borderBottomWidth={1}
      borderBottomColor="gray.300"
      p="2"
      pr="4"
      h="14"
    >
      {activeAd ? (
        <AdBannerContent ad={activeAd} />
      ) : (
        <DevNoteBannerContent onOpen={devNoteDisclosure.onOpen} />
      )}
      <DevNoteDialog {...devNoteDisclosure} />
      <HStack spacing="10">
        {activeAd && (
          <AdBannerAuthor ad={activeAd} display={['none', 'flex']} />
        )}
        <Menu zIndex="popover">
          <NextLink href="/oracles/ads/offers">
            <MenuItem icon={<PicIcon boxSize={5} color="blue.500" />}>
              {t('View all offers')}
            </MenuItem>
          </NextLink>
        </Menu>
      </HStack>
    </Flex>
  )
}

export function AdBannerContent({ad}) {
  return (
    <HStack
      as="button"
      type="button"
      textAlign="start"
      rounded="md"
      _focus={{outline: 0}}
      _focusVisible={{boxShadow: 'outline'}}
      spacing={2}
      cursor="pointer"
      onClick={() => {
        global.openExternal(ad?.url)
      }}
    >
      <AdImage src={ad?.thumb} w="10" />
      <Stack spacing="0.5" fontWeight={500} maxW={['2xs', 'lg']}>
        <Text lineHeight="4" noOfLines={1}>
          {ad?.title}
        </Text>
        <Text fontSize="sm" color="muted" lineHeight={4} isTruncated>
          {ad?.desc}
        </Text>
      </Stack>
    </HStack>
  )
}

export function AdBannerAuthor({ad, ...props}) {
  const {t} = useTranslation()

  return (
    <HStack spacing="4" {...props}>
      <VDivider h="9" />
      <Stack spacing="0.5" fontWeight={500}>
        <Text>{t('Sponsored by')}</Text>
        <HStack spacing="1">
          <Avatar
            address={ad?.author}
            boxSize="4"
            borderWidth={1}
            borderColor="gray.016"
            rounded="sm"
          />
          <Skeleton isLoaded={Boolean(ad?.author)}>
            <Text color="muted" fontSize="sm" w="24" lineHeight="4" isTruncated>
              {ad?.author}
            </Text>
          </Skeleton>
        </HStack>
      </Stack>
    </HStack>
  )
}

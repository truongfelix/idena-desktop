import {Box, Flex, HStack} from '@chakra-ui/react'
import NextLink from 'next/link'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {CountBadge} from '../../shared/components/count-badge'
import {useVotingNotification} from '../../shared/providers/voting-notification-context'

/** The title of the Oracles section: its two lists, votings and ads (which votings review), the open one marked. */
export function OraclesSectionHeader() {
  const {t} = useTranslation()

  const [{todoCount}] = useVotingNotification()

  return (
    <HStack as="nav" aria-label={t('Oracles')} spacing="8" mb="4">
      <SectionLink href="/oracles/list">
        {t('Oracle voting')}
        {todoCount > 0 && (
          <CountBadge ml="2">{todoCount > 10 ? '10+' : todoCount}</CountBadge>
        )}
      </SectionLink>
      <SectionLink href="/oracles/ads/list">{t('Ads')}</SectionLink>
    </HStack>
  )
}

// eslint-disable-next-line react/prop-types
function SectionLink({href, children}) {
  const isOpen = useRouter().pathname === href

  return (
    <Box as={isOpen ? 'h1' : 'div'}>
      <NextLink href={href} passHref>
        <Flex
          as="a"
          align="center"
          aria-current={isOpen ? 'page' : undefined}
          borderBottomWidth="2px"
          borderBottomColor={isOpen ? 'blue.500' : 'transparent'}
          color={isOpen ? 'gray.500' : 'muted'}
          fontSize="xl"
          fontWeight={500}
          py="2"
          _hover={{color: 'gray.500'}}
          _focus={{outline: 0}}
          _focusVisible={{boxShadow: 'outline'}}
        >
          {children}
        </Flex>
      </NextLink>
    </Box>
  )
}

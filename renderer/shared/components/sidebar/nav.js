/* eslint-disable react/prop-types */
import NextLink from 'next/link'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Flex,
  Stack,
  Text,
  LinkOverlay,
  LinkBox,
  Icon,
} from '@chakra-ui/react'
import {isNavItemActive} from '../../utils/nav'
import {useVotingNotification} from '../../providers/voting-notification-context'
import {socialNewsCount} from '../../../screens/social/news-count'
import {useSocial} from '../../../screens/social/provider'
import {useAgentsState} from '../../../screens/agents/menu-state'
import {usePendingActions} from '../../../screens/agents/pending-api'
import {
  AgentIcon,
  CommunityIcon,
  ContactsIcon,
  GalleryIcon,
  OracleIcon,
  ProfileIcon,
  SettingsIcon,
  WalletIcon,
} from '../icons'
import {CountBadge} from '../count-badge'

export function Navbar() {
  const {t} = useTranslation()

  const [{todoCount}] = useVotingNotification()
  const socialNews = socialNewsCount(useSocial() || {})
  const toApprove = (usePendingActions() || []).length
  const agents = useAgentsState(toApprove)

  return (
    <Nav>
      <NavItem href="/home" icon={ProfileIcon}>
        {t('My Idena')}
      </NavItem>
      <NavItem href="/wallets" icon={WalletIcon}>
        {t('Wallets')}
      </NavItem>
      <NavItem href="/flips/list" icon={GalleryIcon}>
        {t('Flips')}
      </NavItem>
      <NavItem href="/contacts" icon={ContactsIcon}>
        {t('Contacts')}
      </NavItem>
      <NavItem href="/social" icon={CommunityIcon}>
        {socialNews > 0 ? (
          <Flex flex={1} align="center" justify="space-between">
            <Text as="span">{t('Social')}</Text>
            <CountBadge>{socialNews > 99 ? '99+' : socialNews}</CountBadge>
          </Flex>
        ) : (
          t('Social')
        )}
      </NavItem>
      <NavItem href="/agents" icon={AgentIcon}>
        <Flex flex={1} align="center" justify="space-between">
          <Flex as="span" align="center" gap={2}>
            <Text as="span">{t('Agents')}</Text>
            {agents.dot && (
              <Box
                as="span"
                w={2}
                h={2}
                borderRadius="full"
                bg={agents.dot === 'waiting' ? 'orange.500' : 'green.500'}
                title={
                  agents.dot === 'waiting'
                    ? t('An agent waits for you')
                    : t('An agent is on')
                }
              />
            )}
          </Flex>
          {toApprove > 0 && (
            <CountBadge aria-label={t('To approve')}>
              {toApprove > 99 ? '99+' : toApprove}
            </CountBadge>
          )}
        </Flex>
      </NavItem>
      <NavItem href="/oracles/list" icon={OracleIcon} display>
        {todoCount > 0 ? (
          <Flex flex={1} align="center" justify="space-between">
            <Text as="span">{t('Oracles')}</Text>
            <CountBadge>{todoCount > 10 ? '10+' : todoCount}</CountBadge>
          </Flex>
        ) : (
          t('Oracles')
        )}
      </NavItem>
      <NavItem href="/settings/general" icon={SettingsIcon}>
        {t('Settings')}
      </NavItem>
    </Nav>
  )
}

function Nav(props) {
  return <Flex direction="column" w="full" {...props} />
}

function NavItem({href, icon, children}) {
  const {pathname} = useRouter()
  const isActive = isNavItemActive(pathname, href)

  return (
    <LinkBox
      as={Stack}
      direction="row"
      spacing="2"
      alignItems="center"
      bg={isActive ? 'xblack.016' : 'transparent'}
      borderRadius="md"
      color={isActive ? 'white' : 'xwhite.085'}
      fontWeight={500}
      minH={8}
      px={2}
      _hover={{bg: isActive ? 'xblack.016' : 'gray.10', color: 'white'}}
      _active={{
        bg: 'xblack.016',
      }}
      _focus={{outline: 'none'}}
    >
      <Icon as={icon} boxSize="5" />
      {/* The overlay is the link itself, so the whole item opens the page, not only its text. */}
      <LinkOverlay as={NextLink} href={href} display="block" w="full">
        {children}
      </LinkOverlay>
    </LinkBox>
  )
}

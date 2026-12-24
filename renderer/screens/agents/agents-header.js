/* eslint-disable react/prop-types */
import * as React from 'react'
import {Box, HStack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {PageTitle} from '../../shared/components/components'
import {CountBadge} from '../../shared/components/count-badge'
import {SettingsNavLink} from '../settings/components'

/** The top of the Agents section: its title and its two tabs, with how many actions wait in To approve. */
export function AgentsHeader({toApprove}) {
  const {t} = useTranslation()
  return (
    <Box>
      <PageTitle mb={3}>{t('Agents')}</PageTitle>
      <HStack>
        <SettingsNavLink href="/agents">{t('Your agents')}</SettingsNavLink>
        <SettingsNavLink href="/agents/approve">
          <Text as="span">{t('To approve')}</Text>
          {toApprove > 0 && <CountBadge ml={2}>{toApprove}</CountBadge>}
        </SettingsNavLink>
      </HStack>
    </Box>
  )
}

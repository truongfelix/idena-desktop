/* eslint-disable react/prop-types */
import {
  Stat,
  StatLabel,
  StatNumber,
  Stack,
  Badge,
  Heading,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Avatar} from '../../shared/components/components'
import {ContactsIcon} from '../../shared/components/icons'
import {dummyAddress} from '../../shared/utils/utils'
import {EmptyState} from '../../shared/components/states'

export function ContactAvatar({address = dummyAddress, ...props}) {
  return (
    <Avatar
      address={address}
      bg="surface"
      borderColor="brandGray.016"
      borderWidth={1}
      {...props}
    />
  )
}

export function ContactStat({label, value}) {
  return (
    <Stack as={Stat} spacing="1/2" pt={2} pb={3}>
      <StatLabel color="muted" fontSize="md">
        {label}
      </StatLabel>
      <StatNumber
        color="brandGray.500"
        fontSize="md"
        fontWeight={500}
        wordBreak="break-all"
      >
        {value}
      </StatNumber>
    </Stack>
  )
}

export function ContactCardBadge(props) {
  return (
    <Badge
      borderRadius="lg"
      fontWeight={500}
      px={2}
      py={1}
      alignSelf="start"
      textTransform="initial"
      {...props}
    />
  )
}

/** The card's place while no contact is chosen: how to choose one, or what a contact is while there is none. */
export function NoContactDataPlaceholder({hasContacts}) {
  const {t} = useTranslation()
  return hasContacts ? (
    <EmptyState
      icon={ContactsIcon}
      title={t('No contact selected')}
      description={t('Choose a contact in the list to see their status.')}
    />
  ) : (
    <EmptyState
      icon={ContactsIcon}
      title={t('No contacts yet')}
      description={t(
        'The people you invite to Idena show here, with their status and age.'
      )}
    />
  )
}

export function ContactDrawerHeader({address, name, children = name}) {
  return (
    <Stack spacing={4} align="center">
      <ContactAvatar address={address} w={20} h={20} borderRadius={20} />
      <Heading
        fontSize="lg"
        fontWeight={500}
        color="brandGray.500"
        wordBreak="break-all"
      >
        {children}
      </Heading>
    </Stack>
  )
}

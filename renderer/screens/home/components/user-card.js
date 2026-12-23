/* eslint-disable react/prop-types */
import React from 'react'
import {
  Stack,
  Heading,
  Stat,
  StatLabel,
  StatNumber,
  Text,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Tooltip} from '../../../shared/components/components'
import {useProfile} from '../../social/profile-hooks'
import {memberStatus} from '../../social/vouching'
import {ProfilePicture} from '../../social/components/profile-public'

export function UserInlineCard({
  identity: {address, state},
  children,
  ...props
}) {
  const {t} = useTranslation()
  // A vouched member reads "Vouched" (B-316), from its profile in the profiles contract.
  const {data: profile} = useProfile(address)
  // The picture and name claimed in the profiles contract, while the profile is in good standing (B-317).
  const name = profile?.inStanding && profile.name ? `@${profile.name}` : null
  return (
    <Stack isInline spacing={6} align="center" {...props}>
      <ProfilePicture
        address={address}
        profile={profile}
        boxSize={20}
        rounded="lg"
        bg="surface"
        borderWidth={1}
        borderColor="gray.016"
      />
      <Stack spacing="1.5" w="full">
        <Stack spacing={1}>
          {name && (
            <Text fontSize="lg" fontWeight={500} lineHeight="short">
              {name}
            </Text>
          )}
          <Heading as="h2" fontSize="lg" fontWeight={500} lineHeight="short">
            {t(memberStatus(state, profile))}
          </Heading>
          <Heading
            as="h3"
            fontSize="mdx"
            fontWeight="normal"
            color="muted"
            lineHeight="shorter"
          >
            {address}
          </Heading>
        </Stack>
        {children}
      </Stack>
    </Stack>
  )
}

export function UserStatList({title, children, ...props}) {
  return (
    <Stack spacing="4" {...props}>
      <Heading as="h4" fontSize="lg" fontWeight={500}>
        {title}
      </Heading>
      <Stack spacing="4" bg="gray.50" px="10" py="8" rounded="lg">
        {children}
      </Stack>
    </Stack>
  )
}

export function SimpleUserStat({label, value, ...props}) {
  return (
    <UserStat {...props}>
      <UserStatLabel>{label}</UserStatLabel>
      <UserStatValue>{value}</UserStatValue>
    </UserStat>
  )
}

export function AnnotatedUserStat({label, value, tooltip}) {
  return (
    <UserStat>
      <Stack spacing="1">
        <UserStatLabelTooltip label={tooltip}>
          <UserStatLabel
            color="muted"
            fontWeight={500}
            lineHeight="19px"
            borderBottom="dotted 1px"
            borderBottomColor="muted"
            cursor="help"
          >
            {label}
          </UserStatLabel>
        </UserStatLabelTooltip>
        {value && <UserStatValue>{value}</UserStatValue>}
      </Stack>
    </UserStat>
  )
}

export function UserStat(props) {
  return <Stat as={Stack} spacing="1" {...props} />
}

// eslint-disable-next-line react/display-name
export const UserStatLabel = React.forwardRef((props, ref) => (
  <StatLabel
    ref={ref}
    color="muted"
    alignSelf="flex-start"
    fontSize="md"
    lineHeight="5"
    {...props}
  />
))

export function UserStatValue(props) {
  return <StatNumber fontSize="md" fontWeight={500} lineHeight="5" {...props} />
}

export function UserStatLabelTooltip(props) {
  return <Tooltip placement="top" zIndex="tooltip" {...props} />
}

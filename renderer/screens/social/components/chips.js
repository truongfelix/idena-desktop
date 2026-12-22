/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {Box, Button} from '@chakra-ui/react'
import {useSocial} from '../provider'
import {person} from '../people'
import {CheckIcon} from './icons'

/** A chip as the phone's FilterChip: selected or not. */
export function Chip({isSelected, onClick, children, ...props}) {
  return (
    <Button
      size="sm"
      h={8}
      px={3}
      rounded="md"
      borderWidth={1}
      borderColor={isSelected ? 'blue.500' : 'gray.100'}
      bg={isSelected ? 'blue.012' : 'transparent'}
      color={isSelected ? 'blue.500' : 'brandGray.500'}
      fontWeight={500}
      _hover={{bg: isSelected ? 'blue.012' : 'gray.50'}}
      _active={{bg: 'gray.50'}}
      // The ring shows for the keyboard only, not after a click.
      _focus={{boxShadow: 'none'}}
      _focusVisible={{boxShadow: 'outline'}}
      onClick={onClick}
      {...props}
    >
      {isSelected && <CheckIcon boxSize={4} mr={1} />}
      {children}
    </Button>
  )
}

/**
 * Follow in a narrow place: once `isFollowing`, a check takes the place of its text, so that the chip keeps its width
 * and nothing beside or under it moves.
 */
export function SmallFollowChip({isFollowing, onClick}) {
  const {t} = useTranslation()
  const label = isFollowing ? t('Following') : t('Follow')
  return (
    <Chip
      position="relative"
      flexShrink={0}
      aria-label={label}
      title={label}
      {...(isFollowing
        ? {borderColor: 'blue.500', bg: 'blue.012', color: 'blue.500'}
        : {})}
      onClick={onClick}
    >
      <Box as="span" visibility={isFollowing ? 'hidden' : undefined}>
        {t('Follow')}
      </Box>
      {isFollowing && (
        <CheckIcon
          boxSize={4}
          position="absolute"
          top="calc(50% - 8px)"
          left="calc(50% - 8px)"
        />
      )}
    </Chip>
  )
}

/** The Follow chip of an address: "Follow", or "Following" once selected. */
export function FollowChip({address}) {
  const {t} = useTranslation()
  const {people, setPerson} = useSocial()
  const current = people[address] || person(address)
  return (
    <Chip
      isSelected={current.following}
      onClick={(e) => {
        e.stopPropagation()
        setPerson({...current, following: !current.following})
      }}
    >
      {current.following ? t('Following') : t('Follow')}
    </Chip>
  )
}

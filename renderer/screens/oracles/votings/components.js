/* eslint-disable react/prop-types */
import React from 'react'
import {
  Flex,
  Stack,
  Badge,
  Radio,
  Text,
  Box,
  Skeleton,
  useTheme,
  Button,
  Stat,
  StatLabel,
  StatNumber,
  HStack,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {HDivider, Avatar} from '../../../shared/components/components'
import {ArrowUpIcon, TickIcon} from '../../../shared/components/icons'
import {VotingStatus} from '../../../shared/types'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {useShownName} from '../../social/components/profile-public'
import {shortAddress} from '../../social/people'

export function VotingBadge(props) {
  return (
    <Badge
      display="inline-flex"
      alignItems="center"
      borderRadius="xl"
      fontSize="sm"
      fontWeight={500}
      textTransform="capitalize"
      h={6}
      px={3}
      {...props}
    />
  )
}

export function VotingCardSkeleton(props) {
  return (
    <Box {...props}>
      <Stack isInline spacing={2} align="center" mb={3}>
        <VotingSkeleton h={6} w={16} />
        <VotingSkeleton h={6} />
      </Stack>
      <Stack spacing={2} mb={4}>
        <VotingSkeleton h={6} />
        <VotingSkeleton h={16} />
      </Stack>
      <Stack isInline spacing={2} align="center" mb={6}>
        <VotingSkeleton borderRadius="full" h={5} w={5} />
        <VotingSkeleton h={5} />
      </Stack>
      <Flex justify="space-between" align="center">
        <VotingSkeleton h={8} w={20} />
        <VotingSkeleton h={8} w={64} />
      </Flex>
      <HDivider mt={6} mb={0} />
    </Box>
  )
}

export function VotingSkeleton(props) {
  const {colors} = useTheme()
  return (
    <FullSkeleton
      startColor={colors.gray[50]}
      endColor={colors.gray[300]}
      {...props}
    />
  )
}

function FullSkeleton(props) {
  return <Skeleton w="full" {...props} />
}

export const VotingOption = React.forwardRef(
  ({value, annotation, children = value, ...props}, ref) => (
    <Flex
      align="center"
      justify="space-between"
      border="1px"
      borderColor="gray.300"
      borderRadius="md"
      px={3}
      py={2}
    >
      <Radio
        ref={ref}
        value={value}
        title={children.length > 50 ? children : ''}
        borderColor="gray.100"
        {...props}
      >
        <Text
          title={children.length > 50 ? children : ''}
          maxW="xs"
          isTruncated
        >
          {children}
        </Text>
      </Radio>
      <Text color="muted" fontSize="sm">
        {annotation}
      </Text>
    </Flex>
  )
)
VotingOption.displayName = 'VotingOption'

export function ScrollToTop({scrollableRef, ...props}) {
  const [opacity, setOpacity] = React.useState(0)
  const lastOpacity = React.useRef(Number.EPSILON)

  const scrollableElement = scrollableRef.current

  React.useEffect(() => {
    const handleScroll = (e) => {
      const prevOpacity = lastOpacity.current
      const nextOpacity = Math.min(
        Math.round((e.target.scrollTop / 2000) * 100),
        100
      )

      if (Math.abs(nextOpacity - prevOpacity) > 10) {
        setOpacity(nextOpacity < 11 ? 0 : nextOpacity / 100)
        lastOpacity.current = nextOpacity
      }
    }

    if (scrollableElement) {
      scrollableElement.addEventListener('scroll', handleScroll)
      return () => {
        scrollableElement.removeEventListener('scroll', handleScroll)
      }
    }
  }, [scrollableElement])

  return (
    <Button
      variant="unstyled"
      display="inline-flex"
      alignItems="center"
      justifyContent="center"
      position="fixed"
      bottom={4}
      right={4}
      borderRadius="lg"
      boxShadow="md"
      h={8}
      minH={8}
      minW={8}
      p={4}
      py={0}
      opacity={opacity}
      leftIcon={<ArrowUpIcon boxSize="5" />}
      _focus={{
        boxShadow: 'md',
      }}
      onClick={() => {
        scrollableElement.scrollTo({top: 0, left: 0, behavior: 'smooth'})
      }}
      {...props}
    />
  )
}

export function VotingStatusBadge({status, ...props}) {
  const colors = (() => {
    switch (status?.toLowerCase()) {
      case VotingStatus.Pending:
        return {
          bg: 'purple.020',
          color: 'purple.text',
        }
      case VotingStatus.Open:
        return {
          bg: 'green.020',
          color: 'green.text',
        }
      case VotingStatus.Voted:
        return {
          bg: 'blue.020',
          color: 'blue.500',
        }
      case VotingStatus.Deploying:
      case VotingStatus.Funding:
      case VotingStatus.Starting:
        return {
          bg: 'orange.020',
          color: 'orange.text',
        }
      case VotingStatus.Counting:
        return {
          bg: 'red.020',
          color: 'red.text',
        }
      case VotingStatus.CanBeProlonged:
        return {
          bg: 'orange.010',
          color: 'orange.text',
        }
      case VotingStatus.Archived:
        return {
          bg: 'gray.300',
          color: 'muted',
        }
      default:
    }
  })()

  return <VotingBadge {...colors} {...props} />
}

export function AsideStat({label, value, ...props}) {
  return (
    <Stat {...props}>
      <StatLabel color="muted" fontSize="md">
        {label}
      </StatLabel>
      <StatNumber fontSize="base" fontWeight={500}>
        {value}
      </StatNumber>
    </Stat>
  )
}

/** "Author": the robot and the name shown for `address` (else its short address), "(you)" for one's own. */
export function VotingAuthor({address, ...props}) {
  const {t} = useTranslation()
  const {address: me} = useIdentityState()
  const name = useShownName(address)
  if (!address) return null
  const own = String(address).toLowerCase() === String(me).toLowerCase()
  return (
    <AsideStat
      label={t('Author')}
      value={
        <HStack spacing={2} as="span">
          <Avatar address={address} w={5} h={5} />
          <Text as="span" title={address}>
            {name || shortAddress(address)}
            {own && ` ${t('(you)')}`}
          </Text>
        </HStack>
      }
      {...props}
    />
  )
}

export const VotingFilter = React.forwardRef(
  ({value, isChecked, children, ...props}, ref) => (
    <VotingStatusBadge
      ref={ref}
      as="button"
      type="button"
      value={value}
      aria-pressed={Boolean(isChecked)}
      _focus={{outline: 0}}
      _focusVisible={{boxShadow: 'outline'}}
      pl={isChecked ? 1 : 3}
      {...props}
    >
      <Stack isInline spacing={1}>
        {isChecked && <TickIcon boxSize="4" animation="0.3s both zoomIn" />}
        <Text>{children}</Text>
      </Stack>
      {/* eslint-disable-next-line react/no-unknown-property */}
      <style jsx global>{`
        @keyframes zoomIn {
          from {
            opacity: 0;
            transform: scale3d(0.7, 0.7, 0.7);
          }

          50% {
            opacity: 1;
          }
        }
      `}</style>
    </VotingStatusBadge>
  )
)

VotingFilter.displayName = 'VotingFilter'

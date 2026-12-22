/* eslint-disable react/prop-types */
import React from 'react'
import {
  Box,
  Button,
  Center,
  Collapse,
  Icon,
  Stack,
  Text,
  useDisclosure,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {SecondaryButton} from './button'
import {Skeleton} from './components'

/** A page or a list with nothing in it: its icon, what is missing, what it is for and (`children`) what to do. */
export function EmptyState({icon, title, description, children, ...props}) {
  return (
    <Center flex={1} w="full" py={12} {...props}>
      <Stack spacing={4} align="center" maxW="sm" textAlign="center">
        {icon && (
          <Center boxSize="16" rounded="full" bg="gray.50" aria-hidden>
            <Icon as={icon} boxSize="8" color="muted" />
          </Center>
        )}
        <Stack spacing={1}>
          <Text fontSize="mdx" fontWeight={500}>
            {title}
          </Text>
          {description && <Text color="muted">{description}</Text>}
        </Stack>
        {children && <Box>{children}</Box>}
      </Stack>
    </Center>
  )
}

/** What the node or a site answered, word for word, behind a "Details" button: for a report, not for reading first. */
export function ErrorDetails({error, ...props}) {
  const {t} = useTranslation()
  const {isOpen, onToggle, getDisclosureProps} = useDisclosure()

  const message = typeof error === 'string' ? error : error?.message
  if (!message) return null

  return (
    <Box {...props}>
      <Button
        variant="link"
        color="muted"
        fontSize="sm"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        {t('Details')}
      </Button>
      <Collapse in={isOpen} {...getDisclosureProps()}>
        <Text
          color="muted"
          fontFamily="mono"
          fontSize="sm"
          wordBreak="break-word"
          userSelect="text"
          pt={1}
        >
          {message}
        </Text>
      </Collapse>
    </Box>
  )
}

/** A read that failed: `title` says it in plain words, `onRetry` offers another try, `error` is behind "Details". */
export function ErrorState({
  title,
  description,
  error,
  onRetry,
  isRetrying,
  ...props
}) {
  const {t} = useTranslation()
  return (
    <Center flex={1} w="full" py={12} role="alert" {...props}>
      <Stack spacing={4} align="center" maxW="sm" textAlign="center">
        <Stack spacing={1}>
          <Text fontSize="mdx" fontWeight={500}>
            {title}
          </Text>
          {description && <Text color="muted">{description}</Text>}
        </Stack>
        {onRetry && (
          <SecondaryButton
            isLoading={isRetrying}
            loadingText={t('Loading')}
            onClick={onRetry}
          >
            {t('Try again')}
          </SecondaryButton>
        )}
        <ErrorDetails error={error} />
      </Stack>
    </Center>
  )
}

/** The bars shown while a list is read. */
export function LoadingRows({count = 5, h = 10, ...props}) {
  const {t} = useTranslation()
  return (
    <Stack
      spacing={2}
      w="full"
      role="status"
      aria-label={t('Loading')}
      {...props}
    >
      {Array.from({length: count}).map((_, idx) => (
        <Skeleton key={idx} h={h} borderRadius="md" />
      ))}
    </Stack>
  )
}

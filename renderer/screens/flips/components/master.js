/* eslint-disable react/prop-types */
import {Text, Box, Flex, Stack, Heading, CloseButton} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Step} from '../types'
import {SecondaryButton} from '../../../shared/components/button'
import {PageTitle} from '../../../shared/components/components'
import {OkIcon} from '../../../shared/components/icons'

export function FlipPageTitle({onClose, ...props}) {
  return (
    <Flex align="center" alignSelf="stretch" justify="space-between" my={6}>
      <PageTitle mb={0} {...props} />
      <CloseButton onClick={onClose} />
    </Flex>
  )
}

export function FlipMaster({children}) {
  return children
}

export function FlipMasterNavbar(props) {
  return (
    <Stack
      isInline
      align="center"
      alignSelf="stretch"
      spacing={8}
      bg="gray.50"
      minH={12}
      fontWeight={500}
      mx={-20}
      mb={6}
      px={20}
      {...props}
    />
  )
}

export function FlipMasterNavbarItem({step, ...props}) {
  return (
    <Stack role="group" isInline spacing={2} align="center" {...props}>
      <FlipMasterNavbarItemIcon step={step} />
      <FlipMasterNavbarItemText step={step} {...props} />
    </Stack>
  )
}

function FlipMasterNavbarItemIcon({step, ...props}) {
  return (
    <Box
      as={Flex}
      justifyContent="center"
      alignItems="center"
      bg={
        // eslint-disable-next-line no-nested-ternary
        step === Step.Active
          ? 'brandBlue.10'
          : step === Step.Completed
          ? 'blue.solid'
          : 'transparent'
      }
      border="2px"
      borderColor={step === Step.Next ? '#d2d4d9' : 'brandBlue.500'}
      color="white"
      rounded="full"
      w={4}
      h={4}
      transition="all 0.2s ease"
      {...props}
    >
      <OkIcon
        boxSize="3"
        opacity={step === Step.Completed ? 1 : 0}
        transition="all 0.2s ease"
      />
    </Box>
  )
}

export function FlipMasterNavbarItemText({step, ...props}) {
  let color = 'brand.gray'

  switch (step) {
    case Step.Completed:
    case Step.Active:
      color = 'brand.gray'
      break
    default:
      color = 'muted'
      break
  }

  return <Box as={Text} color={color} transition="all 0.3s ease" {...props} />
}

export function FlipStoryStep({children}) {
  const {t} = useTranslation()
  return (
    <FlipStep>
      <FlipStepHeader mb={8}>
        <FlipStepTitle>{t('Think up a story')}</FlipStepTitle>
        <FlipStepSubtitle>
          {t(`Think up a single logical storyline related to both keywords`)}
        </FlipStepSubtitle>
      </FlipStepHeader>
      {children}
    </FlipStep>
  )
}

export function FlipStoryAside(props) {
  return <Stack spacing={1} {...props} />
}

export function FlipStep(props) {
  return <Flex direction="column" flex={1} {...props} />
}

export function FlipStepHeader(props) {
  return <Box mb={6} {...props} />
}

export function FlipStepTitle(props) {
  return <Heading as="h2" fontSize="lg" fontWeight={500} mb={1} {...props} />
}

export function FlipStepSubtitle(props) {
  return <Text color="muted" {...props} />
}

export function FlipStepBody(props) {
  return <Stack isInline spacing={10} {...props} />
}

export function FlipMasterFooter(props) {
  return (
    <Box
      alignSelf="stretch"
      borderTop="1px"
      borderTopColor="gray.300"
      mt="auto"
      px={4}
      py={3}
    >
      <Stack isInline spacing={2} justify="flex-end" {...props} />
    </Box>
  )
}

// The flip could not be prepared (B-201): a message, and a way to try again (the error is in the log).
export function FlipPrepareFailed({onRetry}) {
  const {t} = useTranslation()
  return (
    <Stack spacing={4} align="center" mt={20}>
      <Text color="muted">{t('This flip could not be opened.')}</Text>
      <SecondaryButton onClick={onRetry}>{t('Try again')}</SecondaryButton>
    </Stack>
  )
}

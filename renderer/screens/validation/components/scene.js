/* eslint-disable react/prop-types */
import {Box, Flex, Heading} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {rem} from '../../../shared/theme'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from '../../../shared/components/icons'

export function ValidationScene(props) {
  return (
    <Flex
      direction="column"
      h="100vh"
      w="full"
      pt={6}
      pb={3}
      pl={10}
      pr={6}
      overflow="hidden"
      position="relative"
      {...props}
    />
  )
}

export function Header(props) {
  return <Flex justify="space-between" align="center" mb={rem(55)} {...props} />
}

export function Title(props) {
  return (
    <Heading
      fontSize={rem(24)}
      lineHeight="short"
      fontWeight={500}
      {...props}
    />
  )
}

export function CurrentStep(props) {
  return <Flex justify="center" flex={1} mb={6} {...props} />
}

export function FlipChallenge(props) {
  return <Flex justify="center" align="center" zIndex={1} {...props} />
}

export function ActionBar(props) {
  return <Flex justify="space-between" mb={4} {...props} />
}

export function ActionBarItem(props) {
  return <Flex flex={1} minH={8} zIndex={1} {...props} />
}

export function NavButton({type, bg, color, onClick, ...props}) {
  const {t} = useTranslation()
  const isPrev = type === 'prev'
  return (
    <Box
      position="absolute"
      top="50%"
      left={isPrev && 0}
      right={isPrev || 0}
      h={600}
      w={280}
      zIndex={0}
      transform="translate(0, -50%)"
      overflow="hidden"
      {...props}
    >
      <Box
        as="button"
        type="button"
        aria-label={isPrev ? t('Previous flip') : t('Next flip')}
        aria-keyshortcuts={isPrev ? 'PageUp' : 'PageDown'}
        display="block"
        outline="none"
        sx={{
          '&:focus-visible > div': {
            outline: 'solid 3px currentColor',
            borderRadius: 'full',
          },
        }}
        onClick={onClick}
        borderRadius="full"
        cursor="pointer"
        h="full"
        w={560}
        position="relative"
        transform={`translateX(${isPrev ? '-50%' : ''})`}
        transition="all 0.5s ease-out"
        _hover={{bg}}
      >
        {isPrev ? (
          <Box
            position="absolute"
            top="50%"
            left="50%"
            color={color}
            transform="translate(-50%, -50%) translateX(80px)"
          >
            <ChevronLeftIcon boxSize="5" color={color} />
          </Box>
        ) : (
          <Box
            position="absolute"
            top="50%"
            left="50%"
            color={color}
            transform="translate(-50%, -50%) translateX(-80px)"
          >
            <ChevronRightIcon boxSize="5" color={color} />
          </Box>
        )}
      </Box>
    </Box>
  )
}

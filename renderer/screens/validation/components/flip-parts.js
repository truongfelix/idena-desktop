/* eslint-disable react/prop-types */
import {Box, Flex, useTheme, Image, Tooltip} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {FillCenter} from '../../../shared/components/fill'
import {Spinner} from './spinner'

export function FlipHolder({isZoomHovered = false, ...props}) {
  const {t} = useTranslation()
  const {colors} = useTheme()
  return (
    <Tooltip
      isOpen={isZoomHovered}
      label={t('Ctrl+Click to zoom')}
      placement="top"
      zIndex="tooltip"
      bg="graphite.500"
      hasArrow
      py="3/2"
      borderRadius="md"
    >
      <Flex
        justify="center"
        direction="column"
        borderRadius="lg"
        borderWidth={2}
        borderColor="brandGray.005"
        boxShadow={`0 0 2px 0 ${colors['005']}`}
        mx="10px"
        p={1}
        position="relative"
        transitionProperty="opacity, transform"
        willChange="opacity, transform"
        height="calc(100vh - 260px)"
        width="calc((100vh - 240px) / 3)"
        {...props}
      />
    </Tooltip>
  )
}

export function LoadingFlip() {
  return (
    <FlipHolder cursor="not-allowed">
      <FillCenter>
        <Spinner size="lg" />
      </FillCenter>
    </FlipHolder>
  )
}

const defaultOrder = [1, 2, 3, 4]

export function FailedFlip() {
  const {t} = useTranslation()
  return (
    <FlipHolder border="none" boxShadow="none" cursor="not-allowed">
      {defaultOrder.map((_, idx) => (
        <Flex
          key={`left-${idx}`}
          justify="center"
          align="center"
          background="rgb(64 64 64 / 0.84)"
          border="solid 1px rgba(210, 212, 217, 0.16)"
          borderBottom={
            idx !== defaultOrder.length - 1
              ? 'none'
              : 'solid 1px rgba(210, 212, 217, 0.16)'
          }
          borderTopLeftRadius={idx === 0 ? 'lg' : 'none'}
          borderTopRightRadius={idx === 0 ? 'lg' : 'none'}
          borderBottomLeftRadius={
            idx === defaultOrder.length - 1 ? 'lg' : 'none'
          }
          borderBottomRightRadius={
            idx === defaultOrder.length - 1 ? 'lg' : 'none'
          }
          height="calc((100vh - 260px) / 4)"
          overflow="hidden"
        >
          <Image
            alt={t('Failed flip')}
            src="/static/body-medium-pic-icn.svg"
            ignoreFallback
            h={10}
            w={10}
            opacity={0.3}
          />
        </Flex>
      ))}
    </FlipHolder>
  )
}

export function FailedFlipAnnotation(props) {
  return (
    <Box
      background="rgb(17 17 17 / 0.17)"
      px="42px"
      py={4}
      color="white"
      fontSize="md"
      fontWeight={500}
      textAlign="center"
      position="absolute"
      top="50%"
      left={14}
      right={14}
      transform="translateY(-50%)"
      zIndex={2}
      {...props}
    />
  )
}

export function FlipBlur({src}) {
  return (
    <Box
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      background={`center center / cover no-repeat url(${src})`}
      zIndex={1}
      style={{
        filter: 'blur(6px)',
      }}
    />
  )
}

export function FlipImage(props) {
  return <Image alt="" ignoreFallback {...props} />
}

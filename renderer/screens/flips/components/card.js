/* eslint-disable react/prop-types */
import NextLink from 'next/link'
import {
  Image,
  Text,
  Box,
  Flex,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Stack,
  useTheme,
  AspectRatio,
  Link,
  MenuDivider,
  HStack,
  Wrap,
  WrapItem,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useActor} from '@xstate/react'
import {rem} from '../../../shared/theme'
import {DraftAgentNote, useDraftStatus, useEvaluate} from '../agent-note'
import {FlipType} from '../../../shared/types'
import {Tooltip} from '../../../shared/components/components'
import {
  DeleteIcon,
  EditIcon,
  EyeIcon,
  InfoSolidIcon,
  MoreIcon,
  PlusSolidIcon,
  UploadIcon,
} from '../../../shared/components/icons'
import {formatKeywords} from '../keywords'

export function FlipCardList(props) {
  return <Wrap spacing="39px" {...props} />
}

export function FlipCard({flipService, onDelete, judge = null}) {
  const {t} = useTranslation()

  const [current, send] = useActor(flipService)
  const {
    id,
    keywords,
    originalOrder,
    images,
    type,
    createdAt,
    modifiedAt = createdAt,
  } = current.context

  const {colors} = useTheme()

  const isActionable = [
    FlipType.Published,
    FlipType.Draft,
    FlipType.Archived,
    FlipType.Invalid,
  ].includes(type)
  const isSubmittable = [FlipType.Draft, FlipType.Invalid].includes(type)
  const isViewable = [FlipType.Published, FlipType.Archived].includes(type)
  const isEditable = [FlipType.Draft, FlipType.Invalid].includes(type)
  const isDeletable = [FlipType.Published, FlipType.Draft].includes(type)
  // What the agents did with the draft (B-284), and its evaluation asked here (`judge`: the agent that judges).
  // `isStale`: an agent changed the stored draft since the list loaded it: this card's Submit and Delete would act
  // on the old one, so they are not offered (Edit opens the stored draft).
  const {status: agentStatus, changed: isStale} = useDraftStatus(
    id,
    type === FlipType.Draft,
    current.context.modifiedAt || createdAt || null
  )
  const {evaluate, busy: isEvaluating} = useEvaluate(judge, id)
  const canEvaluate = type === FlipType.Draft && Boolean(judge)

  return (
    <WrapItem>
      <Box w={150} position="relative">
        <FlipCardImageBox>
          {[FlipType.Publishing, FlipType.Deleting, FlipType.Invalid].some(
            (x) => x === type
          ) && (
            <FlipOverlay
              backgroundImage={
                // eslint-disable-next-line no-nested-ternary
                [FlipType.Publishing, FlipType.Deleting].some((x) => x === type)
                  ? `linear-gradient(to top, ${colors.warning[500]}, transparent)`
                  : type === FlipType.Invalid
                  ? `linear-gradient(to top, ${colors.red[500]}, transparent)`
                  : ''
              }
            >
              <FlipOverlayStatus>
                <InfoSolidIcon boxSize="5" />
                <FlipOverlayText>
                  {type === FlipType.Publishing && t('Mining...')}
                  {type === FlipType.Deleting && t('Deleting...')}
                  {type === FlipType.Invalid && t('Mining error')}
                </FlipOverlayText>
              </FlipOverlayStatus>
            </FlipOverlay>
          )}
          <FlipCardImage
            src={
              images[originalOrder ? originalOrder[0] : 0] ||
              images[originalOrder ? originalOrder[1] : 1]
            }
          />
        </FlipCardImageBox>
        <Flex justifyContent="space-between" alignItems="flex-start" mt={4}>
          <Box>
            <FlipCardTitle>
              {keywords.words && keywords.words.length
                ? formatKeywords(keywords.words)
                : t('Missing keywords')}
            </FlipCardTitle>
            <FlipCardSubtitle>
              {new Date(modifiedAt).toLocaleString()}
            </FlipCardSubtitle>
            <DraftAgentNote status={agentStatus} changed={isStale} />
          </Box>
          {isActionable && (
            <FlipCardMenu>
              {isSubmittable && !isStale && (
                <FlipCardMenuItem onClick={() => send({type: 'PUBLISH', id})}>
                  <HStack spacing="2">
                    <FlipCardMenuItemIcon icon={UploadIcon} />
                    <Text as="span">{t('Submit flip')}</Text>
                  </HStack>
                </FlipCardMenuItem>
              )}
              {isViewable && (
                <NextLink href={`/flips/view?id=${id}`}>
                  <FlipCardMenuItem>
                    <HStack spacing="2">
                      <FlipCardMenuItemIcon icon={EyeIcon} />
                      <Text as="span">{t('View flip')}</Text>
                    </HStack>
                  </FlipCardMenuItem>
                </NextLink>
              )}
              {isEditable && (
                <NextLink href={`/flips/edit?id=${id}`}>
                  <FlipCardMenuItem>
                    <HStack spacing="2">
                      <FlipCardMenuItemIcon icon={EditIcon} />
                      <Text as="span">{t('Edit flip')}</Text>
                    </HStack>
                  </FlipCardMenuItem>
                </NextLink>
              )}
              {canEvaluate && (
                <FlipCardMenuItem onClick={evaluate} isDisabled={isEvaluating}>
                  <HStack spacing="2">
                    <FlipCardMenuItemIcon icon={EyeIcon} />
                    <Text as="span">
                      {isEvaluating ? t('Evaluating...') : t('Evaluate')}
                    </Text>
                  </HStack>
                </FlipCardMenuItem>
              )}
              {(isSubmittable || isEditable) && isDeletable && (
                <MenuDivider color="gray.300" my={2} width={rem(145)} />
              )}

              {isDeletable && !isStale && (
                <FlipCardMenuItem onClick={onDelete}>
                  <HStack spacing="2">
                    <FlipCardMenuItemIcon icon={DeleteIcon} color="red.500" />
                    <Text as="span">{t('Delete flip')}</Text>
                  </HStack>
                </FlipCardMenuItem>
              )}
            </FlipCardMenu>
          )}
        </Flex>
      </Box>
    </WrapItem>
  )
}

export function FlipCardImage(props) {
  return (
    <Image
      alt=""
      objectFit="cover"
      border="solid 1px"
      borderColor="gray.016"
      rounded="lg"
      height="full"
      ignoreFallback
      {...props}
    />
  )
}

export function FlipCardImageBox({children, ...props}) {
  return (
    <AspectRatio h={150} w={150} position="relative" {...props}>
      <Box>{children}</Box>
    </AspectRatio>
  )
}

export function FlipCardTitle(props) {
  return <Text fontWeight={500} mb="px" {...props} />
}

export function FlipCardSubtitle(props) {
  return <Text color="muted" {...props} />
}

export function FlipCardMenu(props) {
  const {t} = useTranslation()
  return (
    <Menu autoSelect={false} placement="bottom-end">
      <MenuButton
        rounded="md"
        py="1.5"
        px="0.5"
        mt="-1.5"
        _expanded={{bg: 'gray.50'}}
        _focus={{outline: 0}}
        _focusVisible={{boxShadow: 'outline'}}
        aria-label={t('More')}
      >
        <MoreIcon boxSize={5} />
      </MenuButton>
      <MenuList
        border="none"
        shadow="0 4px 6px 0 rgba(83, 86, 92, 0.24), 0 0 2px 0 rgba(83, 86, 92, 0.2)"
        rounded="lg"
        py="2"
        minWidth="145px"
        zIndex="dropdown"
        {...props}
      />
    </Menu>
  )
}

export function FlipCardMenuItem(props) {
  return (
    <Box
      as={MenuItem}
      color="gray.500"
      fontWeight={500}
      px={3}
      py="3/2"
      _hover={{bg: 'gray.50'}}
      _focus={{bg: 'gray.50'}}
      _selected={{bg: 'gray.50'}}
      _active={{bg: 'gray.50'}}
      {...props}
    />
  )
}

export function FlipCardMenuItemIcon({icon: MenuIcon, ...props}) {
  return <MenuIcon color="blue.500" h="5" w="5" {...props} />
}

export function RequiredFlipPlaceholder({title}) {
  const {t} = useTranslation()
  return (
    <Box cursor="pointer">
      <NextLink href="/flips/new" passHref>
        <Link display="inline-block" _hover={null}>
          <EmptyFlipBox>
            <FlipPlaceholder />
          </EmptyFlipBox>
        </Link>
      </NextLink>
      <Box mt={4}>
        <FlipCardTitle>{title}</FlipCardTitle>
        <FlipCardSubtitle>{t('Required')}</FlipCardSubtitle>
      </Box>
    </Box>
  )
}

export function OptionalFlipPlaceholder({title, isDisabled}) {
  const {t} = useTranslation()
  return (
    <Box
      cursor={isDisabled ? 'pointer' : 'auto'}
      opacity={isDisabled ? 0.5 : 1}
    >
      {isDisabled ? (
        <EmptyFlipBox>
          <Tooltip
            label={t('Create required flips first')}
            shouldWrapChildren
            placement="bottom"
          >
            <FlipPlaceholder />
          </Tooltip>
        </EmptyFlipBox>
      ) : (
        <NextLink href="/flips/new" passHref>
          <Link display="inline-block" _hover={null}>
            <EmptyFlipBox>
              <FlipPlaceholder />
            </EmptyFlipBox>
          </Link>
        </NextLink>
      )}
      <Box mt={4}>
        <FlipCardTitle>{title}</FlipCardTitle>
        <FlipCardSubtitle>{t('Optional')}</FlipCardSubtitle>
      </Box>
    </Box>
  )
}

export function EmptyFlipBox(props) {
  return (
    <Box
      animation="pulse 1s"
      display="flex"
      justifyContent="center"
      alignItems="center"
      borderWidth={2}
      borderColor="rgb(210, 212, 217)"
      borderStyle="dashed"
      color="rgb(210, 212, 217)"
      h={150}
      w={150}
      rounded="lg"
      transition="all 0.3s ease"
      _hover={{color: 'brand.blue'}}
      {...props}
    />
  )
}

export function FlipPlaceholder(props) {
  return <PlusSolidIcon boxSize={8} {...props} />
}

export function FlipOverlay(props) {
  return (
    <Flex
      rounded="lg"
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      zIndex={99}
      {...props}
    />
  )
}

export function FlipOverlayStatus(props) {
  return (
    <Stack
      isInline
      spacing={1}
      align="center"
      color="white"
      fontWeight={500}
      mt="auto"
      ml={2}
      mb={2}
      {...props}
    />
  )
}

export function FlipOverlayText(props) {
  return <Text fontWeight={500} {...props} />
}

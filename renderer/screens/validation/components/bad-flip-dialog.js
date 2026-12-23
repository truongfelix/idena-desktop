/* eslint-disable react/prop-types */
import React from 'react'
import {
  Box,
  Flex,
  Stack,
  Text,
  Heading,
  Modal,
  ModalOverlay,
  ModalContent,
  Image,
  List,
  ListItem,
  AspectRatio,
} from '@chakra-ui/react'
import {Trans, useTranslation} from 'react-i18next'
import {PrimaryButton, SecondaryButton} from '../../../shared/components/button'
import {BlockIcon} from '../../../shared/components/icons'

export function BadFlipDialog({title, subtitle, isOpen, onClose, ...props}) {
  const {t} = useTranslation()

  const [flipCase, setFlipCase] = React.useState(0)

  const dirs = [
    '1-keywords-vase-coffee',
    '2-numbers',
    '3-enums',
    '4-text',
    '5-adult',
    '6-unrelated-stories',
    '7-waking-up',
    '8-thumbs-up',
    '9-painter',
  ]

  const examplesLength = 8

  // eslint-disable-next-line no-shadow
  const flipUrl = (flipCase, idx) =>
    `/static/flips/${dirs[flipCase]}/${idx}.jpg`

  React.useEffect(() => {
    if (!isOpen) setFlipCase(0)
  }, [isOpen])

  const nextButtonRef = React.useRef()

  return (
    <Modal
      isOpen={isOpen}
      isCentered
      size="3xl"
      onClose={onClose}
      initialFocusRef={nextButtonRef}
      {...props}
    >
      <ModalOverlay />
      <ModalContent
        aria-label={title}
        bg="transparent"
        color="gray.500"
        fontSize="md"
        rounded="lg"
      >
        <Stack isInline spacing={0} bg="surface" borderRadius="8px">
          <Flex
            justify="center"
            align="center"
            bg="red.016"
            px="14"
            py="20"
            w="240px"
          >
            <Stack
              spacing={0}
              borderColor="gray.016"
              borderWidth={1}
              position="relative"
            >
              <BadFlipPartFrame flipCase={flipCase} />
              <BadFlipImage src={flipUrl(flipCase, 1)} roundedTop="md" />
              <BadFlipImage src={flipUrl(flipCase, 2)} />
              <BadFlipImage src={flipUrl(flipCase, 3)} />
              <BadFlipImage src={flipUrl(flipCase, 4)} roundedBottom="md" />
            </Stack>
          </Flex>
          <Flex
            direction="column"
            justify="space-between"
            spacing={7}
            bg="surface"
            borderRadius="lg"
            p="8"
            w={512}
          >
            <Stack spacing={4}>
              <Box>
                <Heading fontSize="lg" fontWeight={500} lineHeight="32px">
                  {title}
                </Heading>
                <Text fontSize="mdx" color="muted">
                  {subtitle}
                </Text>
              </Box>
              <List as="ul">
                <BadFlipListItem
                  flipCase={0}
                  description={
                    <Trans t={t} i18nKey="badFlipKeywordsVaseCoffee">
                      Vase /{' '}
                      <Text as="span" color="red.text">
                        Coffee
                      </Text>
                      . 'Coffee' keyword can not be found on the images
                    </Trans>
                  }
                  isActive={flipCase === 0}
                  onClick={() => {
                    setFlipCase(0)
                  }}
                >
                  {t(
                    'One of the keywords is not clearly visible in the images'
                  )}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={1}
                  isActive={flipCase === 1}
                  onClick={() => {
                    setFlipCase(1)
                  }}
                >
                  {t('Numbers or letters indicating the order')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={2}
                  isActive={flipCase === 2}
                  onClick={() => {
                    setFlipCase(2)
                  }}
                >
                  {t('Sequence of enumerated objects')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={3}
                  description={t(
                    'Some of the Idena users can not not read your the text in your local language'
                  )}
                  isActive={flipCase === 3}
                  onClick={() => {
                    setFlipCase(3)
                  }}
                >
                  {t('Text necessary to read to solve the flip')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={4}
                  isActive={flipCase === 4}
                  onClick={() => {
                    setFlipCase(4)
                  }}
                >
                  {t('There is adult content (NSFW)')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={5}
                  isActive={flipCase === 5}
                  onClick={() => {
                    setFlipCase(5)
                  }}
                >
                  {t('Several unrelated stories')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={6}
                  isActive={flipCase === 6}
                  onClick={() => {
                    setFlipCase(6)
                  }}
                >
                  {t('Waking up template')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={7}
                  isActive={flipCase === 7}
                  onClick={() => {
                    setFlipCase(7)
                  }}
                >
                  {t('Thumbs up/down image at the end')}
                </BadFlipListItem>
                <BadFlipListItem
                  flipCase={8}
                  isActive={flipCase === 8}
                  onClick={() => {
                    setFlipCase(8)
                  }}
                >
                  {t(
                    'Images of both keywords are inserted into a page/screen/painting'
                  )}
                </BadFlipListItem>
              </List>
            </Stack>
            <Stack isInline justify="flex-end">
              <SecondaryButton onClick={onClose}>{t('Skip')}</SecondaryButton>
              <PrimaryButton
                ref={nextButtonRef}
                onClick={() => {
                  if (flipCase === examplesLength) onClose()
                  else setFlipCase(flipCase + 1)
                }}
              >
                {flipCase === examplesLength
                  ? t('Ok, I understand')
                  : t('Next')}
              </PrimaryButton>
            </Stack>
          </Flex>
        </Stack>
      </ModalContent>
    </Modal>
  )
}

function BadFlipImage(props) {
  return (
    <AspectRatio ratio={4 / 3} w="133px">
      <Image alt="" {...props} />
    </AspectRatio>
  )
}

function BadFlipListItem({
  flipCase,
  description,
  isActive,
  children,
  ...props
}) {
  return (
    <ListItem>
      <Stack
        as="button"
        type="button"
        isInline
        w="full"
        py={2}
        textAlign="left"
        borderRadius="md"
        outline="none"
        _focusVisible={{boxShadow: 'outline'}}
        aria-current={isActive}
        {...props}
      >
        <BadFlipListItemCircle
          bg={isActive ? 'red.solid' : 'red.012'}
          color={isActive ? 'white' : 'red.text'}
        >
          {flipCase + 1}
        </BadFlipListItemCircle>
        <Stack spacing={1}>
          <Text>{children}</Text>
          {isActive && description && (
            <Text color="muted" fontSize={12}>
              {description}
            </Text>
          )}
        </Stack>
      </Stack>
    </ListItem>
  )
}

function BadFlipListItemCircle(props) {
  return (
    <Flex
      align="center"
      justify="center"
      rounded="full"
      fontSize={10}
      fontWeight={500}
      minW={18}
      w={18}
      h={18}
      {...props}
    />
  )
}

function BadFlipPartFrame({flipCase, ...props}) {
  const framePosition = [
    {},
    {},
    {},
    {top: `${100 * 1 - 4}px`, bottom: `${100 * 2 - 4}px`},
    {top: `${100 * 1 - 4}px`, bottom: `${100 * 2 - 4}px`},
    {},
    {top: `${100 * 0 - 4}px`, bottom: `${100 * 3 - 4}px`},
    {top: `${100 * 3 - 4}px`, bottom: `${100 * 0 - 4}px`},
    {},
  ]
  return (
    <Box
      position="absolute"
      borderWidth={2}
      borderColor="red.500"
      borderRadius="md"
      boxShadow="0 0 0 4px rgba(255, 102, 102, 0.25)"
      top="-1"
      left="-1"
      right="-1"
      bottom="-1"
      {...framePosition[flipCase]}
      transition="all 0.2s ease-out"
      zIndex={1}
      {...props}
    >
      <Flex
        align="center"
        justify="center"
        bg="red.solid"
        borderRadius="full"
        color="white"
        boxSize={8}
        position="absolute"
        right="-5"
        bottom="-5"
      >
        <BlockIcon boxSize="5" />
      </Flex>
    </Box>
  )
}

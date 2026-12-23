/* eslint-disable react/prop-types */
import React from 'react'
import {
  Text,
  Box,
  Flex,
  Stack,
  Divider,
  IconButton,
  FormControl,
  Input,
  Textarea,
  Collapse,
  Alert,
  HStack,
  useRadio,
  useRadioGroup,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {PrimaryButton, IconButton2} from '../../../shared/components/button'
import {rem} from '../../../shared/theme'
import {capitalize} from '../../../shared/utils/string'
import {
  ChevronDownIcon,
  CommunityIcon,
  InfoIcon,
  UpvoteIcon,
} from '../../../shared/components/icons'
import {FlipKeyword, FlipKeywordName, FlipKeywordDescription} from './keywords'

export function CommunityTranslations({
  keywords,
  isOpen,
  isPending,
  onVote,
  onSuggest,
  onToggle,
}) {
  const {t} = useTranslation()

  const [wordIdx, setWordIdx] = React.useState(0)

  const [descriptionCharactersCount, setDescriptionCharactersCount] =
    React.useState(150)

  const {getRadioProps, getRootProps} = useRadioGroup({
    defaultValue: wordIdx.toString(),
    onChange: (value) => {
      setWordIdx(Number(value))
    },
  })

  const translations = keywords.translations[wordIdx]

  const lastTranslationId =
    translations && translations.length
      ? translations[translations.length - 1].id
      : wordIdx

  return (
    <Stack spacing={isOpen ? 8 : 0}>
      <IconButton2
        icon={<CommunityIcon />}
        color="gray.500"
        px={0}
        _hover={{background: 'transparent'}}
        onClick={onToggle}
      >
        {t('Community translation')}
        <ChevronDownIcon boxSize="5" color="muted" ml="2" />
      </IconButton2>
      <Collapse in={isOpen}>
        <Stack spacing={8}>
          <HStack {...getRootProps()}>
            {keywords.words.map(({id, name}, idx) => (
              <FlipKeywordRadio
                key={id}
                {...getRadioProps({
                  value: idx.toString(),
                })}
              >
                {name && capitalize(name)}
              </FlipKeywordRadio>
            ))}
          </HStack>

          {translations.map(({id, name, desc, score}) => (
            <Flex key={id} justify="space-between">
              <FlipKeyword>
                <FlipKeywordName>{name}</FlipKeywordName>
                <FlipKeywordDescription>{desc}</FlipKeywordDescription>
              </FlipKeyword>
              <Stack isInline spacing={2} align="center">
                <VoteButton
                  icon={<UpvoteIcon />}
                  onClick={() => onVote({id, up: true})}
                />
                <Flex
                  align="center"
                  justify="center"
                  bg={score < 0 ? 'red.010' : 'green.010'}
                  color={score < 0 ? 'red.text' : 'green.text'}
                  fontWeight={500}
                  rounded="md"
                  minW={12}
                  minH={8}
                  style={{fontVariantNumeric: 'tabular-nums'}}
                >
                  {score}
                </Flex>
                <VoteButton
                  icon={<UpvoteIcon />}
                  color="muted"
                  transform="rotate(180deg)"
                  onClick={() => onVote({id, up: false})}
                />
              </Stack>
            </Flex>
          ))}

          {translations.length && <Divider borderColor="gray.300" />}

          <Box>
            <Text fontWeight={500} mb={3}>
              {t('Suggest translation')}
            </Text>
            <form
              key={lastTranslationId}
              onSubmit={(e) => {
                e.preventDefault()
                const {
                  nameInput: {value: name},
                  descInput: {value: desc},
                } = e.target.elements
                onSuggest({wordIdx, name, desc: desc.trim()})
              }}
            >
              <FormControl>
                <Input
                  id="nameInput"
                  placeholder={
                    keywords.words[wordIdx].name
                      ? capitalize(keywords.words[wordIdx].name)
                      : 'Name'
                  }
                  px="3"
                  pt="1.5"
                  pb="2"
                  borderColor="gray.300"
                  mb="2"
                  _placeholder={{
                    color: 'muted',
                  }}
                />
              </FormControl>
              <FormControl position="relative">
                <Textarea
                  id="descInput"
                  placeholder={
                    keywords.words[wordIdx].desc
                      ? capitalize(keywords.words[wordIdx].desc)
                      : 'Description'
                  }
                  borderColor="gray.300"
                  px="3"
                  pt="1.5"
                  pb="2"
                  mb="6"
                  _placeholder={{
                    color: 'muted',
                  }}
                  onChange={(e) =>
                    setDescriptionCharactersCount(150 - e.target.value.length)
                  }
                />
                <Box
                  color={descriptionCharactersCount < 0 ? 'red.text' : 'muted'}
                  fontSize="sm"
                  position="absolute"
                  right={2}
                  bottom={2}
                  zIndex="docked"
                >
                  {descriptionCharactersCount}
                </Box>
              </FormControl>
              <PrimaryButton
                type="submit"
                display="flex"
                ml="auto"
                isLoading={isPending}
              >
                {t('Send')}
              </PrimaryButton>
            </form>
          </Box>
        </Stack>
      </Collapse>
    </Stack>
  )
}

export function FlipKeywordRadio(props) {
  const {getInputProps, getCheckboxProps} = useRadio(props)

  return (
    <Box as="label" cursor="pointer">
      <input {...getInputProps()} hidden />
      <Box
        {...getCheckboxProps()}
        borderRadius="md"
        fontWeight={500}
        _checked={{
          bg: 'blue.solid',
          color: 'white',
        }}
        px="4"
        py="2"
      >
        {/* eslint-disable-next-line react/destructuring-assignment */}
        {props.children}
      </Box>
    </Box>
  )
}

export function VoteButton(props) {
  return (
    <IconButton
      bg="transparent"
      color="gray.500"
      fontSize={rem(20)}
      h={5}
      w={5}
      _hover={{bg: 'transparent'}}
      {...props}
    />
  )
}

export function CommunityTranslationUnavailable() {
  const {t} = useTranslation()
  return (
    <Box mt={4}>
      <Alert
        status="error"
        bg="red.010"
        borderWidth="1px"
        borderColor="red.050"
        fontWeight={500}
        rounded="md"
        px={3}
        py={2}
      >
        <InfoIcon color="red.500" boxSize={5} mr={3} />
        {t('Community translation is not available')}
      </Alert>
    </Box>
  )
}

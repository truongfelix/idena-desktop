/* eslint-disable react/prop-types */
import {Text, Box, Stack, Divider} from '@chakra-ui/react'
import {IconButton2} from '../../../shared/components/button'
import {rem} from '../../../shared/theme'
import {capitalize} from '../../../shared/utils/string'
import {GoogleTranslateButton} from '../../../shared/components/components'
import {SwitchIcon} from '../../../shared/components/icons'

export function FlipKeywordTranslationSwitch({
  keywords,
  showTranslation,
  locale,
  onSwitchLocale,
  isInline = true,
}) {
  const hasBothTranslations =
    keywords.translations.reduce((acc, {length}) => acc + length, 0) > 1

  return (
    <Stack spacing={rem(30)}>
      <FlipKeywordPair isInline={isInline} spacing={isInline ? 10 : rem(15)}>
        {hasBothTranslations &&
          showTranslation &&
          keywords.translations.map(([{id, name, desc}]) => (
            <FlipKeyword key={id}>
              <FlipKeywordName>{name}</FlipKeywordName>
              <FlipKeywordDescription minH={10}>{desc}</FlipKeywordDescription>
            </FlipKeyword>
          ))}
        {showTranslation ||
          keywords.words.map(({id, name, desc}) => (
            <FlipKeyword key={id}>
              <FlipKeywordName>{name}</FlipKeywordName>
              <FlipKeywordDescription minH={10}>{desc}</FlipKeywordDescription>
            </FlipKeyword>
          ))}
      </FlipKeywordPair>

      <Stack isInline spacing={1} align="center">
        {hasBothTranslations && (
          <IconButton2
            icon={<SwitchIcon />}
            _hover={{background: 'transparent'}}
            onClick={onSwitchLocale}
          >
            {showTranslation ? 'EN' : (locale || '').toUpperCase()}
          </IconButton2>
        )}
        {showTranslation || (
          <>
            {hasBothTranslations ? (
              <Divider
                orientation="vertical"
                borderColor="gray.300"
                m={0}
                h={rem(24)}
              />
            ) : null}
            <GoogleTranslateButton
              phrases={keywords.words.map(({name, desc}) =>
                [name, desc].filter(Boolean).join('\n')
              )}
              locale={locale}
            />
          </>
        )}
      </Stack>
    </Stack>
  )
}

export function FlipKeywordPanel(props) {
  return <Box bg="gray.50" px="10" py="8" rounded="lg" w="480px" {...props} />
}

export function FlipKeywordPair(props) {
  return <Stack isInline spacing={10} {...props} />
}

export function FlipKeyword(props) {
  return <Stack spacing="1/2" flex={1} {...props} />
}

export function FlipKeywordName({children, ...props}) {
  return (
    <Text fontWeight={500} {...props}>
      {children && typeof children === 'string'
        ? capitalize(children)
        : children}
    </Text>
  )
}

export function FlipKeywordDescription({children, ...props}) {
  return (
    <Text color="muted" {...props}>
      {children && typeof children === 'string'
        ? capitalize(children)
        : children}
    </Text>
  )
}

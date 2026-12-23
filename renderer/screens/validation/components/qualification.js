/* eslint-disable react/prop-types */
import React from 'react'
import {Box, Stack, Text, Button} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  FlipKeywordPanel,
  FlipKeywordTranslationSwitch,
} from '../../flips/components/keywords'
import {TickIcon} from '../../../shared/components/icons'
import {FlipWordsTimer} from './timer'

export function FlipWords({
  validationStart,
  currentFlip: {words = []},
  translations = {},
  children,
  onSkip,
}) {
  const {t, i18n} = useTranslation()

  const wordTranslations = words.map(({id}) => translations[id])
  const hasApprovedTranslation = wordTranslations.reduce(
    (acc, curr) => !!curr && acc,
    true
  )

  const [showTranslation, setShowTranslation] = React.useState()

  const shouldShowTranslation = showTranslation && hasApprovedTranslation

  return (
    <Box fontSize="md" color="gray.500" ml="8" w={320}>
      <FlipKeywordPanel w={320} mb={8}>
        {words.length ? (
          <FlipKeywordTranslationSwitch
            keywords={{
              words,
              translations: wordTranslations.map((x) => (x ? [x] : [])),
            }}
            showTranslation={shouldShowTranslation}
            locale={i18n.language}
            onSwitchLocale={() => setShowTranslation(!showTranslation)}
            isInline={false}
          />
        ) : (
          <Stack spacing="2">
            <Box lineHeight="5" fontWeight={500} textAlign="center">
              {t(`Getting flip keywords...`)}
            </Box>
            <Box color="muted" lineHeight="5" mt={2} textAlign="center">
              {t(
                'The author of the flip has not published the keywords yet. Please wait or skip this flip.'
              )}
            </Box>
            <Box pt="2" alignSelf="center">
              <FlipWordsTimer
                validationStart={validationStart}
                duration={210}
                onSkip={onSkip}
              />
            </Box>
          </Stack>
        )}
      </FlipKeywordPanel>
      {children}
    </Box>
  )
}

export function QualificationActions(props) {
  return <Stack isInline spacing={2} align="center" {...props} />
}

// eslint-disable-next-line react/display-name
export const QualificationButton = React.forwardRef(
  ({isSelected, children, ...props}, ref) => (
    // One button for both looks: another would lose the keyboard's focus once pressed.
    <Button
      ref={ref}
      variant={isSelected ? 'primary' : 'secondary'}
      aria-pressed={isSelected}
      flex={1}
      maxW={40}
      overflow="hidden"
      {...props}
    >
      <Stack isInline spacing={2} align="center" justify="center">
        {isSelected && <TickIcon boxSize="5" />}
        <Text>{children}</Text>
      </Stack>
    </Button>
  )
)

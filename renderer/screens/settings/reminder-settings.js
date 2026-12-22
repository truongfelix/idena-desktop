import * as React from 'react'
import {Box, Stack, Switch, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  useSettingsDispatch,
  useSettingsState,
} from '../../shared/providers/settings-context'
import {ReminderKind} from '../../shared/utils/reminders'

/** A switch for each kind of system notification (components/reminders.js). */
export function ReminderSettings() {
  const {t} = useTranslation()
  const {remindersOff} = useSettingsState()
  const {setReminder} = useSettingsDispatch()

  const kinds = [
    [
      ReminderKind.Validation,
      t('Validation'),
      t('A day before, an hour before, and when it is about to start.'),
    ],
    [
      ReminderKind.Flips,
      t('Missing flips'),
      t('Two days before the validation, and again in the last hours.'),
    ],
    [
      ReminderKind.Node,
      t('Node stopped'),
      t('When your node has not answered for a few minutes.'),
    ],
    [
      ReminderKind.Mining,
      t('Mining off'),
      t('When mining went off and you did not stop it here.'),
    ],
  ]

  return (
    <Stack spacing={4}>
      <Text color="muted">
        {t('They come while the app runs, also with its window closed.')}
      </Text>
      {kinds.map(([kind, title, hint]) => (
        <Stack key={kind} isInline spacing={3} align="center">
          <Switch
            id={`reminder-${kind}`}
            aria-describedby={`reminder-${kind}-hint`}
            isChecked={!(remindersOff ?? []).includes(kind)}
            onChange={(e) => setReminder(kind, e.target.checked)}
          />
          <Box>
            <Text as="label" htmlFor={`reminder-${kind}`} fontWeight={500}>
              {title}
            </Text>
            <Text id={`reminder-${kind}-hint`} color="muted">
              {hint}
            </Text>
          </Box>
        </Stack>
      ))}
    </Stack>
  )
}

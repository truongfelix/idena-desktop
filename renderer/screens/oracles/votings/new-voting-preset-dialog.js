/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Stack, Text, RadioGroup, Radio} from '@chakra-ui/react'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
} from '../../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../../shared/components/button'

export function NewOraclePresetDialog({onChoosePreset, onCancel, ...props}) {
  const {t} = useTranslation()

  const [preset, setPreset] = React.useState('fact')

  return (
    <Dialog size="416" onClose={onCancel} {...props}>
      <DialogHeader mb={4}>{t('New Oracle voting')}</DialogHeader>
      <DialogBody>
        <Stack spacing="2">
          <Text color="muted" fontSize="sm">
            {t('Choose an option to vote')}
          </Text>
          <RadioGroup value={preset} onChange={setPreset}>
            <Stack spacing="0">
              <Radio
                value="fact"
                alignItems="flex-start"
                borderColor="gray.100"
                pt="2"
                pb="3"
              >
                <Stack spacing="1" mt="-0.5">
                  <Text>{t('Fact certification')}</Text>
                  <Text color="muted">
                    {t(
                      'Oracles who vote against the majority are penalized. Voting will be started in a future date.'
                    )}
                  </Text>
                </Stack>
              </Radio>
              <Radio
                value="poll"
                alignItems="flex-start"
                borderColor="gray.100"
                pt="2"
                pb="3"
              >
                <Stack spacing="1" mt="-0.5">
                  <Text>{t('Poll')}</Text>
                  <Text color="muted">
                    {t(
                      'Oracles can vote for any option. Rewards will be paid to everyone regardless of the outcome of the vote.'
                    )}
                  </Text>
                </Stack>
              </Radio>
              <Radio
                value="decision"
                alignItems="flex-start"
                borderColor="gray.100"
                pt="2"
                pb="3"
              >
                <Stack spacing="1" mt="-0.5">
                  <Text>{t('Making decision')}</Text>
                  <Text color="muted">
                    {t('51% consensus is required to make a decision')}
                  </Text>
                </Stack>
              </Radio>
              <Radio value="custom" borderColor="gray.100" pt="2" pb="3">
                {t('Custom')}
              </Radio>
            </Stack>
          </RadioGroup>
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onCancel}>{t('Cancel')}</SecondaryButton>
        <PrimaryButton onClick={() => onChoosePreset(preset)}>
          {t('Continue')}
        </PrimaryButton>
      </DialogFooter>
    </Dialog>
  )
}

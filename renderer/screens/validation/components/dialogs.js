/* eslint-disable react/prop-types */
import React from 'react'
import {Stack, Text, List, ListItem} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  Dialog,
  DialogBody,
  DialogFooter,
} from '../../../shared/components/components'
import {PrimaryButton} from '../../../shared/components/button'
import {useInterval} from '../../../shared/hooks/use-interval'

export function WelcomeQualificationDialog(props) {
  const {t} = useTranslation()
  return (
    <ValidationDialog
      title={t('Welcome to qualification session')}
      submitText={t('Okay, let’s start')}
      {...props}
    >
      <ValidationDialogBody>
        <Text>
          {t(
            `Your answers for the validation session have been submitted successfully!`
          )}
        </Text>
        <Text>
          {t(`Now solve bunch of flips to check its quality. The flip is qualified
            if the majority, equals more than 2/3 participants, gives the same
            answer.`)}
        </Text>
      </ValidationDialogBody>
    </ValidationDialog>
  )
}

export function WelcomeKeywordsQualificationDialog(props) {
  const {t} = useTranslation()
  return (
    <ValidationDialog
      title={t('Check flip quality')}
      submitText={t('Ok, I understand')}
      {...props}
    >
      <ValidationDialogBody spacing={3}>
        <Stack spacing={1}>
          <Text>
            {t('Please report the flip in the following cases:', {
              nsSeparator: '!!',
            })}
          </Text>
          <List styleType="unordered">
            <ListItem>{t('You can not find a keyword in the story')}</ListItem>
            <ListItem>
              {t('You need to read the text in the flip to solve it')}
            </ListItem>
            <ListItem>{t('You see inappropriate content')}</ListItem>
            <ListItem>
              {t(
                'You see numbers or letters or other labels on top of the images showing their order'
              )}
            </ListItem>
          </List>
        </Stack>
        <Text>
          {t(
            `You'll get rewards for reported flips if this flip are also reported by other participants.`
          )}
        </Text>
      </ValidationDialogBody>
    </ValidationDialog>
  )
}

export function SubmitFailedDialog({onSubmit, ...props}) {
  const {t} = useTranslation()

  const [sec, setSec] = React.useState(5)

  React.useEffect(() => {
    if (sec === 0) {
      onSubmit()
    }
  }, [onSubmit, sec])

  useInterval(() => setSec(sec - 1), sec ? 1000 : null)

  return (
    <ValidationDialog
      title={t('Submit failed')}
      submitText={`${t('Retry')} (${sec})`}
      onSubmit={onSubmit}
      {...props}
    >
      <DialogBody>
        <Text>{t('An error occured while submitting your answers.')}</Text>
      </DialogBody>
    </ValidationDialog>
  )
}

export function ValidationFailedDialog(props) {
  const {t} = useTranslation()
  return (
    <ValidationDialog
      title={t('Validation failed')}
      submitText={t('Go to My Idena')}
      {...props}
    >
      <ValidationDialogBody>
        <Text>
          {t(
            `You haven't submitted your answers in time. This validation session is over.`
          )}
        </Text>
        <Text>
          {t('Come back again to participate in the next validation session.')}
        </Text>
      </ValidationDialogBody>
    </ValidationDialog>
  )
}

function ValidationDialog({submitText, onSubmit, children, ...props}) {
  return (
    <Dialog closeOnOverlayClick={false} closeOnEsc={false} {...props}>
      {children}
      {onSubmit && (
        <ValidationDialogFooter submitText={submitText} onSubmit={onSubmit} />
      )}
    </Dialog>
  )
}

export function ValidationDialogBody(props) {
  return (
    <DialogBody>
      <Stack spacing={2} {...props} />
    </DialogBody>
  )
}

function ValidationDialogFooter({submitText, onSubmit, props}) {
  return (
    <DialogFooter {...props}>
      <PrimaryButton onClick={onSubmit}>{submitText}</PrimaryButton>
    </DialogFooter>
  )
}

export function EncourageReportDialog({...props}) {
  const {t} = useTranslation()
  return (
    <ValidationDialog
      title={t('The flip is reported')}
      submitText={t('Ok, I understand')}
      // eslint-disable-next-line react/destructuring-assignment
      onSubmit={props.onClose}
      {...props}
    >
      <DialogBody>
        {t(
          `You'll get a reward if the flip is also reported by other participants (more than 50% of the qualification committee is required).`
        )}
      </DialogBody>
    </ValidationDialog>
  )
}

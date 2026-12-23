/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Stack, Text} from '@chakra-ui/react'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {SecondaryButton, PrimaryButton} from '../../../shared/components/button'
import {
  DnaDialog,
  DnaDialogAlert,
  DnaDialogAlertText,
  DnaDialogAvatar,
  DnaDialogStat,
  DnaDialogStatLabel,
  DnaDialogStatValue,
  MediaDnaDialogStat,
  SimpleDnaDialogStat,
} from '../components'
import {
  isValidUrl,
  sendDna,
  DNA_SEND_CONFIRM_TRESHOLD,
  appendTxHash,
  handleCallbackUrl,
  urlLogContext,
} from '../utils'
import {
  DialogBody,
  DialogFooter,
  Input,
  Tooltip,
  FormControlWithLabel,
} from '../../../shared/components/components'
import {callRpc, toLocaleDna} from '../../../shared/utils/utils'
import {bufferToHex} from '../../../shared/utils/string'
import {EarlierTransfersNote, useEarlierTransfers} from '../../wallets/review'
import {ExclamationMarkIcon} from '../../../shared/components/icons'

export function DnaSendDialog({
  address: to,
  amount,
  comment,
  callbackUrl,
  callbackFormat,
  onDepositSuccess,
  onDepositError,
  onSendTxFailed,
  onClose,
  ...props
}) {
  const {
    t,
    i18n: {language},
  } = useTranslation()

  const {address: from, balance} = useIdentityState()

  const shouldConfirmTx = React.useMemo(
    () => amount / balance > DNA_SEND_CONFIRM_TRESHOLD,
    [amount, balance]
  )

  const [confirmationAmount, setConfirmationAmount] = React.useState()

  const areSameAmounts = React.useMemo(
    () => +confirmationAmount === +amount,
    [amount, confirmationAmount]
  )

  const isExceededBalance = React.useMemo(
    () => +amount > balance,
    [amount, balance]
  )

  const [isSubmitting, setIsSubmitting] = React.useState()

  const dna = toLocaleDna(language)

  const {isOpen} = props
  const earlier = useEarlierTransfers(isOpen ? {from, to} : {})

  return (
    <DnaDialog title={t('Confirm transfer')} onClose={onClose} {...props}>
      <DialogBody>
        <Stack spacing={5}>
          <Text>
            {t(
              `You’re about to send iDNA from your wallet to the following address`
            )}
          </Text>
          <DnaDialogAlert>
            {t(`Attention! This is irreversible operation`)}
          </DnaDialogAlert>
          <Stack spacing="px" borderRadius="lg" overflow="hidden">
            <MediaDnaDialogStat label={t('To')} value={to}>
              <DnaDialogAvatar address={to} />
            </MediaDnaDialogStat>
            <DnaDialogStat>
              <DnaDialogStatLabel>{t('Amount')}</DnaDialogStatLabel>
              <DnaDialogStatValue
                color={isExceededBalance ? 'red.text' : 'brandGray.500'}
              >
                {isExceededBalance ? (
                  <Stack isInline spacing={1}>
                    <Text as="span">{dna(amount)}</Text>
                    <Tooltip
                      label={t('The amount is larger than your balance')}
                    >
                      <ExclamationMarkIcon boxSize="4" color="red.500" />
                    </Tooltip>
                  </Stack>
                ) : (
                  dna(amount)
                )}
              </DnaDialogStatValue>
            </DnaDialogStat>
            <SimpleDnaDialogStat
              label={t('Available balance')}
              value={dna(balance)}
            />
            <SimpleDnaDialogStat
              label={t('Comment_transaction')}
              value={comment}
            />
          </Stack>
          <EarlierTransfersNote {...earlier} />
          {shouldConfirmTx && (
            <FormControlWithLabel label={t('Enter amount to confirm transfer')}>
              <Input
                isDisabled={isExceededBalance}
                value={confirmationAmount}
                onChange={(e) => setConfirmationAmount(e.target.value)}
              />
              {Number.isFinite(+confirmationAmount) && !areSameAmounts && (
                <DnaDialogAlertText>
                  {t('Entered amount does not match target amount')}
                </DnaDialogAlertText>
              )}
            </FormControlWithLabel>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
        <PrimaryButton
          isDisabled={isExceededBalance || (shouldConfirmTx && !areSameAmounts)}
          isLoading={isSubmitting}
          onClick={async () => {
            new Promise((resolve, reject) => {
              if (shouldConfirmTx) {
                if (areSameAmounts) {
                  resolve()
                } else {
                  reject(
                    new Error(t('Entered amount does not match target amount'))
                  )
                }
              }

              resolve()
            })
              .then(() => setIsSubmitting(true))
              .then(() =>
                callRpc('bcn_estimateTx', {
                  to,
                  from,
                  amount,
                  payload: bufferToHex(new TextEncoder().encode(comment)),
                })
              )
              .then(async ({txHash: hash}) => {
                if (isValidUrl(callbackUrl)) {
                  const callbackUrlWithHash = appendTxHash(callbackUrl, hash)

                  global.logger.info(
                    'Received dna://send cb url',
                    urlLogContext(callbackUrl)
                  )
                  global.logger.info(
                    'Append hash to cb url',
                    urlLogContext(callbackUrlWithHash)
                  )

                  await handleCallbackUrl(callbackUrlWithHash, callbackFormat, {
                    onJson: async ({success, error, url}) => {
                      if (success) {
                        await sendDna({from, to, amount, comment})
                        onDepositSuccess({hash, url})
                      } else {
                        onDepositError({
                          error:
                            error ??
                            t('{{url}} responded with an unknown format', {
                              url: callbackUrlWithHash.href,
                            }),
                          url: url ?? callbackUrlWithHash,
                        })
                      }
                    },
                    onHtml: ({url}) => {
                      sendDna({from, to, amount, comment}).then(() => {
                        onDepositSuccess({hash, url})
                      })
                    },
                  })
                    .catch((error) => {
                      global.logger.error(error)
                      onDepositError({
                        error: error?.message,
                        url: callbackUrlWithHash.href,
                      })
                    })
                    .finally(() => setIsSubmitting(false))
                } else if (callbackUrl) {
                  setIsSubmitting(false)
                  global.logger.error(
                    'Invalid dna://send cb url',
                    urlLogContext(callbackUrl)
                  )
                } else {
                  await sendDna({from, to, amount, comment})
                  setIsSubmitting(false)
                  onDepositSuccess({hash})
                }
              })
              .catch(({message}) => {
                setIsSubmitting(false)
                global.logger.error(message)
                onSendTxFailed(message)
              })
              .finally(onClose)
          }}
        >
          {t('Confirm')}
        </PrimaryButton>
      </DialogFooter>
    </DnaDialog>
  )
}

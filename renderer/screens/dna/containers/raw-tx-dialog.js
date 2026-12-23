/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Flex, Stack, Text} from '@chakra-ui/react'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {SecondaryButton, PrimaryButton} from '../../../shared/components/button'
import {
  DnaDialog,
  DnaDialogAlert,
  DnaDialogAlertText,
  DnaDialogStat,
  DnaDialogStatLabel,
  DnaDialogStatValue,
  SimpleDnaDialogStat,
} from '../components'
import {
  isValidUrl,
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
import {callRpc} from '../../../shared/utils/utils'
import {toHexString} from '../../../shared/utils/buffers'
import {dnaToFloatString} from '../../../shared/utils/dna'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {TxType} from '../../../shared/types'
import {Transaction} from '../../../shared/models/transaction'
import {ExclamationMarkIcon} from '../../../shared/components/icons'

export function DnaRawDialog({
  tx: rawTx,
  callbackUrl,
  callbackFormat,
  onClose,
  onSendSuccess,
  onSendError,
  onSendRawTxFailed,
  ...props
}) {
  const {t} = useTranslation()

  const {address, balance} = useIdentityState()

  const parsedTx = React.useMemo(() => {
    if (rawTx) {
      const decodedTx = Transaction.fromHex(rawTx)

      return {
        type: decodedTx.type,
        from: address,
        to: decodedTx.to,
        amount: dnaToFloatString(decodedTx.amount),
        maxFee: dnaToFloatString(decodedTx.maxFee),
        tips: dnaToFloatString(decodedTx.tips),
        nonce: decodedTx.nonce,
        epoch: decodedTx.epoch,
        payload: toHexString(decodedTx.payload, true),
      }
    }
    return {type: 0, amount: null, to: null, maxFee: null}
  }, [address, rawTx])

  const {type, to, amount, maxFee} = parsedTx

  const [confirmationAmount, setConfirmationAmount] = React.useState()

  const shouldConfirmTx = React.useMemo(
    () => amount / balance > DNA_SEND_CONFIRM_TRESHOLD,
    [amount, balance]
  )

  const didConfirmAmount = React.useMemo(
    () => +confirmationAmount === +amount,
    [amount, confirmationAmount]
  )

  const isExceededBalance = React.useMemo(
    () => +amount > balance,
    [amount, balance]
  )

  const [isSubmitting, setIsSubmitting] = React.useState()

  const formatDna = useFormatDna({maximumFractionDigits: 5})

  return (
    <DnaDialog title={t('Confirm transaction')} onClose={onClose} {...props}>
      <DialogBody>
        <Stack spacing="5">
          <Stack spacing="4">
            <Text>
              {t('You’re about to sign and send tx from your wallet')}
            </Text>
            <Stack spacing="3">
              <DnaDialogAlert>
                {t('Attention! This is irreversible operation')}
              </DnaDialogAlert>
              <Stack spacing="px" borderRadius="lg" overflow="hidden">
                <SimpleDnaDialogStat
                  label={t('Transaction type')}
                  value={Object.entries(TxType).find(([, v]) => v === type)[0]}
                />

                {to && <SimpleDnaDialogStat label={t('To')} value={to} />}

                <Flex align="center" justify="space-between">
                  <DnaDialogStat>
                    <DnaDialogStatLabel>{t('Amount')}</DnaDialogStatLabel>
                    <DnaDialogStatValue
                      color={isExceededBalance ? 'red.text' : 'brandGray.500'}
                    >
                      {isExceededBalance ? (
                        <Stack isInline spacing={1}>
                          <Text as="span">{formatDna(amount)}</Text>
                          <Tooltip
                            label={t('The amount is larger than your balance')}
                          >
                            <ExclamationMarkIcon color="red.500" boxSize="4" />
                          </Tooltip>
                        </Stack>
                      ) : (
                        formatDna(amount)
                      )}
                    </DnaDialogStatValue>
                  </DnaDialogStat>

                  <SimpleDnaDialogStat
                    h="full"
                    label={t('Max fee')}
                    value={formatDna(maxFee)}
                  />
                </Flex>

                <DnaDialogStat>
                  <DnaDialogStatLabel>
                    {t('Transaction details')}
                  </DnaDialogStatLabel>
                  <DnaDialogStatValue>
                    <Tooltip
                      label={rawTx}
                      zIndex="tooltip"
                      wordBreak="break-all"
                    >
                      <Text
                        display="-webkit-box"
                        overflow="hidden"
                        style={{
                          '-webkit-box-orient': 'vertical',
                          '-webkit-line-clamp': '2',
                        }}
                        wordBreak="break-all"
                      >
                        {rawTx}
                      </Text>
                    </Tooltip>
                  </DnaDialogStatValue>
                </DnaDialogStat>
              </Stack>
            </Stack>
          </Stack>
          <Stack spacing="2">
            {shouldConfirmTx && (
              <FormControlWithLabel
                label={t('Enter amount to confirm transfer')}
              >
                <Input
                  isDisabled={isExceededBalance}
                  value={confirmationAmount}
                  onChange={(e) => setConfirmationAmount(e.target.value)}
                />
                {Number.isFinite(+confirmationAmount) && !didConfirmAmount && (
                  <DnaDialogAlertText>
                    {t('Entered amount does not match target amount')}
                  </DnaDialogAlertText>
                )}
              </FormControlWithLabel>
            )}
            <Flex justify="space-between">
              <Text color="muted">{t('Available balance')}</Text>
              <Text>{formatDna(balance)}</Text>
            </Flex>
          </Stack>
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
        <PrimaryButton
          isDisabled={
            isExceededBalance || (shouldConfirmTx && !didConfirmAmount)
          }
          isLoading={isSubmitting}
          onClick={async () => {
            new Promise((resolve, reject) => {
              if (shouldConfirmTx) {
                if (didConfirmAmount) {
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
              .then(() => callRpc('dna_sendTransaction', parsedTx))
              .then(async (hash) => {
                if (isValidUrl(callbackUrl)) {
                  const callbackUrlWithHash = appendTxHash(callbackUrl, hash)

                  global.logger.info(
                    'Received dna://rawTx cb url',
                    urlLogContext(callbackUrl)
                  )
                  global.logger.info(
                    'Append hash to cb url',
                    urlLogContext(callbackUrlWithHash)
                  )

                  await handleCallbackUrl(callbackUrlWithHash, callbackFormat, {
                    // eslint-disable-next-line no-shadow
                    onJson: ({success, error, url}) => {
                      if (success) {
                        onSendSuccess({hash, url})
                      } else {
                        onSendError({
                          error:
                            error ??
                            t('{{url}} responded with an unknown format', {
                              url: callbackUrlWithHash.href,
                            }),
                          url: url ?? callbackUrlWithHash,
                        })
                      }
                    },
                    // eslint-disable-next-line no-shadow
                    onHtml: ({url}) => onSendSuccess({hash, url}),
                  })
                    .catch((error) => {
                      global.logger.error(error)
                      onSendError({
                        error: error?.message,
                        url: callbackUrlWithHash.href,
                      })
                    })
                    .finally(() => setIsSubmitting(false))
                } else {
                  setIsSubmitting(false)
                  global.logger.error(
                    'Invalid dna://send cb url',
                    urlLogContext(callbackUrl)
                  )
                }
              })
              .catch(({message}) => {
                setIsSubmitting(false)
                global.logger.error(message)
                onSendRawTxFailed(message)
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

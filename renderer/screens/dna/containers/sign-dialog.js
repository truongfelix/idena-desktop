/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Image, Stack, Text} from '@chakra-ui/react'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {SecondaryButton, PrimaryButton} from '../../../shared/components/button'
import {
  DnaDialog,
  DnaDialogAvatar,
  MediaDnaDialogStat,
  SimpleDnaDialogStat,
} from '../components'
import {
  signNonce,
  isReservedSignText,
  isValidUrl,
  appendParam,
  dnaCallbackSite,
} from '../utils'
import {DialogBody, DialogFooter} from '../../../shared/components/components'
import {GlobeIcon} from '../../../shared/components/icons'

export function DnaSignDialog({
  message,
  format,
  callbackUrl,
  faviconUrl,
  onSignError,
  onClose,
  ...props
}) {
  const {t} = useTranslation()

  const initialRef = React.useRef()

  const {address} = useIdentityState()

  const isValidCallbackUrl = isValidUrl(callbackUrl)

  // A sign-in or disconnect text is signed only by those flows (B-318).
  const isReserved = isReservedSignText(message)

  const {host: callbackHost, favicon: callbackFaviconUrl} = dnaCallbackSite(
    callbackUrl,
    faviconUrl
  )

  return (
    <DnaDialog
      initialFocusRef={initialRef}
      title={t('Confirm signature')}
      onClose={onClose}
      {...props}
    >
      <DialogBody>
        <Stack spacing={5}>
          <Text>{t('Please confirm that you want to sign the message')}</Text>
          <Stack spacing="px" borderRadius="lg" overflow="hidden">
            <MediaDnaDialogStat label={t('Website')} value={callbackHost}>
              {callbackFaviconUrl ? (
                <Image
                  alt=""
                  src={callbackFaviconUrl}
                  ignoreFallback
                  borderRadius="md"
                  h={10}
                  w={10}
                />
              ) : (
                <GlobeIcon color="blue.500" boxSize="10" />
              )}
            </MediaDnaDialogStat>
            <MediaDnaDialogStat label={t('My address')} value={address}>
              <DnaDialogAvatar address={address} />
            </MediaDnaDialogStat>
            <SimpleDnaDialogStat label={t('Message')} value={message} />
          </Stack>
          {isReserved && (
            <Text color="red.text">
              {t(
                'This text signs you in or out of a website. The app signs it only in its own sign-in and Disconnect, never here.'
              )}
            </Text>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
        <PrimaryButton
          maxH={8}
          maxW={48}
          overflow="hidden"
          wordBreak="break-all"
          ref={initialRef}
          isDisabled={isReserved}
          onClick={async () => {
            if (isReserved) return
            signNonce(message, format)
              .then((signature) => {
                if (isValidCallbackUrl) {
                  const callbackUrlWithSignature = appendParam(
                    callbackUrl,
                    'signature',
                    signature
                  )
                  global.openExternal(callbackUrlWithSignature.href)
                } else onSignError('Invalid callback URL')
              })
              .catch(({message: errorMessage}) => {
                global.logger.error(errorMessage)
                if (onSignError) onSignError(errorMessage)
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

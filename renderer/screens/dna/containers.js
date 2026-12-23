/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Alert,
  AlertTitle,
  Box,
  Flex,
  Image,
  Stack,
  Text,
  useDisclosure,
} from '@chakra-ui/react'
import {useIdentityState} from '../../shared/providers/identity-context'
import {
  findSite,
  loadConnectedSites,
  recordSignIn,
  saveConnectedSites,
  signInSite,
} from './connected-sites'
import {SecondaryButton, PrimaryButton} from '../../shared/components/button'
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
} from './components'
import {
  signIn,
  signNonce,
  isReservedSignText,
  isValidUrl,
  sendDna,
  DNA_SEND_CONFIRM_TRESHOLD,
  appendTxHash,
  handleCallbackUrl,
  appendParam,
  dnaCallbackSite,
  urlLogContext,
} from './utils'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  Input,
  Tooltip,
  FormControlWithLabel,
} from '../../shared/components/components'
import {callRpc, toLocaleDna} from '../../shared/utils/utils'
import {toHexString} from '../../shared/utils/buffers'
import {dnaToFloatString} from '../../shared/utils/dna'
import {bufferToHex} from '../../shared/utils/string'
import {useFormatDna} from '../../shared/hooks/hooks'
import {TxType} from '../../shared/types'
import {EarlierTransfersNote, useEarlierTransfers} from '../wallets/review'
import {Transaction} from '../../shared/models/transaction'
import {
  TransactionDetailsDrawer,
  TransactionDetailsLink,
} from '../wallets/containers'
import {
  DeleteIcon,
  ExclamationMarkIcon,
  GlobeIcon,
  InfoIcon,
} from '../../shared/components/icons'

export function DnaSignInDialog({
  token,
  authenticationEndpoint,
  nonceEndpoint,
  disconnectEndpoint,
  callbackUrl,
  faviconUrl,
  onSignInError,
  onClose,
  ...props
}) {
  const {t, i18n} = useTranslation()

  const initialRef = React.useRef()

  const {address} = useIdentityState()

  // Idena Connect (B-318): whether this account signed in to the site before, read each time the dialog opens (it
  // stays mounted between links) once the address is known, and kept while it closes; undefined: not read yet.
  const site = signInSite({
    authenticationEndpoint,
    nonceEndpoint,
    callbackUrl,
    disconnectEndpoint,
    faviconUrl,
  })
  const {host: callbackHost} = dnaCallbackSite(callbackUrl, faviconUrl)
  // The icon of the site that receives the signature (none: the globe).
  const siteFavicon = site.favicon
  const {isOpen} = props
  const [known, setKnown] = React.useState()
  React.useEffect(() => {
    if (isOpen && site.site && address)
      setKnown(findSite(loadConnectedSites(), site.site, address))
    else if (isOpen) setKnown(undefined)
  }, [address, isOpen, site.site])

  // One sign-in per click: the button waits for the site's answer.
  const [isSigningIn, setIsSigningIn] = React.useState(false)

  return (
    <DnaDialog
      initialFocusRef={initialRef}
      title={t('Login confirmation')}
      onClose={onClose}
      {...props}
    >
      <DialogBody>
        <Stack spacing={5}>
          <Text>
            {t(
              'Please confirm that you want to use your public address for the website login'
            )}
          </Text>
          <Stack spacing="px" borderRadius="lg" overflow="hidden">
            {/* The site that receives the signature: the one the person signs in to. */}
            <MediaDnaDialogStat
              label={t('Website')}
              value={site.host || callbackHost}
            >
              {siteFavicon ? (
                <Image
                  alt=""
                  src={siteFavicon}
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
            <SimpleDnaDialogStat label={t('Token')} value={token} />
          </Stack>
          {known !== undefined && (
            <Text color="muted" fontSize="sm">
              {known
                ? t(
                    'You signed in to {{host}} with this account before, last on {{date}}.',
                    {
                      host: site.host,
                      date: new Date(known.lastAt).toLocaleString(
                        i18n.language
                      ),
                    }
                  )
                : t('First sign-in to {{host}} with this account.', {
                    host: site.host,
                  })}
            </Text>
          )}
          {site.returnHost && (
            <Text color="red.text" fontSize="sm">
              {t(
                'After the sign-in you go to {{other}}, not {{host}}. Confirm only if you came here from {{host}}.',
                {host: site.host, other: site.returnHost}
              )}
            </Text>
          )}
          {site.nonceHost && (
            <Text color="red.text" fontSize="sm">
              {t(
                'The signature is sent to {{host}}, for a code asked of {{other}}. Confirm only if you trust {{host}}.',
                {host: site.host, other: site.nonceHost}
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
          // No sign-in before the account is read: the site would get no address.
          isDisabled={!address}
          isLoading={isSigningIn}
          onClick={async () => {
            if (isSigningIn) return
            setIsSigningIn(true)
            signIn(
              {token, address, nonceEndpoint, authenticationEndpoint},
              {
                siteError: ({named, site: other}) =>
                  t('This sign-in was made for {{named}}, not {{site}}', {
                    named,
                    site: other,
                  }),
              }
            )
              .then(() => {
                // The list of Idena Connect: the sign-in the site accepted.
                if (site.site)
                  saveConnectedSites(
                    recordSignIn(
                      loadConnectedSites(),
                      {
                        site: site.site,
                        address,
                        website: site.website,
                        disconnectEndpoint: site.disconnectEndpoint,
                      },
                      Date.now()
                    )
                  )
                if (isValidUrl(callbackUrl)) global.openExternal(callbackUrl)
                else onSignInError('Invalid callback URL')
              })
              .catch(({message}) => {
                global.logger.error(message)
                if (onSignInError) onSignInError(message)
              })
              .finally(() => {
                setIsSigningIn(false)
                onClose()
              })
          }}
        >
          {t('Confirm')}
        </PrimaryButton>
      </DialogFooter>
    </DnaDialog>
  )
}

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

export function DnaSendSucceededDialog({hash, url, ...props}) {
  const {t} = useTranslation()
  const detailsDisclosure = useDisclosure()
  return (
    <>
      <Dialog closeOnOverlayClick={false} closeOnEsc={false} {...props}>
        <DialogBody color="brandGray.500">
          <Stack spacing={5}>
            <Alert
              status="success"
              bg="green.010"
              borderRadius="lg"
              flexDirection="column"
              justifyContent="center"
              height={132}
            >
              <Stack spacing={2} align="center">
                <InfoIcon boxSize={8} mr={0} />
                <AlertTitle fontSize="lg" fontWeight={500}>
                  {t('Successfully sent')}
                </AlertTitle>
              </Stack>
            </Alert>
            <Stack spacing={1}>
              <Stack spacing={1} py={2}>
                <Box color="muted">{t('Tx hash')}</Box>
                <Box wordBreak="break-all" fontWeight={500}>
                  {hash}
                </Box>
              </Stack>
              <TransactionDetailsLink onClick={detailsDisclosure.onOpen}>
                {t('Show transaction details')}
              </TransactionDetailsLink>
            </Stack>
          </Stack>
        </DialogBody>
        <DialogFooter>
          {url ? (
            <PrimaryButton
              onClick={() => {
                global.openExternal(url)
                props.onClose()
              }}
            >
              {t('Continue')}
            </PrimaryButton>
          ) : (
            // eslint-disable-next-line react/destructuring-assignment
            <PrimaryButton onClick={props.onClose}>{t('Close')}</PrimaryButton>
          )}
        </DialogFooter>
      </Dialog>
      <TransactionDetailsDrawer hash={hash} {...detailsDisclosure} />
    </>
  )
}

export function DnaSendFailedDialog({
  error,
  url,
  onRetrySucceeded,
  onRetryFailed,
  ...props
}) {
  const {t} = useTranslation()
  return (
    <Dialog closeOnOverlayClick={false} closeOnEsc={false} {...props}>
      <DialogBody>
        <Stack spacing={5}>
          <Alert
            status="error"
            bg="red.010"
            borderRadius="lg"
            flexDirection="column"
            justifyContent="center"
            textAlign="center"
            minH={132}
          >
            <Stack align="center" spacing={1}>
              <DeleteIcon boxSize={10} mr={0} />
              <Stack spacing={1}>
                <AlertTitle fontSize="lg" fontWeight={500}>
                  {t('Something went wrong')}
                </AlertTitle>
                <Text color="muted" wordBreak="break-all">
                  {error}
                </Text>
              </Stack>
            </Stack>
          </Alert>
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton
          onClick={async () => {
            const requestedUrl = new URL(url)
            await handleCallbackUrl(url, 'json', {
              // eslint-disable-next-line no-shadow
              onJson: ({success, error, url}) => {
                if (success) {
                  onRetrySucceeded({
                    hash: requestedUrl.searchParams.get('tx'),
                    url: url ?? requestedUrl.href,
                  })
                } else {
                  onRetryFailed({
                    error:
                      error ??
                      t('{{url}} responded with an unknown format', {
                        url: requestedUrl.href,
                      }),
                    url: url ?? requestedUrl,
                  })
                }
              },
            }).catch((error) => {
              global.logger.error(error)
              onRetryFailed({
                error: error?.message,
                url,
              })
            })
          }}
        >
          {t('Retry')}
        </SecondaryButton>
        <PrimaryButton
          onClick={() => {
            props.onClose()
            global.openExternal(url)
          }}
        >
          {t('Open in browser')}
        </PrimaryButton>
      </DialogFooter>
    </Dialog>
  )
}

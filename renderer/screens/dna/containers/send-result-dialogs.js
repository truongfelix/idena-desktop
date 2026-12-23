/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {
  Alert,
  AlertTitle,
  Box,
  Stack,
  Text,
  useDisclosure,
} from '@chakra-ui/react'
import {SecondaryButton, PrimaryButton} from '../../../shared/components/button'
import {handleCallbackUrl} from '../utils'
import {
  Dialog,
  DialogBody,
  DialogFooter,
} from '../../../shared/components/components'
import {DeleteIcon, InfoIcon} from '../../../shared/components/icons'
import {TransactionDetailsDrawer} from '../../wallets/containers/transaction-details'
import {TransactionDetailsLink} from '../../wallets/containers/transaction-list'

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

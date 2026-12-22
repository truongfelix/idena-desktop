/* eslint-disable react/prop-types */
import * as React from 'react'
import {Alert, Box, Flex, HStack, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useQuery} from 'react-query'
import {ErrorDetails} from '../../shared/components/states'
import {Avatar} from '../../shared/components/components'
import {useIdentityState} from '../../shared/providers/identity-context'
import {strip} from '../../shared/utils/obj'
import {
  areSameCaseInsensitive,
  callRpc,
  toLocaleDna,
} from '../../shared/utils/utils'
import {useShownName} from '../social/components/profile-public'
import {earlierTransfers, transferSums} from './transfer'

/** What the account's transactions say of `to` (transfer.js), read each time it is asked. */
export function useEarlierTransfers({from, to}) {
  const {data, isLoading, isError} = useQuery(
    ['earlierTransfers', from, to],
    () =>
      earlierTransfers({from, to}, (page) =>
        callRpc('bcn_transactions', strip(page))
      ),
    {enabled: Boolean(from && to), retry: false, cacheTime: 0}
  )
  return {earlier: data, isLoading, isError}
}

/**
 * The fee of `transfer` as the node estimates it, its sums, and what is known of its address. `feeError` is why the
 * node gives no fee: often the reason it would refuse the transfer.
 */
export function useTransferReview(transfer) {
  const {balance} = useIdentityState()
  const {to, from, amount, payload} = transfer ?? {}
  const fee = useQuery(
    ['transferFee', from, to, amount, payload],
    async () => {
      const {txFee} = await callRpc('bcn_estimateTx', {
        to,
        from,
        amount,
        payload,
      })
      return txFee
    },
    {enabled: Boolean(transfer), retry: false, cacheTime: 0}
  )
  const history = useEarlierTransfers({from, to})
  return {
    fee: fee.data,
    feeError: fee.error,
    history,
    isLoading: fee.isLoading || history.isLoading,
    ...transferSums({amount, fee: fee.data, balance}),
  }
}

function Row({label, children, ...props}) {
  return (
    <Flex justify="space-between" align="baseline" {...props}>
      <Text color="muted" mr={4}>
        {label}
      </Text>
      <Text textAlign="right" wordBreak="break-word">
        {children}
      </Text>
    </Flex>
  )
}

function Note({tone, children}) {
  return (
    <Alert
      status={tone === 'danger' ? 'error' : 'warning'}
      bg={tone === 'danger' ? 'red.010' : 'orange.010'}
      borderWidth={1}
      borderColor={tone === 'danger' ? 'red.500' : 'orange.500'}
      borderRadius="md"
      px={3}
      py={2}
      display="block"
      fontSize="md"
    >
      {children}
    </Alert>
  )
}

/** Whether the account sent to this address before: people paste a wrong address, or one made to look right. */
export function EarlierTransfersNote({earlier, isError}) {
  const {t, i18n} = useTranslation()
  if (isError)
    return (
      <Text color="muted">
        {t('Your earlier transfers could not be read from the node.')}
      </Text>
    )
  if (!earlier) return null
  if (earlier.isKnown)
    return (
      <Text color="muted">
        {t('You sent to this address before, last on {{date}}.', {
          date: new Date(earlier.lastAt).toLocaleDateString(i18n.language),
        })}
      </Text>
    )
  if (earlier.lookalike)
    return (
      <Note tone="danger">
        {t(
          'This is not {{address}}, to which you sent before: it only looks like it. Someone may want you to mistake one for the other. Compare every character.',
          {address: earlier.lookalike, nsSeparator: '|'}
        )}
      </Note>
    )
  return (
    <Note>
      {t(
        'No earlier transfer from you to this address was found. Compare it with the one you were given: a transfer cannot be taken back.',
        {nsSeparator: '|'}
      )}
    </Note>
  )
}

/** The transfer as it will be sent, before it is. */
export function TransferReview({
  transfer: {to, from, amount, comment, name},
  review: {fee, feeError, history, isLoading, total, left, isTooMuch},
}) {
  const {t, i18n} = useTranslation()
  const dna = toLocaleDna(i18n.language)
  const knownName = useShownName(to)
  const shownName = name ?? knownName

  // The review takes the place of the form: the keyboard and a screen reader go on from it, not from the Send button,
  // which a second Enter would press.
  const ref = React.useRef()
  React.useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <Stack
      ref={ref}
      tabIndex={-1}
      _focus={{outline: 'none'}}
      role="group"
      aria-label={t('Check your transfer')}
      fontSize="md"
      spacing={5}
      mt={6}
    >
      <HStack spacing={3} align="center" bg="gray.50" borderRadius="lg" p={3}>
        <Avatar address={to} boxSize={10} />
        <Box minW={0}>
          <Text color="muted">{t('To')}</Text>
          {shownName && <Text fontWeight={500}>{shownName}</Text>}
          <Text fontFamily="mono" wordBreak="break-all" userSelect="text">
            {to}
          </Text>
        </Box>
      </HStack>

      {areSameCaseInsensitive(to, from) ? (
        <Note>{t('This is your own address.')}</Note>
      ) : (
        <EarlierTransfersNote {...history} />
      )}

      <Stack spacing={2}>
        <Row label={t('Amount')} fontWeight={500}>
          {dna(amount)}
        </Row>
        <Row label={t('Fee')}>
          {/* eslint-disable-next-line no-nested-ternary */}
          {fee ? `≈ ${dna(fee)}` : isLoading ? '…' : t('Not estimated')}
        </Row>
        {fee && <Row label={t('Total')}>{`≈ ${dna(total)}`}</Row>}
        {left !== null && !isTooMuch && (
          <Row label={t('Left in your wallet')}>{`≈ ${dna(left)}`}</Row>
        )}
        {comment && <Row label={t('Comment_transaction')}>{comment}</Row>}
      </Stack>

      {isTooMuch && (
        <Note tone="danger">
          {t('Your balance does not cover the amount and the fee.')}
        </Note>
      )}
      {feeError && !isTooMuch && (
        <Note>
          {t('The node could not estimate this transfer and may refuse it.')}
          <ErrorDetails error={feeError} mt={1} />
        </Note>
      )}
    </Stack>
  )
}

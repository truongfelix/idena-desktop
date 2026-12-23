/* eslint-disable react/prop-types */
import * as React from 'react'
import {Box, HStack, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {PrimaryButton, SecondaryButton} from '../../../shared/components/button'
import {
  Avatar,
  DrawerBody,
  DrawerFooter,
  Input,
} from '../../../shared/components/components'
import {
  WalletDrawer,
  WalletDrawerFormControl,
  WalletDrawerHeader,
  WalletDrawerHeaderIconBox,
} from '../components'
import {callRpc, isAddress} from '../../../shared/utils/utils'
import {TransferReview, useTransferReview} from '../review'
import {useRecipient} from '../../social/profile-hooks'
import {profilesEnabled} from '../../social/profiles'
import {memberStatus} from '../../social/vouching'
import {SendOutIcon} from '../../../shared/components/icons'
import {MAX_COMMENT_BYTES, commentBytes, commentPayload} from '../utils'
import {useTrackTx} from '../../../shared/hooks/use-node-query'

export function SendDnaDrawer({address, onSend, onFail, ...props}) {
  const {t} = useTranslation()
  const [toText, setToText] = React.useState('')
  const recipient = useRecipient(toText)

  const [state, dispatch] = React.useReducer(
    (prevState, {type, ...params}) => {
      switch (type) {
        case 'review':
          return {status: 'review', transfer: params.transfer}
        case 'submit':
        case 'mine':
          return {...prevState, ...params, status: 'pending'}
        // Not sent: the review stays, to try again or go back.
        case 'fail':
          return {...prevState, status: 'review'}
        case 'edit':
        case 'done':
          return {status: 'idle'}
        default:
          return prevState
      }
    },
    {status: 'idle'}
  )
  const {status, transfer, hash} = state

  const {onClose} = props

  const reset = React.useCallback(() => {
    dispatch({type: 'done'})
    setToText('')
  }, [])

  useTrackTx(hash, {
    onMined: React.useCallback(() => {
      reset()
      onClose()
    }, [onClose, reset]),
  })

  const isPending = status === 'pending'
  const isReviewing = status !== 'idle'

  const review = useTransferReview(transfer)

  const fail = (error) => {
    // eslint-disable-next-line no-unused-expressions
    onFail?.(error.message)
  }

  const reviewTransfer = (e) => {
    e.preventDefault()
    const {from, amount, comment} = Object.fromEntries(new FormData(e.target))
    // "@name" sends to its holder, as shown under the field; an address as typed.
    const to = recipient.address

    try {
      if (!to || !isAddress(to)) {
        throw new Error(`Incorrect 'To' address: ${toText}`)
      }

      if (!(amount > 0)) {
        throw new Error(`Incorrect Amount: ${amount}`)
      }

      const bytes = commentBytes(comment)
      if (bytes?.length > MAX_COMMENT_BYTES) {
        throw new Error(
          t('The comment is too long: {{count}} bytes at most.', {
            count: MAX_COMMENT_BYTES,
            nsSeparator: '|',
          })
        )
      }

      dispatch({
        type: 'review',
        transfer: {
          to,
          from,
          amount,
          payload: commentPayload(bytes),
          comment: comment.trim(),
          name:
            recipient.recipient.kind === 'name'
              ? `@${recipient.recipient.name}`
              : null,
        },
      })
    } catch (error) {
      fail(error)
    }
  }

  // Sends what the review shows, not what the fields hold now.
  const sendTransfer = async () => {
    if (isPending) return
    dispatch({type: 'submit'})
    const {to, from, amount, payload} = transfer
    try {
      const result = await callRpc('dna_sendTransaction', {
        to,
        from,
        amount,
        payload,
      })
      // eslint-disable-next-line no-unused-expressions
      onSend?.(result)
      dispatch({type: 'mine', hash: result})
    } catch (error) {
      dispatch({type: 'fail'})
      fail(error)
    }
  }

  return (
    <WalletDrawer
      isMining={isPending}
      {...props}
      onClose={() => {
        // A transfer on its way stays: opened again, the drawer still says so.
        if (!isPending) reset()
        onClose()
      }}
    >
      <WalletDrawerHeader
        title={isReviewing ? t('Check your transfer') : t('Send iDNA')}
      >
        <WalletDrawerHeaderIconBox colorScheme="red">
          <SendOutIcon color="red.500" />
        </WalletDrawerHeaderIconBox>
      </WalletDrawerHeader>
      <DrawerBody>
        {/* Kept while the review shows, for the way back. */}
        <Box mt="6" display={isReviewing ? 'none' : 'block'}>
          <form id="sendDna" onSubmit={reviewTransfer}>
            <Stack spacing="6">
              <WalletDrawerFormControl label={t('From')}>
                <Input name="from" defaultValue={address} isReadOnly />
              </WalletDrawerFormControl>
              <WalletDrawerFormControl label={t('To')}>
                <Input
                  name="to"
                  value={toText}
                  onChange={(e) => setToText(e.target.value)}
                  placeholder={
                    profilesEnabled
                      ? t('Enter an address or @name')
                      : t('Enter address')
                  }
                />
                <RecipientLine {...recipient} />
              </WalletDrawerFormControl>
              <WalletDrawerFormControl label={t('Amount, iDNA')}>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  name="amount"
                  placeholder={t('Enter amount')}
                />
              </WalletDrawerFormControl>
              <WalletDrawerFormControl label={t('Comment (optional)')}>
                <Input
                  name="comment"
                  placeholder={t('For example, an invoice number')}
                />
                <Text fontSize="sm" color="muted">
                  {t(
                    'Anyone can read it on the chain. A longer comment costs a slightly higher fee.'
                  )}
                </Text>
              </WalletDrawerFormControl>
            </Stack>
          </form>
        </Box>
        {isReviewing && <TransferReview transfer={transfer} review={review} />}
      </DrawerBody>
      <DrawerFooter>
        {isReviewing ? (
          <HStack spacing={2}>
            <SecondaryButton
              isDisabled={isPending}
              onClick={() => dispatch({type: 'edit'})}
            >
              {t('Back')}
            </SecondaryButton>
            <PrimaryButton
              isDisabled={review.isLoading || review.isTooMuch}
              isLoading={isPending}
              loadingText={t('Sending')}
              onClick={sendTransfer}
            >
              {t('Send')}
            </PrimaryButton>
          </HStack>
        ) : (
          <PrimaryButton type="submit" form="sendDna">
            {t('Continue')}
          </PrimaryButton>
        )}
      </DrawerFooter>
    </WalletDrawer>
  )
}

/**
 * Under the "To" field, for "@name": whom it sends to (the robot, the whole address and the identity state), or why
 * it cannot (nobody holds the name, or its holder is out of good standing: a hidden name can change hands).
 */
function RecipientLine({recipient, resolved, isLoading, isError}) {
  const {t} = useTranslation()
  if (recipient.kind !== 'name') return null
  let text
  if (isLoading) text = t('Looking up @{{name}}…', {name: recipient.name})
  else if (isError)
    text = t('The node did not answer for @{{name}}.', {name: recipient.name})
  else if (!resolved?.holder)
    text = t('Nobody holds @{{name}}.', {name: recipient.name})
  else if (!resolved.profile?.inStanding)
    text = t(
      'The holder of @{{name}} is neither validated nor vouched for: the name is hidden and may change hands. Send to an address.',
      {name: recipient.name, nsSeparator: '|'}
    )
  if (text)
    return (
      <Text mt={2} fontSize="sm" color={isLoading ? 'muted' : 'red.text'}>
        {text}
      </Text>
    )
  return (
    <HStack mt={2} spacing={2} align="center">
      <Avatar address={resolved.holder} boxSize={8} />
      <Box minW={0}>
        <Text fontSize="sm" fontFamily="mono" wordBreak="break-all">
          {resolved.holder}
        </Text>
        <Text fontSize="sm" color="muted">
          {t(memberStatus(resolved.profile.state, resolved.profile))}
        </Text>
      </Box>
    </HStack>
  )
}

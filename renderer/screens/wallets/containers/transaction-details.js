/* eslint-disable react/prop-types */
import {Box, Button, Flex, Stack, Text, useClipboard} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {ErrorDetails, LoadingRows} from '../../../shared/components/states'
import {
  Drawer,
  DrawerBody,
  SmallText,
  TextLink,
} from '../../../shared/components/components'
import {WalletDrawerHeader, WalletDrawerHeaderIconBox} from '../components'
import {toLocaleDna} from '../../../shared/utils/utils'
import {ReceiveIcon, SendOutIcon} from '../../../shared/components/icons'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {txTypeName} from '../../history/utils'
import {useTransactionDetails} from '../hooks'
import {TxStatus, hasPayload} from '../utils'

const txStatusColors = {
  [TxStatus.Mining]: 'orange.text',
  [TxStatus.Confirmed]: 'green.text',
  [TxStatus.Failed]: 'red.text',
  [TxStatus.Unknown]: 'muted',
}

function TransactionStatusText({status}) {
  const {t} = useTranslation()

  const texts = {
    [TxStatus.Mining]: t('Mining...'),
    [TxStatus.Confirmed]: t('Confirmed'),
    [TxStatus.Failed]: t('Smart contract failed'),
    [TxStatus.Unknown]: t('Not found'),
  }

  return (
    <Text color={txStatusColors[status]} fontWeight={500}>
      {texts[status]}
    </Text>
  )
}

function TransactionDetail({label, action, children, ...props}) {
  return (
    <Stack spacing={1} {...props}>
      <Flex align="center" justify="space-between">
        <Text color="muted">{label}</Text>
        {action}
      </Flex>
      <Box fontWeight={500} wordBreak="break-all">
        {children}
      </Box>
    </Stack>
  )
}

// Opens My Idena for the address, read-only (onClick closes the drawer: on My Idena only the query changes).
function TransactionAddress({address, onClick}) {
  const {t} = useTranslation()
  const {address: ownAddress} = useIdentityState()

  return (
    <Stack spacing={0}>
      <TextLink
        href={`/home?address=${address}`}
        fontFamily="mono"
        onClick={onClick}
      >
        {address}
      </TextLink>
      {address?.toLowerCase() === ownAddress?.toLowerCase() && (
        <SmallText>{t('Your address')}</SmallText>
      )}
    </Stack>
  )
}

function CopyButton({value}) {
  const {t} = useTranslation()
  const {hasCopied, onCopy} = useClipboard(value)

  return (
    <Button
      variant="link"
      colorScheme="blue"
      fontWeight={500}
      _hover={null}
      _active={null}
      onClick={onCopy}
    >
      {hasCopied ? t('Copied') : t('Copy')}
    </Button>
  )
}

// A transaction as the own node knows it, for the transaction lists (wallets, history) and the dna:// send result.
export function TransactionDetailsDrawer({hash, ...props}) {
  const {t, i18n} = useTranslation()

  const {address: ownAddress} = useIdentityState()

  const {tx, block, receipt, status, isLoading, isError, error} =
    useTransactionDetails(hash, {enabled: props.isOpen})

  const formatDna = toLocaleDna(i18n.language)

  const isSent = tx?.from?.toLowerCase() === ownAddress?.toLowerCase()
  const isMining = status === TxStatus.Mining

  return (
    <Drawer {...props}>
      <WalletDrawerHeader title={tx ? t(txTypeName(tx)) : t('Transaction')}>
        <WalletDrawerHeaderIconBox colorScheme={isSent ? 'red' : 'blue'}>
          {isSent ? (
            <SendOutIcon color="red.500" />
          ) : (
            <ReceiveIcon color="blue.500" />
          )}
        </WalletDrawerHeaderIconBox>
      </WalletDrawerHeader>
      <DrawerBody>
        <Stack spacing={5} mt={2} pb={6}>
          {/* eslint-disable-next-line no-nested-ternary */}
          {isLoading ? (
            <LoadingRows count={1} h={5} />
          ) : isError ? (
            <Stack spacing={1}>
              <Text color="red.text">
                {t('The transaction could not be read from your node.')}
              </Text>
              <ErrorDetails error={error} />
            </Stack>
          ) : (
            status && <TransactionStatusText status={status} />
          )}

          {status === TxStatus.Unknown && (
            <Text color="muted">
              {t(
                'Your node has no transaction with this hash. A transaction that was never mined leaves the mempool after a while.'
              )}
            </Text>
          )}

          <TransactionDetail
            label={t('Tx hash')}
            action={<CopyButton value={hash} />}
          >
            <Text fontFamily="mono">{hash}</Text>
          </TransactionDetail>

          {tx && (
            <>
              {!isMining && (
                <TransactionDetail label={t('Date')}>
                  {tx.timestamp
                    ? new Date(tx.timestamp * 1000).toLocaleString(
                        i18n.language,
                        {dateStyle: 'medium', timeStyle: 'medium'}
                      )
                    : '\u2013'}
                </TransactionDetail>
              )}
              {!isMining && (
                <TransactionDetail label={t('Block')}>
                  {block ? (
                    `#${block.height}`
                  ) : (
                    <Text fontFamily="mono">{tx.blockHash}</Text>
                  )}
                </TransactionDetail>
              )}
              <TransactionDetail label={t('Epoch')}>
                #{tx.epoch}
              </TransactionDetail>
              <TransactionDetail label={t('From')}>
                <TransactionAddress address={tx.from} onClick={props.onClose} />
              </TransactionDetail>
              {tx.to && (
                <TransactionDetail label={t('To')}>
                  <TransactionAddress address={tx.to} onClick={props.onClose} />
                </TransactionDetail>
              )}
              <TransactionDetail label={t('Amount')}>
                {formatDna(tx.amount)}
              </TransactionDetail>
              {Number(tx.tips) > 0 && (
                <TransactionDetail label={t('Tips')}>
                  {formatDna(tx.tips)}
                </TransactionDetail>
              )}
              {isMining ? (
                <TransactionDetail label={t('Fee limit')}>
                  {formatDna(tx.maxFee)}
                </TransactionDetail>
              ) : (
                <TransactionDetail label={t('Fee')}>
                  {formatDna(tx.usedFee)}
                </TransactionDetail>
              )}
              <TransactionDetail label={t('Nonce')}>
                {tx.nonce}
              </TransactionDetail>
              {tx.type === 'kill' && (
                <Text color="muted">
                  {t(
                    'The stake moved to the balance, except its locked part, which was burnt.'
                  )}
                </Text>
              )}
            </>
          )}

          {receipt && (
            <>
              {receipt.contract && receipt.contract !== tx?.to && (
                <TransactionDetail label={t('Smart contract')}>
                  <TransactionAddress
                    address={receipt.contract}
                    onClick={props.onClose}
                  />
                </TransactionDetail>
              )}
              {receipt.method && (
                <TransactionDetail label={t('Method')}>
                  {receipt.method}
                </TransactionDetail>
              )}
              <TransactionDetail label={t('Gas used')}>
                {receipt.gasUsed}
              </TransactionDetail>
              {receipt.error && (
                <TransactionDetail label={t('Error')}>
                  <Text color="red.text">{receipt.error}</Text>
                </TransactionDetail>
              )}
            </>
          )}

          {hasPayload(tx?.payload) && (
            <TransactionDetail
              label={t('Payload')}
              action={<CopyButton value={tx.payload} />}
            >
              <Text
                fontFamily="mono"
                fontSize="sm"
                fontWeight="normal"
                maxH={24}
                overflowY="auto"
              >
                {tx.payload}
              </Text>
            </TransactionDetail>
          )}
        </Stack>
      </DrawerBody>
    </Drawer>
  )
}

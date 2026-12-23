/* eslint-disable react/prop-types */
import {Box, Button, Flex, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Avatar, SmallText, Tooltip} from '../../../shared/components/components'
import {useShownName} from '../../social/components/profile-public'
import {
  Table,
  TableCol,
  TableHeaderCol,
  TableRow,
} from '../../../shared/components/table'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ExclamationMarkIcon,
} from '../../../shared/components/icons'
import {useFormatDna} from '../../../shared/hooks/hooks'

/** Who a transaction's other side is: one of the account's wallets, a contract, a person's name, or an address. */
function CounterpartyKind({tx}) {
  const {t} = useTranslation()
  const name = useShownName(tx.receipt ? null : tx.counterParty)
  if (tx.counterPartyWallet)
    return `${t('wallet')} ${
      tx.counterPartyWallet.isStake ? t('Stake') : t('Main')
    }`
  if (tx.receipt) return t('smart contract')
  return name || t('address')
}

// A link-styled button that opens a transaction's details drawer (shows the hash unless given a text).
export function TransactionDetailsLink({
  hash,
  w,
  isTruncated,
  children,
  ...props
}) {
  return (
    <Button
      variant="link"
      colorScheme="brandBlue"
      fontWeight={500}
      alignSelf="flex-start"
      _hover={{background: 'transparent'}}
      _focus={{outline: 'none'}}
      {...props}
    >
      <Text as="span" width={w} isTruncated={isTruncated}>
        {children || hash}
      </Text>
    </Button>
  )
}

export function WalletTransactionList({txs = [], onOpenTransaction}) {
  const {t} = useTranslation(['translation', 'error'])

  const formatDna = useFormatDna({maximumFractionDigits: 5})

  return (
    <Table>
      <thead>
        <TableRow>
          <TableHeaderCol style={{width: '144px'}}>
            {t('Transaction')}
          </TableHeaderCol>
          <TableHeaderCol style={{width: '240px'}}>
            {t('Address')}
          </TableHeaderCol>
          <TableHeaderCol>{t('Amount, iDNA')}</TableHeaderCol>
          <TableHeaderCol>{t('Date')}</TableHeaderCol>
        </TableRow>
      </thead>
      <tbody>
        {txs.map((tx, k) => (
          <TableRow key={k}>
            <TableCol>
              <WalletTxStatus tx={tx} />
            </TableCol>
            <TableCol>
              {(!tx.to && '\u2013') || (
                <Stack isInline spacing="3" align="center">
                  <Avatar
                    address={tx.counterParty}
                    boxSize={8}
                    bg="surface"
                    border="solid 1px"
                    borderColor="gray.016"
                  />
                  <Box w="48">
                    <Text fontWeight={500} whiteSpace="nowrap">
                      {tx.direction === 'Sent' ? t('To') : t('From')}{' '}
                      <CounterpartyKind tx={tx} />
                    </Text>
                    <SmallText fontWeight={500} isTruncated>
                      {tx.counterParty}
                    </SmallText>
                  </Box>
                </Stack>
              )}
            </TableCol>

            <TableCol>
              <Text
                color={tx.signAmount < 0 ? 'red.text' : 'brandGray.500'}
                fontWeight={500}
                overflowWrap="break-word"
              >
                {/* eslint-disable-next-line no-nested-ternary */}
                {tx.type === 'kill'
                  ? t('Stake moved to balance')
                  : // eslint-disable-next-line no-nested-ternary
                  Number(tx.amount) === 0
                  ? '\u2013'
                  : tx.direction === 'Sent'
                  ? -tx.amount
                  : tx.amount}
              </Text>

              <Box fontWeight={500}>
                {!tx.isMining || tx.maxFee === '0' ? (
                  // eslint-disable-next-line react/jsx-no-useless-fragment
                  <>
                    {Number(tx.usedFee) > 0 && (
                      <SmallText>
                        {t('Fee')} {formatDna(tx.usedFee)}
                      </SmallText>
                    )}
                  </>
                ) : (
                  <SmallText>
                    {t('Fee limit')} {tx.maxFee}
                  </SmallText>
                )}
              </Box>
            </TableCol>

            <TableCol>
              <Text as="span" fontWeight={500}>
                {!tx.timestamp
                  ? '\u2013'
                  : new Date(tx.timestamp * 1000).toLocaleString([], {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
              </Text>
              <SmallText>
                {t('Transaction')}:
                <TransactionDetailsLink
                  hash={tx.hash}
                  fontSize="sm"
                  isTruncated
                  w="24"
                  onClick={() => onOpenTransaction(tx.hash)}
                />
              </SmallText>
            </TableCol>
          </TableRow>
        ))}
      </tbody>
    </Table>
  )
}

function WalletTxStatus({
  tx: {direction, isMining, typeName, wallet, receipt},
}) {
  const {t} = useTranslation()

  const txColorAccent = direction === 'Sent' ? 'red' : 'blue'

  return (
    <Stack isInline>
      <Flex
        align="center"
        justify="center"
        alignSelf="center"
        bg={isMining ? 'muted' : `${txColorAccent}.012`}
        color={isMining ? 'muted' : `${txColorAccent}.500`}
        borderRadius="lg"
        minH={8}
        minW={8}
      >
        {direction === 'Sent' ? (
          <ArrowUpIcon boxSize="5" />
        ) : (
          <ArrowDownIcon boxSize="5" />
        )}
      </Flex>
      <Box>
        <Text color="brandGray.500" fontWeight={500}>
          {typeName}
        </Text>
        <SmallText fontWeight={500}>
          {wallet && (wallet.isStake ? t('Stake') : t('Main'))}
        </SmallText>
        <Box fontWeight={500}>
          {isMining ? (
            <SmallText color="orange.text" fontWeight={500}>
              {t('Mining...')}
            </SmallText>
          ) : (
            <Stack isInline spacing={1} align="center">
              {receipt?.error && (
                <Tooltip
                  label={`${t('Smart contract failed')}: ${receipt?.error}`}
                >
                  <ExclamationMarkIcon boxSize="5" color="red.500" />
                </Tooltip>
              )}
            </Stack>
          )}
        </Box>
      </Box>
    </Stack>
  )
}

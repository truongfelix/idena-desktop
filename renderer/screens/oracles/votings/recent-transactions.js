/* eslint-disable react/prop-types */
import React from 'react'
import {Stack, Box, Text, Flex} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {SmallText} from '../../../shared/components/components'
import {toLocaleDna, areSameCaseInsensitive} from '../../../shared/utils/utils'
import {
  Table,
  TableCol,
  TableHeaderCol,
  TableRow,
} from '../../../shared/components/table'
import {ContractTransactionType, ContractCallMethod} from './types'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CoinsLgIcon,
} from '../../../shared/components/icons'
import {FillCenter} from '../../../shared/components/fill'
import {useFormatDna} from '../../../shared/hooks/hooks'

export function RecentTransactions({balanceUpdates, address}) {
  const {t, i18n} = useTranslation()

  const formatDna = useFormatDna()

  return (
    <Stack spacing={5}>
      <Box>
        <Text fontWeight={500}>{t('Recent transactions')}</Text>
      </Box>
      <Table style={{tableLayout: 'fixed', fontWeight: 500}}>
        <thead>
          <TableRow>
            <TableHeaderCol>{t('Transaction')}</TableHeaderCol>
            <TableHeaderCol>{t('Date and time')}</TableHeaderCol>
            <TableHeaderCol className="text-right">
              {t('Amount')}
            </TableHeaderCol>
          </TableRow>
        </thead>
        <tbody>
          {balanceUpdates.map(
            ({
              hash,
              type,
              timestamp,
              from,
              amount,
              fee,
              tips,
              balanceChange = 0,
              contractCallMethod,
            }) => {
              const isSender = areSameCaseInsensitive(from, address)

              // Amounts are decimal strings: add them as numbers. The sender pays the fee and
              // the tips; the others only get what the voting paid them.
              const txCost =
                (isSender ? -Number(amount) : 0) + Number(balanceChange)
              const totalTxCost =
                txCost - (isSender ? Number(fee) + Number(tips) : 0)

              const isCredit = totalTxCost > 0

              const color =
                // eslint-disable-next-line no-nested-ternary
                totalTxCost === 0
                  ? 'brandGray.500'
                  : isCredit
                  ? 'blue.500'
                  : 'red.text'

              return (
                <TableRow key={hash}>
                  <TableCol>
                    <Stack isInline>
                      <Flex
                        align="center"
                        justify="center"
                        bg={isCredit ? 'blue.012' : 'red.012'}
                        color={color}
                        borderRadius="lg"
                        minH={8}
                        minW={8}
                      >
                        {isSender ? (
                          <ArrowUpIcon boxSize={5} />
                        ) : (
                          <ArrowDownIcon boxSize="5" />
                        )}
                      </Flex>
                      <Box isTruncated>
                        {contractCallMethod ? (
                          <Text>{ContractCallMethod[contractCallMethod]}</Text>
                        ) : (
                          <Text>{ContractTransactionType[type]}</Text>
                        )}
                        <SmallText isTruncated title={from}>
                          {hash}
                        </SmallText>
                      </Box>
                    </Stack>
                  </TableCol>
                  <TableCol>
                    <Text>{new Date(timestamp).toLocaleString()}</Text>
                  </TableCol>
                  <TableCol className="text-right">
                    <Text color={color} overflowWrap="break-word">
                      {toLocaleDna(i18n.language, {
                        signDisplay: 'exceptZero',
                      })(txCost)}
                    </Text>
                    {isSender && (
                      <SmallText>
                        {t('Fee')} {formatDna(Number(fee) + Number(tips))}
                      </SmallText>
                    )}
                  </TableCol>
                </TableRow>
              )
            }
          )}
          {balanceUpdates.length === 0 && (
            <tr>
              <td colSpan={3}>
                <FillCenter py={12}>
                  <Stack spacing={4} align="center">
                    <CoinsLgIcon boxSize="20" color="gray.300" />
                    <Text color="muted">{t('No transactions')}</Text>
                  </Stack>
                </FillCenter>
              </td>
            </tr>
          )}
        </tbody>
      </Table>
    </Stack>
  )
}

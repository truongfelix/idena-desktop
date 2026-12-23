/* eslint-disable react/prop-types */
import React from 'react'
import {Stack, Box, Text, Stat, StatNumber, StatLabel} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {Tooltip} from '../../../shared/components/components'
import {IconButton2} from '../../../shared/components/button'
import {toPercent} from '../../../shared/utils/utils'
import {AsideStat, VotingAuthor} from './components'
import {quorumVotesCount, isKnownAmount} from './utils'
import {
  AddFundIcon,
  RefreshIcon,
  StarIcon,
} from '../../../shared/components/icons'
import {useFormatDna} from '../../../shared/hooks/hooks'

// The side column of a voting's page: prize pool, deposit, rewards, author and voting rules.
export function VotingFacts({
  isClosed,
  isMaxWinnerThreshold,
  estimatedTotalReward,
  votingMinPayment,
  estimatedOracleReward,
  estimatedMaxOracleReward,
  issuer,
  committeeSize,
  quorum,
  winnerThreshold,
  totalReward,
  onRefresh,
  onAddFund,
}) {
  const {t} = useTranslation()

  const formatDna = useFormatDna()

  const formatPrizePool = useFormatDna({
    maximumFractionDigits: 4,
  })

  return (
    <Box mt={3}>
      <Box mt={-2} mb={4}>
        <IconButton2
          icon={<RefreshIcon />}
          px={1}
          pr={3}
          _focus={null}
          onClick={onRefresh}
        >
          {t('Refresh')}
        </IconButton2>
      </Box>
      {!isClosed && (
        <Stat mb={8}>
          <StatLabel as="div" color="muted" fontSize="md">
            <Stack isInline spacing={2} align="center">
              <StarIcon boxSize="4" color="white" />
              <Text fontWeight={500}>{t('Prize pool')}</Text>
            </Stack>
          </StatLabel>
          <StatNumber fontSize="base" fontWeight={500}>
            {formatPrizePool(estimatedTotalReward)}
          </StatNumber>
          <Box mt={1}>
            <IconButton2 icon={<AddFundIcon />} onClick={onAddFund}>
              {t('Add funds')}
            </IconButton2>
          </Box>
        </Stat>
      )}
      <Stack spacing={6}>
        {!isClosed && (
          <Stat>
            <StatLabel color="muted" fontSize="md">
              <Tooltip
                label={
                  // eslint-disable-next-line no-nested-ternary
                  Number(votingMinPayment) > 0
                    ? isMaxWinnerThreshold
                      ? t('Deposit will be refunded')
                      : t(
                          'Deposit will be refunded if your vote matches the majority'
                        )
                    : t('Free voting')
                }
                placement="top"
              >
                <Text
                  as="span"
                  borderBottom="dotted 1px"
                  borderBottomColor="muted"
                  cursor="help"
                >
                  {t('Voting deposit')}
                </Text>
              </Tooltip>
            </StatLabel>
            <StatNumber fontSize="base" fontWeight={500}>
              {formatDna(votingMinPayment)}
            </StatNumber>
          </Stat>
        )}
        {!isClosed && (
          <Stat>
            <StatLabel color="muted" fontSize="md">
              <Tooltip
                label={t('Including your Voting deposit')}
                placement="top"
              >
                <Text
                  as="span"
                  borderBottom="dotted 1px"
                  borderBottomColor="muted"
                  cursor="help"
                >
                  {t('Min reward')}
                </Text>
              </Tooltip>
            </StatLabel>
            <StatNumber fontSize="base" fontWeight={500}>
              {formatDna(estimatedOracleReward)}
            </StatNumber>
          </Stat>
        )}
        {!isClosed && (
          <Stat>
            <StatLabel color="muted" fontSize="md">
              {isMaxWinnerThreshold ? (
                <Text as="span">{t('Your max reward')}</Text>
              ) : (
                <Tooltip
                  label={t(`Including a share of minority voters' deposit`)}
                  placement="top"
                >
                  <Text
                    as="span"
                    borderBottom="dotted 1px"
                    borderBottomColor="muted"
                    cursor="help"
                  >
                    {t('Max reward')}
                  </Text>
                </Tooltip>
              )}
            </StatLabel>
            <StatNumber fontSize="base" fontWeight={500}>
              {formatDna(estimatedMaxOracleReward)}
            </StatNumber>
          </Stat>
        )}
        <VotingAuthor address={issuer} />
        <AsideStat
          label={t('Committee size')}
          value={t('{{committeeSize}} oracles', {committeeSize})}
        />
        <AsideStat
          label={t('Quorum required')}
          value={t('{{count}} votes', {
            count: quorumVotesCount({quorum, committeeSize}),
          })}
        />
        <AsideStat
          label={t('Majority threshold')}
          value={
            isMaxWinnerThreshold ? t('N/A') : toPercent(winnerThreshold / 100)
          }
        />
        {isClosed && isKnownAmount(totalReward) && (
          <AsideStat label={t('Prize paid')} value={formatDna(totalReward)} />
        )}
      </Stack>
    </Box>
  )
}

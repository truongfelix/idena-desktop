/* eslint-disable react/prop-types */
import {Box, Flex, Stack, Stat, StatLabel, StatNumber} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {WalletCardMenu, WalletCardMenuItem} from '../components'
import {toLocaleDna} from '../../../shared/utils/utils'
import {
  LockIcon,
  ReceiveIcon,
  SendOutIcon,
} from '../../../shared/components/icons'

export function TotalAmount({amount}) {
  const {t, i18n} = useTranslation()

  return (
    <Stack spacing={1}>
      <Stat as={Stack} spacing="1px">
        <StatLabel color="muted" fontSize="md">
          {t('Total amount')}
        </StatLabel>
        <StatNumber
          color="brandGray.500"
          fontSize="lg"
          fontWeight={500}
          lineHeight="short"
        >
          {toLocaleDna(i18n.language)(amount)}
        </StatNumber>
      </Stat>
    </Stack>
  )
}

export function WalletCard({
  wallet: {balance, address, isStake},
  isSelected,
  onSend,
  onReceive,
  ...props
}) {
  const {t, i18n} = useTranslation()

  return (
    <Flex
      direction="column"
      justify="space-between"
      bg="gray.50"
      borderRadius="lg"
      p="4"
      pl="5"
      h="32"
      w="56"
      position="relative"
      {...props}
    >
      <Stack spacing={1}>
        <Flex justify="space-between" align="center">
          <Box fontWeight={500}>{isStake ? t('Stake') : t('Main')}</Box>
          {isStake ? (
            <LockIcon boxSize="4" color="muted" />
          ) : (
            <WalletCardMenu>
              <WalletCardMenuItem
                icon={<SendOutIcon boxSize="4" color="blue.500" />}
                onClick={onSend}
              >
                {t('Send')}
              </WalletCardMenuItem>
              <WalletCardMenuItem
                icon={<ReceiveIcon boxSize="4" color="blue.500" />}
                onClick={onReceive}
              >
                {t('Receive')}
              </WalletCardMenuItem>
            </WalletCardMenu>
          )}
        </Flex>
        <Box color="muted" isTruncated>
          {address}
        </Box>
      </Stack>
      <Stack spacing={1}>
        <Box color="muted">{t('Balance')}</Box>
        <Box fontWeight={500}>{toLocaleDna(i18n.language)(balance)}</Box>
      </Stack>
      {isSelected && (
        <Box
          position="absolute"
          left={-1}
          top={-1}
          right={-1}
          bottom={-1}
          boxShadow="0 0 0 4px rgba(87, 143, 255, 0.25), 0 0 0 1px rgb(var(--idena-blue)), inset 0 0 0 1px rgb(var(--idena-blue));"
          borderRadius="xl"
        />
      )}
    </Flex>
  )
}

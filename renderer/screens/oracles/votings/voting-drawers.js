/* eslint-disable no-nested-ternary */
/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Stack} from '@chakra-ui/react'
import {toLocaleDna} from '../../../shared/utils/utils'
import {DrawerFooter, Input} from '../../../shared/components/components'
import {PrimaryButton} from '../../../shared/components/button'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {humanizeDuration} from './utils'
import {
  AddFundIcon,
  OracleIcon,
  SendOutIcon,
} from '../../../shared/components/icons'
import {AdDrawer} from '../ads/containers'
import {DnaInput} from './number-inputs'
import {
  OracleDrawerHeader,
  OracleDrawerBody,
  OracleFormControl,
  OracleFormHelper,
  OracleFormHelperText,
  OracleFormHelperSmall,
} from './drawer-parts'

export function AddFundDrawer({
  from,
  to,
  available,
  ownerFee,
  isLoading,
  onAddFund,
  ownerDeposit,
  rewardsFund,
  balance,
  ...props
}) {
  const {t, i18n} = useTranslation()

  const toDna = toLocaleDna(i18n.language, {maximumFractionDigits: 4})

  const [amount, setAmount] = React.useState(0)

  const rewardGap = Math.max(0, ownerDeposit + rewardsFund - balance)

  const cleanRewards = Math.min(amount, rewardGap)

  const currentOwnerFee = (Math.max(0, amount - cleanRewards) * ownerFee) / 100

  const dirtyRewards = Math.max(0, amount - cleanRewards - currentOwnerFee)

  const currentOracleRewards = cleanRewards + dirtyRewards

  return (
    <AdDrawer isMining={isLoading} {...props}>
      <OracleDrawerHeader icon={AddFundIcon}>
        {t('Add fund')}
      </OracleDrawerHeader>
      <OracleDrawerBody>
        <form
          id="addFund"
          onSubmit={(e) => {
            e.preventDefault()

            onAddFund({amount, from})
          }}
        >
          <OracleFormControl label={t('Transfer from')}>
            <Input name="fromInput" defaultValue={from} isDisabled />
            <OracleFormHelper label={t('Available')} value={toDna(available)} />
          </OracleFormControl>
          <OracleFormControl label={t('To address')}>
            <Input isDisabled value={to} />
          </OracleFormControl>
          <OracleFormControl label={t('Amount')}>
            <DnaInput
              name="amountInput"
              value={amount}
              onChange={(e) => {
                setAmount(Number(e.target.value))
              }}
            />
            <OracleFormHelper
              label={t('Oracle rewards')}
              value={toDna(currentOracleRewards)}
            />
            <OracleFormHelper
              label={t('Owner fee')}
              value={toDna(currentOwnerFee)}
            />
          </OracleFormControl>
        </form>
      </OracleDrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="addFund"
          isLoading={isLoading}
          loadingText={t('Sending')}
        >
          {t('Send')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

export function VoteDrawer({
  option,
  from,
  to,
  deposit = 0,
  publicVotingDuration,
  finishDate,
  finishCountingDate,
  isLoading,
  onVote,
  ...props
}) {
  const {t, i18n} = useTranslation()

  const {balance} = useIdentityState()

  const toDna = toLocaleDna(i18n.language, {maximumFractionDigits: 4})

  return (
    <AdDrawer isMining={isLoading} isCloseable={!isLoading} {...props}>
      <OracleDrawerHeader icon={SendOutIcon} colorScheme="blue">
        {t('Voting')}: {option}
      </OracleDrawerHeader>
      <Box flex={1} overflowY="auto" mx={-30} px={30}>
        <OracleDrawerBody>
          <OracleFormControl label={t('Transfer from')}>
            <Input defaultValue={from} isDisabled />
            <OracleFormHelper label={t('Available')} value={toDna(balance)} />
          </OracleFormControl>
          <OracleFormControl label={t('To address')}>
            <Input isDisabled value={to} />
          </OracleFormControl>
          <OracleFormControl label={t('Voting Deposit, iDNA')}>
            <Input isDisabled value={deposit} />
          </OracleFormControl>
          <Stack spacing={2} bg="gray.50" borderRadius="md" py={5} px={6}>
            <OracleFormHelperSmall
              label={t('Vote counting')}
              value={t('About {{duration}}', {
                duration: humanizeDuration(publicVotingDuration),
              })}
            />
            <OracleFormHelperSmall
              label={t('Start counting')}
              value={new Date(finishDate).toLocaleString()}
            />
            <OracleFormHelperSmall
              label={t('End counting')}
              value={new Date(finishCountingDate).toLocaleString()}
            />
          </Stack>
          <OracleFormHelperText mt={0}>
            {t(
              'To get a reward for the voting you must be online at least once during the period of vote counting'
            )}
          </OracleFormHelperText>
        </OracleDrawerBody>
      </Box>
      <DrawerFooter>
        <PrimaryButton
          isLoading={isLoading}
          loadingText={t('Publishing')}
          onClick={onVote}
        >
          {t('Send')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

export function ProlongDrawer({
  isLoading,
  from,
  available,
  onProlong,
  ...props
}) {
  const {t, i18n} = useTranslation()

  return (
    <AdDrawer isMining={isLoading} isCloseable={!isLoading} {...props}>
      <OracleDrawerHeader icon={OracleIcon}>
        {t('Prolong Oracle Voting')}
      </OracleDrawerHeader>
      <OracleDrawerBody
        as="form"
        id="prolongVoting"
        onSubmit={(e) => {
          e.preventDefault()
          const {fromInput} = e.target.elements
          onProlong({
            from: fromInput.value,
          })
        }}
      >
        <OracleFormHelperText>
          {t('Prolong the voting in order to select a new voting committee')}
        </OracleFormHelperText>

        <OracleFormControl label={t('Transfer from')}>
          <Input name="fromInput" defaultValue={from} isDisabled />
          <OracleFormHelper
            label={t('Available')}
            value={toLocaleDna(i18n.language)(available)}
          />
        </OracleFormControl>
      </OracleDrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="prolongVoting"
          isLoading={isLoading}
          loadingText={t('Prolonging')}
          mt={3}
          ml="auto"
        >
          {t('Prolong')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

export function FinishDrawer({
  isLoading,
  from,
  available,
  // eslint-disable-next-line no-shadow
  hasWinner,
  isVotingFailed,
  onFinish,
  ...props
}) {
  const {t, i18n} = useTranslation()

  return (
    <AdDrawer isMining={isLoading} isCloseable={!isLoading} {...props}>
      <OracleDrawerHeader icon={OracleIcon}>
        {isVotingFailed ? t('Claim refunds') : t('Claim rewards')}
      </OracleDrawerHeader>
      <OracleDrawerBody
        as="form"
        id="finishVoting"
        onSubmit={(e) => {
          e.preventDefault()
          const {fromInput} = e.target.elements
          onFinish({
            from: fromInput.value,
          })
        }}
      >
        <OracleFormHelperText>
          {isVotingFailed
            ? t('Voting is failed to reach quorum. Distribute refunds.')
            : hasWinner
            ? t(
                'Finish voting and distribute rewards to the oracles who voted in the majority.'
              )
            : t('Finish voting and distribute rewards to the oracles.')}
        </OracleFormHelperText>

        <OracleFormControl label={t('Transfer from')}>
          <Input name="fromInput" defaultValue={from} isDisabled />
          <OracleFormHelper
            label={t('Available')}
            value={toLocaleDna(i18n.language)(available)}
          />
        </OracleFormControl>
      </OracleDrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="finishVoting"
          isLoading={isLoading}
          loadingText={t('Claiming')}
          mt={3}
          ml="auto"
        >
          {isVotingFailed ? t('Claim refunds') : t('Claim rewards')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

export function TerminateDrawer({
  isLoading,
  contractAddress,
  onTerminate,
  ...props
}) {
  const {t} = useTranslation()

  return (
    <AdDrawer isMining={isLoading} isCloseable={!isLoading} {...props}>
      <OracleDrawerHeader icon={OracleIcon}>
        {t('Terminate Oracle Voting')}
      </OracleDrawerHeader>
      <OracleDrawerBody
        as="form"
        id="terminateVoting"
        onSubmit={(e) => {
          e.preventDefault()
          onTerminate()
        }}
      >
        <OracleFormHelperText>
          {t(
            'Terminate the contract to clean-up its state and refund 50% of the stake to the owner'
          )}
        </OracleFormHelperText>

        <OracleFormControl label={t('Smart contract address')}>
          <Input defaultValue={contractAddress} isDisabled />
        </OracleFormControl>
      </OracleDrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="terminateVoting"
          colorScheme="red"
          isLoading={isLoading}
          loadingText={t('Terminating')}
          mt={3}
          ml="auto"
        >
          {t('Terminate', {context: 'voting'})}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

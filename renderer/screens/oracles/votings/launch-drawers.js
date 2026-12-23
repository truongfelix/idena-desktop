/* eslint-disable react/prop-types */
import {useEffect, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {useActor} from '@xstate/react'
import {toLocaleDna, eitherState} from '../../../shared/utils/utils'
import {DrawerFooter, Input} from '../../../shared/components/components'
import {VotingStatus} from '../../../shared/types'
import {PrimaryButton} from '../../../shared/components/button'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {OracleIcon} from '../../../shared/components/icons'
import {AdDrawer} from '../ads/containers'
import {DnaInput} from './number-inputs'
import {
  OracleDrawerHeader,
  OracleDrawerBody,
  OracleFormControl,
  OracleFormHelper,
} from './drawer-parts'

export function LaunchDrawer({
  balance,
  available,
  from,
  ownerFee,
  isLoading,
  ownerDeposit,
  rewardsFund,
  onLaunch,
  onError,
  isOpen,
  ...props
}) {
  const {t, i18n} = useTranslation()

  const dna = toLocaleDna(i18n.language, {maximumFractionDigits: 4})

  const [sendAmount, setSendAmount] = useState()

  useEffect(() => {
    setSendAmount(Math.max(0, ownerDeposit + rewardsFund - balance))
  }, [balance, ownerDeposit, rewardsFund, isOpen])

  const ownerRefund =
    Math.min(sendAmount, ownerDeposit) +
    Math.max(0, ((sendAmount - ownerDeposit - rewardsFund) * ownerFee) / 100)

  const oraclesReward = Math.max(0, sendAmount - ownerRefund)

  return (
    <AdDrawer
      isMining={isLoading}
      isCloseable={!isLoading}
      isOpen={isOpen}
      {...props}
    >
      <OracleDrawerHeader icon={OracleIcon}>
        {t('Launch Oracle Voting')}
      </OracleDrawerHeader>
      <OracleDrawerBody
        as="form"
        id="launchVoting"
        onSubmit={(e) => {
          e.preventDefault()

          if (sendAmount < Math.max(0, ownerDeposit - balance)) {
            return onError({
              data: {message: 'Insufficient funds to start the voting'},
            })
          }

          onLaunch({
            amount: sendAmount,
          })
        }}
      >
        <OracleFormControl label={t('Transfer from')}>
          <Input name="fromInput" defaultValue={from} isDisabled />
          <OracleFormHelper label={t('Available')} value={dna(available)} />
        </OracleFormControl>
        <OracleFormControl label={t('Send')}>
          <DnaInput
            name="balanceInput"
            onChange={(e) => setSendAmount(Number(e.target.value))}
            value={sendAmount}
            isInvalid={sendAmount < Math.max(0, ownerDeposit - balance)}
          />
          <OracleFormHelper
            label={t('Minimum deposit required')}
            value={dna(Math.max(0, ownerDeposit - balance))}
          />
          <OracleFormHelper
            label={t('Current contract balance')}
            value={dna(balance)}
          />
          <OracleFormHelper
            label={t('Oracles rewards')}
            value={dna(oraclesReward)}
          />
          <OracleFormHelper
            label={t('Owner refund')}
            value={dna(ownerRefund)}
          />
        </OracleFormControl>
      </OracleDrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="launchVoting"
          isLoading={isLoading}
          loadingText={t('Launching')}
          mt={3}
          ml="auto"
        >
          {t('Launch')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

export function LaunchVotingDrawer({votingService}) {
  const identity = useIdentityState()

  const [current, send] = useActor(votingService)

  const {balance, ownerDeposit, rewardsFund, ownerFee} = current.context

  return (
    <LaunchDrawer
      isOpen={eitherState(
        current,
        `idle.${VotingStatus.Pending}.review`,
        `mining.${VotingStatus.Starting}`
      )}
      onClose={() => {
        send('CANCEL')
      }}
      balance={Number(balance)}
      ownerFee={ownerFee}
      ownerDeposit={Number(ownerDeposit)}
      rewardsFund={Number(rewardsFund)}
      from={identity.address}
      available={identity.balance}
      isLoading={current.matches(`mining.${VotingStatus.Starting}`)}
      onLaunch={(e) => {
        send({type: 'START_VOTING', ...e})
      }}
      onError={(e) => send({type: 'ERROR', ...e})}
    />
  )
}

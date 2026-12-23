/* eslint-disable react/prop-types */
import {useEffect, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {Stack, Text, FormControl} from '@chakra-ui/react'
import {toLocaleDna} from '../../../shared/utils/utils'
import {
  DrawerFooter,
  FormLabel,
  Input,
  Tooltip,
} from '../../../shared/components/components'
import {PrimaryButton} from '../../../shared/components/button'
import {humanizeDuration} from './utils'
import {OracleIcon} from '../../../shared/components/icons'
import {AdDrawer} from '../ads/containers'
import {DnaInput} from './number-inputs'
import {
  OracleDrawerHeader,
  OracleDrawerBody,
  OracleFormControl,
  OracleFormHelper,
} from './drawer-parts'

export function ReviewVotingDrawer({
  from,
  available,
  minStake,
  ownerFee,
  ownerDeposit,
  rewardsFund,
  isLoading,
  votingDuration,
  publicVotingDuration,
  shouldStartImmediately,
  ownerAddress,
  isCustomOwnerAddress,
  onConfirm,
  onError,
  isOpen,
  ...props
}) {
  const {t, i18n} = useTranslation()

  const [sendAmount, setSendAmount] = useState()

  const hasRequiredAmount = !isCustomOwnerAddress && shouldStartImmediately

  useEffect(() => {
    if (hasRequiredAmount) setSendAmount(ownerDeposit + rewardsFund)
    else setSendAmount(0)
  }, [ownerDeposit, rewardsFund, isOpen, hasRequiredAmount])

  const toDna = toLocaleDna(i18n.language, {maximumFractionDigits: 4})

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
        {t('Create Oracle Voting')}
      </OracleDrawerHeader>
      <OracleDrawerBody>
        <form
          id="publishVoting"
          onSubmit={(e) => {
            e.preventDefault()
            if (hasRequiredAmount && sendAmount < ownerDeposit) {
              return onError({
                data: {message: 'Insufficient funds to start the voting'},
              })
            }

            onConfirm({
              from,
              balance: sendAmount,
              stake: minStake,
            })
          }}
        >
          <Stack spacing="5">
            <OracleFormControl label={t('Transfer from')}>
              <Input name="fromInput" defaultValue={from} isDisabled />
              <OracleFormHelper
                label={t('Available')}
                value={toDna(available)}
              />
            </OracleFormControl>
            <OracleFormControl label={t('Send')}>
              <DnaInput
                name="balanceInput"
                value={sendAmount}
                onChange={(e) => setSendAmount(Number(e.target.value))}
                isInvalid={hasRequiredAmount && sendAmount < ownerDeposit}
              />
              <OracleFormHelper
                label={t('Required to launch')}
                value={toDna(ownerDeposit)}
              />
              <OracleFormHelper
                mt={4}
                label={t('Oracles rewards')}
                value={toDna(oraclesReward)}
              />
              <OracleFormHelper
                label={t('Owner refund')}
                value={toDna(ownerRefund)}
              />
            </OracleFormControl>
            <FormControl>
              <FormLabel mb={2}>
                <Tooltip
                  label={t(
                    '50% of the stake will be refunded to your address after termination'
                  )}
                  placement="top"
                  zIndex="tooltip"
                >
                  <Text
                    borderBottom="dotted 1px"
                    borderBottomColor="muted"
                    cursor="help"
                    w="fit-content"
                  >
                    {t('Stake')}
                  </Text>
                </Tooltip>
              </FormLabel>
              <DnaInput name="stakeInput" defaultValue={minStake} isDisabled />
            </FormControl>
            <FormControl>
              <OracleFormHelper
                label={t('Secret voting')}
                value={t('About {{duration}}', {
                  duration: humanizeDuration(votingDuration),
                })}
              />
              <OracleFormHelper
                label={t('Public voting')}
                value={t('About {{duration}}', {
                  duration: humanizeDuration(publicVotingDuration),
                })}
              />
              <OracleFormHelper
                mt="4"
                label={t('Total amount')}
                value={toDna(sendAmount + minStake)}
              />
            </FormControl>
          </Stack>
        </form>
      </OracleDrawerBody>
      <DrawerFooter>
        <PrimaryButton
          type="submit"
          form="publishVoting"
          isLoading={isLoading}
          loadingText={t('Publishing')}
        >
          {t('Confirm')}
        </PrimaryButton>
      </DrawerFooter>
    </AdDrawer>
  )
}

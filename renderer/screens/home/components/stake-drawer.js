/* eslint-disable react/prop-types */
import React from 'react'
import {
  Stack,
  Heading,
  FormControl,
  Text,
  Box,
  Flex,
  FormHelperText,
  useBoolean,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useQuery} from 'react-query'
import {
  FormLabel,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  Checkbox,
} from '../../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../../shared/components/button'
import {useIdentityState} from '../../../shared/providers/identity-context'
import {IdentityStatus} from '../../../shared/types'
import {callRpc, toLocaleDna, BLOCK_TIME} from '../../../shared/utils/utils'
import {getStakingWarning} from '../utils'
import {useReplenishStake} from '../hooks'
import {DnaInput} from '../../oracles/votings/components'
import {WalletIcon} from '../../../shared/components/icons'
import {AdDrawer} from '../../oracles/ads/containers'
import {FillCenter} from '../../../shared/components/fill'
import {useTrackTx} from '../../../shared/hooks/use-node-query'

export function ReplenishStakeDrawer({onSuccess, onMined, onError, ...props}) {
  const {t, i18n} = useTranslation()

  const {address, state, age} = useIdentityState()

  const {data: balanceData} = useQuery({
    queryKey: ['get-balance', address],
    // eslint-disable-next-line no-shadow
    queryFn: ({queryKey: [, address]}) => callRpc('dna_getBalance', address),
    enabled: Boolean(address),
    staleTime: (BLOCK_TIME / 2) * 1000,
    notifyOnChangeProps: 'tracked',
  })

  const [sendValue, setSendValue] = React.useState('')

  const [isMining, setIsMining] = useBoolean()
  const {off: setIsMiningOff} = setIsMining

  const {data: hash, submit} = useReplenishStake({
    onSuccess,
    onError: React.useCallback(
      (e) => {
        setIsMiningOff()
        onError(e)
      },
      [onError, setIsMiningOff]
    ),
  })

  useTrackTx(hash, {
    onMined: React.useCallback(() => {
      setIsMiningOff()
      onMined()
    }, [onMined, setIsMiningOff]),
  })

  const formatDna = toLocaleDna(i18n.language, {
    maximumFractionDigits: 5,
  })

  const [checkboxes, setCheckboxes] = React.useState({
    cb1: {show: false, value: false},
    cb2: {show: false, value: false},
    cb3: {show: false, value: false},
    cb4: {show: false, value: false},
  })

  React.useEffect(() => {
    setCheckboxes({
      cb1: {show: true, value: false},
      cb2: {
        show: [IdentityStatus.Candidate, IdentityStatus.Newbie].includes(state),
        value: false,
      },
      cb3: {
        show: state === IdentityStatus.Candidate,
        value: false,
      },
      cb4: {show: !!getStakingWarning(t, state, age), value: false},
    })
  }, [age, state, t])

  const allChecked = Object.entries(checkboxes).reduce(
    (prev, current) => prev && (current[1].show ? current[1].value : true),
    true
  )

  return (
    <AdDrawer isMining={isMining} {...props}>
      <DrawerHeader>
        <Stack spacing="4">
          <FillCenter bg="blue.012" h={12} minH={12} w={12} rounded="xl">
            <WalletIcon boxSize="6" color="blue.500" />
          </FillCenter>
          <Heading
            color="brandGray.500"
            fontSize="lg"
            fontWeight={500}
            lineHeight="base"
          >
            {t('Add stake')}
          </Heading>
        </Stack>
      </DrawerHeader>
      <DrawerBody fontSize="md">
        <Stack spacing={30}>
          <Stack>
            <Text>
              {t(
                'Get quadratic staking rewards for locking iDNA in your identity stake.'
              )}
            </Text>
            <Text>
              {t('Current stake amount: {{amount}}', {
                amount: formatDna(balanceData?.stake),
                nsSeparator: '!!',
              })}
            </Text>
          </Stack>
          <Stack spacing="2.5">
            <form
              id="replenishStake"
              onSubmit={(e) => {
                e.preventDefault()

                setIsMining.on()

                submit({amount: sendValue})
              }}
            >
              <FormControl>
                <FormLabel mx={0} mb="3">
                  {t('Amount')}
                </FormLabel>
                <DnaInput
                  value={sendValue}
                  onChange={(e) => setSendValue(Number(e.target.value))}
                />
                <FormHelperText fontSize="md">
                  <Flex justify="space-between">
                    <Box as="span" color="muted">
                      {t('Available')}
                    </Box>
                    <Box as="span" color="brandGray.500">
                      {formatDna(balanceData?.balance)}
                    </Box>
                  </Flex>
                </FormHelperText>
              </FormControl>
              <Stack mt={4} spacing={2}>
                <FormControl>
                  <Checkbox
                    alignItems="flex-start"
                    sx={{
                      '& input+span': {
                        marginTop: '2px',
                      },
                    }}
                    isChecked={checkboxes.cb1.value}
                    onChange={(e) =>
                      setCheckboxes((prev) => ({
                        ...prev,
                        cb1: {
                          ...prev.cb1,
                          value: e.target.checked,
                        },
                      }))
                    }
                  >
                    {t(
                      'I understand that I can only withdraw my stake by terminating my identity'
                    )}
                  </Checkbox>
                </FormControl>
                {checkboxes.cb2.show && (
                  <FormControl>
                    <Checkbox
                      alignItems="flex-start"
                      sx={{
                        '& input+span': {
                          marginTop: '2px',
                        },
                      }}
                      isChecked={checkboxes.cb2.value}
                      onChange={(e) =>
                        setCheckboxes((prev) => ({
                          ...prev,
                          cb2: {
                            ...prev.cb2,
                            value: e.target.checked,
                          },
                        }))
                      }
                    >
                      {t(
                        'I understand that I can not terminate my identity until I get Verified or Human status'
                      )}
                    </Checkbox>
                  </FormControl>
                )}
                {checkboxes.cb3.show && (
                  <FormControl>
                    <Checkbox
                      alignItems="flex-start"
                      sx={{
                        '& input+span': {
                          marginTop: '2px',
                        },
                      }}
                      isChecked={checkboxes.cb3.value}
                      onChange={(e) =>
                        setCheckboxes((prev) => ({
                          ...prev,
                          cb3: {
                            ...prev.cb3,
                            value: e.target.checked,
                          },
                        }))
                      }
                    >
                      {t(
                        'I understand that inviter can terminate my identity and burn my stake until I get validated'
                      )}
                    </Checkbox>
                  </FormControl>
                )}
                {checkboxes.cb4.show && (
                  <FormControl>
                    <Checkbox
                      alignItems="flex-start"
                      sx={{
                        '& input+span': {
                          marginTop: '2px',
                        },
                      }}
                      isChecked={checkboxes.cb4.value}
                      onChange={(e) =>
                        setCheckboxes((prev) => ({
                          ...prev,
                          cb4: {
                            ...prev.cb4,
                            value: e.target.checked,
                          },
                        }))
                      }
                    >
                      {getStakingWarning(t, state, age)}
                    </Checkbox>
                  </FormControl>
                )}
              </Stack>
            </form>
          </Stack>
        </Stack>
      </DrawerBody>
      <DrawerFooter>
        <Stack isInline>
          {/* eslint-disable-next-line react/destructuring-assignment */}
          <SecondaryButton onClick={props.onClose}>
            {t('Not now')}
          </SecondaryButton>
          <PrimaryButton
            form="replenishStake"
            type="submit"
            isDisabled={!allChecked || !sendValue}
            isLoading={isMining}
            loadingText={t('Mining...')}
          >
            {t('Add stake')}
          </PrimaryButton>
        </Stack>
      </DrawerFooter>
    </AdDrawer>
  )
}

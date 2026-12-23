/* eslint-disable react/prop-types */
import React from 'react'
import {Flex, useDisclosure} from '@chakra-ui/react'
import {useFailToast} from '../../hooks/use-toast'
import {
  DnaLinkMethod,
  useDnaLinkMethod,
  useDnaLinkRedirect,
} from '../../../screens/dna/hooks'
import {viewVotingHref} from '../../../screens/oracles/votings/utils'
import {AdBanner} from '../../../screens/oracles/ads/banner'
import {
  useAutoStartLottery,
  useAutoStartValidation,
} from '../../../screens/validation/hooks/use-start-validation'
import {useValidationToast} from '../../../screens/validation/hooks/use-validation-toast'
import {DnaSendDialog} from '../../../screens/dna/containers/send-dialog'
import {DnaRawDialog} from '../../../screens/dna/containers/raw-tx-dialog'
import {
  DnaSendFailedDialog,
  DnaSendSucceededDialog,
} from '../../../screens/dna/containers/send-result-dialogs'

export function NormalApp({skipBanner, children}) {
  useAutoStartLottery()
  useAutoStartValidation()

  useValidationToast()

  const failToast = useFailToast()

  const dnaSendSucceededDisclosure = useDisclosure()

  const dnaSendFailedDisclosure = useDisclosure()

  const [dnaSendResponse, setDnaSendResponse] = React.useState()

  const dnaSendDisclosure = useDisclosure()

  const {params: dnaSendParams} = useDnaLinkMethod(DnaLinkMethod.Send, {
    onReceive: dnaSendDisclosure.onOpen,
  })

  const dnaRawTxDisclosure = useDisclosure()

  const {params: dnaRawTxParams} = useDnaLinkMethod(DnaLinkMethod.RawTx, {
    onReceive: dnaRawTxDisclosure.onOpen,
  })

  useDnaLinkRedirect(
    DnaLinkMethod.Invite,
    ({address}) =>
      `/social?view=contacts&new=1${
        address ? `&invitee=${encodeURIComponent(address)}` : ''
      }`
  )

  useDnaLinkRedirect(DnaLinkMethod.Vote, ({address}) => viewVotingHref(address))

  return (
    <Flex
      as="section"
      direction="column"
      flex={1}
      minW={0}
      h="100vh"
      overflowY="auto"
    >
      {!skipBanner && <AdBanner />}

      {children}

      <DnaSendDialog
        {...dnaSendParams}
        {...dnaSendDisclosure}
        onDepositSuccess={({hash, url}) => {
          setDnaSendResponse({hash, url})
          dnaSendSucceededDisclosure.onOpen()
        }}
        onDepositError={({error, url}) => {
          setDnaSendResponse({error, url})
          dnaSendFailedDisclosure.onOpen()
        }}
        onSendTxFailed={failToast}
      />

      <DnaRawDialog
        {...dnaRawTxParams}
        {...dnaRawTxDisclosure}
        onSendSuccess={({hash, url}) => {
          setDnaSendResponse({hash, url})
          dnaSendSucceededDisclosure.onOpen()
        }}
        onSendError={({error, url}) => {
          setDnaSendResponse({error, url})
          dnaSendFailedDisclosure.onOpen()
        }}
        onSendRawTxFailed={failToast}
      />

      <DnaSendSucceededDialog
        {...dnaSendResponse}
        {...dnaSendSucceededDisclosure}
      />

      <DnaSendFailedDialog
        onRetrySucceeded={({hash, url}) => {
          setDnaSendResponse({hash, url})
          dnaSendFailedDisclosure.onClose()
          dnaSendSucceededDisclosure.onOpen()
        }}
        onRetryFailed={({error, url}) => {
          setDnaSendResponse({error, url})
        }}
        {...dnaSendResponse}
        {...dnaSendFailedDisclosure}
      />
    </Flex>
  )
}

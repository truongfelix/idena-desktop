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
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  Avatar,
  FormLabel,
  Input,
  Drawer,
  DrawerHeader,
  DrawerBody,
} from '../../../shared/components/components'
import {PrimaryButton} from '../../../shared/components/button'
import {useIdentity} from '../../../shared/providers/identity-context'
import {toLocaleDna} from '../../../shared/utils/utils'
import {useFailToast, useSuccessToast} from '../../../shared/hooks/use-toast'

export function KillIdentityDrawer({
  address,
  lockedStake,
  age,
  children,
  ...props
}) {
  const {t} = useTranslation()

  return (
    <Drawer {...props}>
      <DrawerHeader mb={6}>
        <Avatar address={address} mx="auto" />
        <Heading
          fontSize="lg"
          fontWeight={500}
          color="brandGray.500"
          mt={4}
          mb={0}
          textAlign="center"
        >
          {t('Terminate identity')}
        </Heading>
      </DrawerHeader>
      <DrawerBody>
        <Text fontSize="md" mb={6}>
          {t(`Terminate your identity and withdraw the stake. Your identity status
            will be reset to 'Not validated'.`)}
        </Text>
        {children}
      </DrawerBody>
    </Drawer>
  )
}

export function KillForm({onSuccess, onFail}) {
  const {t, i18n} = useTranslation(['translation', 'error'])

  const [{address, stake, lockedStake, age}, {killMe}] = useIdentity()
  const stakeToWithdraw = Number(lockedStake) > 0 ? stake - lockedStake : stake

  const toastSuccess = useSuccessToast()
  const toastFail = useFailToast()

  const [submitting, setSubmitting] = React.useState(false)

  const formatDna = toLocaleDna(i18n.language, {
    maximumFractionDigits: 5,
  })

  return (
    <Stack
      as="form"
      spacing={6}
      onSubmit={async (e) => {
        e.preventDefault()

        try {
          const to = e.target.elements.to.value

          if (to !== address)
            throw new Error(t('You must specify your own identity address'))

          setSubmitting(true)

          const {result, error} = await killMe({to})

          setSubmitting(false)

          if (error) {
            toastFail({
              title: t('Error while sending transaction'),
              description: error.message,
            })
          } else {
            toastSuccess(t('Transaction sent'))
            if (onSuccess) onSuccess(result)
          }
        } catch (error) {
          setSubmitting(false)
          toastFail(error?.message ?? t('Something went wrong'))
          if (onFail) onFail(error)
        }
      }}
    >
      {Number(lockedStake) > 0 && (
        <>
          <FormControl>
            <FormHelperText fontSize="md">
              <Flex justify="space-between">
                <Box as="span" color="muted">
                  {t('Burn', {context: 'amount'})}
                </Box>
                <Box as="span" color="brandGray.500">
                  {formatDna(lockedStake)}
                </Box>
              </Flex>
            </FormHelperText>
          </FormControl>
          <Text fontSize="md" mb={6}>
            {t(
              'Get validated for {{epochs}} more epoch(s) to be able to withdraw the full amount of the stake.',
              {epochs: 10 - age}
            )}
          </Text>
        </>
      )}
      <FormControl>
        <FormHelperText fontSize="md">
          <Flex justify="space-between">
            <Box as="span" color="muted">
              {t('Withdraw stake')}
            </Box>
            <Box as="span" color="brandGray.500">
              {formatDna(stakeToWithdraw)}
            </Box>
          </Flex>
        </FormHelperText>
      </FormControl>

      <Text fontSize="md" mb={6}>
        {t(
          'Please enter your identity address to confirm termination. Stake will be transferred to the identity address.'
        )}
      </Text>
      <FormControl>
        <FormLabel htmlFor="to">{t('Address')}</FormLabel>
        <Input id="to" placeholder={t('Your identity address')} />
      </FormControl>

      <PrimaryButton
        ml="auto"
        type="submit"
        isLoading={submitting}
        colorScheme="red"
        _hover={{
          bg: 'rgb(227 60 60)',
        }}
        _active={{
          bg: 'rgb(227 60 60)',
        }}
        _focus={{
          boxShadow: '0 0 0 3px rgb(255 102 102 /0.50)',
        }}
      >
        {t('Terminate')}
      </PrimaryButton>
    </Stack>
  )
}

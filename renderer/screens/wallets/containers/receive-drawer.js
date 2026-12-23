/* eslint-disable react/prop-types */
import {Box, Button, Flex, Stack, Text, useClipboard} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {QRCodeSVG as QrCode} from 'qrcode.react'
import {
  Drawer,
  DrawerBody,
  FormLabel,
  Input,
} from '../../../shared/components/components'
import {
  WalletDrawerFormControl,
  WalletDrawerHeader,
  WalletDrawerHeaderIconBox,
} from '../components'
import {ReceiveIcon} from '../../../shared/components/icons'

export function ReceiveDnaDrawer({address, ...props}) {
  const {t} = useTranslation()

  const {onCopy} = useClipboard(address)

  return (
    <Drawer {...props}>
      <WalletDrawerHeader title={t('Receive iDNA')}>
        <WalletDrawerHeaderIconBox colorScheme="blue">
          <ReceiveIcon color="blue.500" />
        </WalletDrawerHeaderIconBox>
      </WalletDrawerHeader>
      <DrawerBody mt="5">
        <Stack spacing={10}>
          <Box
            boxShadow="0 3px 12px 0 rgba(83, 86, 92, 0.1), 0 2px 3px 0 rgba(83, 86, 92, 0.2)"
            p={2}
            mx="auto"
          >
            <QrCode value={address} style={{width: 144, height: 144}} />
          </Box>
          <WalletDrawerFormControl>
            <Flex align="center" justify="space-between">
              <FormLabel p={0}>{t('From')}</FormLabel>
              <Button
                variant="link"
                colorScheme="blue"
                fontWeight={500}
                _hover={null}
                _active={null}
                onClick={onCopy}
              >
                {t('Copy')}
              </Button>
            </Flex>
            <Input value={address} isDisabled />
            <Text color="muted" fontSize="md">
              {t(
                'Wallet will be updated after transaction is confirmed in the blockchain.'
              )}
            </Text>
          </WalletDrawerFormControl>
        </Stack>
      </DrawerBody>
    </Drawer>
  )
}

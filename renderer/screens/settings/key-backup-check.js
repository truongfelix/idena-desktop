/* eslint-disable react/prop-types */
import * as React from 'react'
import {Alert, Box, Button, FormControl, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  FormLabel,
  Input,
} from '../../shared/components/components'
import {PrivateKeyIcon} from '../../shared/components/icons'
import {useIdentityState} from '../../shared/providers/identity-context'
import {
  useSettingsDispatch,
  useSettingsState,
} from '../../shared/providers/settings-context'
import {importKeyErrorText} from './import-key'
import {checkKeyBackup, needsKeyBackup} from './key-backup'

/** Opens a saved backup with its password, on this computer (key-backup.js), and remembers that it opened. */
export function KeyBackupCheckDialog({isOpen, onClose}) {
  const {t} = useTranslation()
  return (
    <Dialog
      size="mdx"
      title={t('Check my backup')}
      isOpen={isOpen}
      onClose={onClose}
    >
      {/* Mounted with the dialog: closed, it forgets the key and the password. */}
      <CheckForm onClose={onClose} />
    </Dialog>
  )
}

function CheckForm({onClose}) {
  const {t} = useTranslation()
  const {address} = useIdentityState()
  const {setKeyBackup} = useSettingsDispatch()
  const [key, setKey] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [result, setResult] = React.useState()
  const [isChecking, setIsChecking] = React.useState(false)

  if (result?.ok)
    return (
      <>
        <DialogBody>
          <Stack spacing={2} role="status">
            <Text fontWeight={500}>{t('Your backup works.')}</Text>
            <Text color="muted">
              {t(
                'It opens with this password and holds the key of your address. Keep both safe: whoever has them has your identity and your iDNA.',
                {nsSeparator: '|'}
              )}
            </Text>
          </Stack>
        </DialogBody>
        <DialogFooter>
          <PrimaryButton onClick={onClose}>{t('Done')}</PrimaryButton>
        </DialogFooter>
      </>
    )

  const change = (set) => (e) => {
    set(e.target.value)
    setResult(undefined)
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setIsChecking(true)
        const checked = await checkKeyBackup({key, password, address})
        setIsChecking(false)
        setResult(checked)
        if (checked.ok) setKeyBackup(address)
      }}
    >
      <DialogBody>
        <Stack spacing={5}>
          <Text color="muted">
            {t(
              'Paste the code from where you saved it, and type its password. The check stays on this computer and changes nothing.'
            )}
          </Text>
          <FormControl>
            <FormLabel htmlFor="backup-key">
              {t('Encrypted private key')}
            </FormLabel>
            <Input
              id="backup-key"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={change(setKey)}
            />
          </FormControl>
          <FormControl>
            <FormLabel htmlFor="backup-password">{t('Password')}</FormLabel>
            <Input
              id="backup-password"
              type="password"
              autoComplete="off"
              value={password}
              onChange={change(setPassword)}
            />
          </FormControl>
          {result && (
            <Text color="red.text" role="alert">
              {result.reason === 'other'
                ? t(
                    'This backup opens, but it is the key of another address: {{address}}',
                    {address: result.address, nsSeparator: '|'}
                  )
                : importKeyErrorText(result, t)}
            </Text>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton>
        <PrimaryButton
          type="submit"
          isDisabled={!key || !password || !address}
          isLoading={isChecking}
        >
          {t('Check')}
        </PrimaryButton>
      </DialogFooter>
    </form>
  )
}

/** On My Idena until a backup of the account's key has been checked: a lost key is a lost identity. */
export function KeyBackupReminder({onBackup, onCheck}) {
  const {t} = useTranslation()
  const identity = useIdentityState()
  const {keyBackups, keyBackupLaterAt} = useSettingsState()
  const {setKeyBackupLater} = useSettingsDispatch()

  if (!needsKeyBackup({identity, keyBackups, keyBackupLaterAt})) return null

  return (
    <Alert
      status="warning"
      bg="orange.010"
      borderWidth={1}
      borderColor="orange.500"
      borderRadius="lg"
      alignItems="flex-start"
      px={5}
      py={4}
    >
      <PrivateKeyIcon boxSize={5} color="orange.500" mr={3} />
      <Box flex={1} fontSize="md">
        <Text fontWeight={500}>{t('Back up your private key')}</Text>
        <Text color="muted">
          {t(
            'If this computer is lost or breaks, only a backup brings back your identity and your iDNA.'
          )}
        </Text>
        <Stack isInline spacing={4} mt={2}>
          {[
            [t('Back up now'), onBackup],
            [t('Check a backup I have'), onCheck],
            [t('Later'), setKeyBackupLater],
          ].map(([label, onClick], i) => (
            <Button
              key={label}
              variant="link"
              colorScheme="blue"
              color={i === 2 ? 'muted' : undefined}
              fontSize="md"
              fontWeight={500}
              onClick={() => onClick()}
            >
              {label}
            </Button>
          ))}
        </Stack>
      </Box>
    </Alert>
  )
}

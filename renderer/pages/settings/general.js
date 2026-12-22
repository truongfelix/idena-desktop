/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Flex,
  Stack,
  Switch,
  Text,
  useDisclosure,
  useToast,
} from '@chakra-ui/react'
import SettingsLayout from '../../screens/settings/layout'
import {
  useSettingsDispatch,
  useSettingsState,
} from '../../shared/providers/settings-context'
import {archiveFlips} from '../../screens/flips/utils'
import {
  SettingsSection,
  DevSettingsSection,
  SettingsLinkButton,
} from '../../screens/settings/components'
import {
  FormLabel,
  HDivider,
  Select,
  Toast,
  Tooltip,
  VDivider,
} from '../../shared/components/components'
import {
  ExportPrivateKeyDialog,
  ImportPrivateKeyDialog,
  LocaleSwitcher,
} from '../../screens/settings/containers'
import {KeyBackupCheckDialog} from '../../screens/settings/key-backup-check'
import {ReminderSettings} from '../../screens/settings/reminder-settings'
import {useIdentityState} from '../../shared/providers/identity-context'
import {PrivateKeyIcon} from '../../shared/components/icons'
import {useReleaseCheckText} from '../../shared/components/release-check'

const {clear: clearFlips} = global.flipStore || {}
const inviteDb = global.invitesDb || {}

function Settings() {
  const {t, i18n} = useTranslation()

  const toast = useToast()

  const showSuccessToast = (title) =>
    toast({
      // eslint-disable-next-line react/display-name
      render: () => <Toast title={title} />,
    })

  const {
    runInternalNode,
    useExternalNode,
    imageSearch,
    releaseCheck,
    theme,
    keyBackups,
  } = useSettingsState()
  const {setImageSearch, setReleaseCheck, setTheme} = useSettingsDispatch()
  const releaseCheckText = useReleaseCheckText()

  const {
    isOpen: isOpenExportPk,
    onOpen: onOpenExportPk,
    onClose: onCloseExportPk,
  } = useDisclosure()

  const {
    isOpen: isOpenImportPk,
    onOpen: onOpenImportPk,
    onClose: onCloseImportPk,
  } = useDisclosure()

  const {
    isOpen: isOpenCheck,
    onOpen: onOpenCheck,
    onClose: onCloseCheck,
  } = useDisclosure()

  const {address} = useIdentityState()
  const backupAt = keyBackups?.[address?.toLowerCase()]

  return (
    <SettingsLayout>
      <Stack spacing={10} mt={8}>
        <SettingsSection title={t('Interface')}>
          <Flex align="center">
            <FormLabel
              htmlFor="language"
              color="muted"
              fontWeight="normal"
              w={32}
            >
              {t('Language')}
            </FormLabel>
            <LocaleSwitcher id="language" />
          </Flex>
          <Flex align="center">
            <FormLabel htmlFor="theme" color="muted" fontWeight="normal" w={32}>
              {t('Appearance')}
            </FormLabel>
            <Select
              id="theme"
              value={theme ?? 'system'}
              onChange={(e) => setTheme(e.target.value)}
            >
              <option value="system">{t('As the system')}</option>
              <option value="light">{t('Light')}</option>
              <option value="dark">{t('Dark')}</option>
            </Select>
          </Flex>
        </SettingsSection>

        <SettingsSection title={t('Flips')}>
          <Stack isInline spacing={3} align="center">
            <Box>
              <Switch
                id="image-search"
                aria-describedby="image-search-hint"
                isChecked={imageSearch === true}
                onChange={(e) => setImageSearch(e.target.checked)}
              />
            </Box>
            <Box>
              <Text as="label" htmlFor="image-search" fontWeight={500}>
                {t('Search pictures on the web')}
              </Text>
              <Text id="image-search-hint" color="muted">
                {t(
                  'The search sends your words to Openverse and Wikimedia from this computer, so they see its internet address and the words searched.'
                )}
              </Text>
            </Box>
          </Stack>
        </SettingsSection>

        <SettingsSection title={t('Notifications')}>
          <ReminderSettings />
        </SettingsSection>

        <SettingsSection title={t('Updates')}>
          <Stack isInline spacing={3} align="center">
            <Box>
              <Switch
                id="release-check"
                aria-describedby="release-check-hint"
                isChecked={releaseCheck === true}
                onChange={(e) => setReleaseCheck(e.target.checked)}
              />
            </Box>
            <Box>
              <Text as="label" htmlFor="release-check" fontWeight={500}>
                {t('Tell me of new versions')}
              </Text>
              <Text id="release-check-hint" color="muted">
                {releaseCheckText}
              </Text>
            </Box>
          </Stack>
        </SettingsSection>

        <SettingsSection title={t('Private key')}>
          <HDivider />
          <Flex justify="space-between" align="center" py={6}>
            <Stack isInline spacing={3} align="center">
              <PrivateKeyIcon boxSize="5" />
              <Box>
                <Text fontSize="mdx" fontWeight={500}>
                  {t('My private key')}
                </Text>
                <Text color="muted">
                  {backupAt
                    ? t('Backup checked on {{date}}', {
                        date: new Date(backupAt).toLocaleDateString(
                          i18n.language
                        ),
                      })
                    : t('No backup checked yet')}
                </Text>
              </Box>
            </Stack>
            <Stack isInline align="center">
              <Flex align="center">
                {runInternalNode && !useExternalNode ? (
                  <SettingsLinkButton onClick={onOpenImportPk}>
                    {t('Import')}
                  </SettingsLinkButton>
                ) : (
                  <Tooltip
                    label={
                      useExternalNode
                        ? t('Import is not available for the external node')
                        : t(
                            'The built-in node is off. Turn on Run built-in node in Settings > Node to import a key.'
                          )
                    }
                    placement="top"
                    shouldWrapChildren
                  >
                    <SettingsLinkButton as={Box} d="flex" isDisabled>
                      {t('Import')}
                    </SettingsLinkButton>
                  </Tooltip>
                )}
              </Flex>
              <VDivider h={3} />
              <SettingsLinkButton onClick={onOpenExportPk}>
                {t('Export')}
              </SettingsLinkButton>
              <VDivider h={3} />
              <SettingsLinkButton onClick={onOpenCheck}>
                {t('Check my backup')}
              </SettingsLinkButton>
            </Stack>
          </Flex>
          <HDivider />
        </SettingsSection>

        <DevSettingsSection title={t('Flips')}>
          <Stack spacing={2}>
            <Box>
              <SettingsLinkButton
                onClick={() => {
                  clearFlips()
                  showSuccessToast(t('Flips deleted'))
                }}
              >
                {t('Clear flips')}
              </SettingsLinkButton>
            </Box>
            <Box>
              <SettingsLinkButton
                onClick={() => {
                  archiveFlips()
                  showSuccessToast(t('Flips archived'))
                }}
              >
                {t('Archive flips')}
              </SettingsLinkButton>
            </Box>
          </Stack>
        </DevSettingsSection>

        <DevSettingsSection title={t('Invites')}>
          <Box my={4}>
            <SettingsLinkButton
              onClick={() => {
                inviteDb.clearInvites()
                showSuccessToast(t('Invites removed'))
              }}
            >
              {t('Clear invites')}
            </SettingsLinkButton>
          </Box>
        </DevSettingsSection>
      </Stack>

      <ExportPrivateKeyDialog
        isOpen={isOpenExportPk}
        onClose={onCloseExportPk}
      />

      <KeyBackupCheckDialog isOpen={isOpenCheck} onClose={onCloseCheck} />

      <ImportPrivateKeyDialog
        isOpen={isOpenImportPk}
        onClose={onCloseImportPk}
      />
    </SettingsLayout>
  )
}

export default Settings

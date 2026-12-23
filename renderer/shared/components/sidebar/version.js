/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {Button, Stack, Text, useDisclosure} from '@chakra-ui/react'
import {useAutoUpdate} from '../../providers/update-context'
import {ReleaseNoteDialog} from '../release-check'

export function Version({
  isForkAvailable,
  didActivateFork,
  didRejectFork,
  onResetForkVoting,
}) {
  const {t} = useTranslation()

  const [
    {
      nodeCurrentVersion,
      nodeRemoteVersion,
      nodeUpdating,
      nodeProgress,
      canUpdateNode,
      canUpdateClient,
      uiRemoteVersion,
      uiRelease,
    },
    {updateClient, updateNode},
  ] = useAutoUpdate()

  const releaseNote = useDisclosure()

  return (
    <Stack spacing="2">
      <Stack spacing="px" mx="2">
        <VersionText>
          {t('Client version: {{version}}', {
            version: global.appVersion,
            nsSeparator: '!!',
          })}
        </VersionText>
        <VersionText>
          {t('Node version: {{version}}', {
            version: nodeCurrentVersion,
            nsSeparator: '!!',
          })}
        </VersionText>
      </Stack>
      <Stack>
        {!canUpdateNode && canUpdateClient && (
          // Shows the release note; its Download opens the release page: the app installs nothing by itself.
          <UpdateButton version={uiRemoteVersion} onClick={releaseNote.onOpen}>
            {t('Update Client Version')}
          </UpdateButton>
        )}
        <ReleaseNoteDialog
          release={uiRelease}
          isOpen={releaseNote.isOpen}
          onClose={releaseNote.onClose}
          onDownload={updateClient}
        />

        {nodeUpdating && (
          <Text color="xwhite.085" mx={2}>
            {t('Updating...')}
          </Text>
        )}

        {canUpdateNode &&
          (!nodeProgress || nodeProgress.percentage === 100) && (
            // eslint-disable-next-line react/jsx-no-useless-fragment
            <>
              {isForkAvailable ? (
                // eslint-disable-next-line react/jsx-no-useless-fragment
                <>
                  {didActivateFork || !didRejectFork ? null : (
                    <UpdateButton
                      version={nodeRemoteVersion}
                      onClick={onResetForkVoting}
                    >
                      {t('Update Node Version')}
                    </UpdateButton>
                  )}
                </>
              ) : (
                <UpdateButton version={nodeRemoteVersion} onClick={updateNode}>
                  {t('Update Node Version')}
                </UpdateButton>
              )}
            </>
          )}
      </Stack>
    </Stack>
  )
}

export function VersionText(props) {
  return <Text color="xwhite.085" fontWeight={500} {...props} />
}

export function UpdateButton({version, children, ...props}) {
  return (
    <Button
      bg="surface"
      borderRadius="lg"
      px={4}
      py={2}
      minH={12}
      h="auto"
      whiteSpace="pre-wrap"
      _hover={{
        bg: 'xwhite.090',
      }}
      _disabled={{
        opacity: 0.5,
      }}
      {...props}
    >
      <Stack spacing="1/2">
        {/* The button is white in both themes. */}
        <Text color="panel" fontWeight={500}>
          {children}
        </Text>
        <Text color="panel" fontWeight={400}>
          {version}
        </Text>
      </Stack>
    </Button>
  )
}

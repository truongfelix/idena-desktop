/* eslint-disable react/prop-types */
import {Trans, useTranslation} from 'react-i18next'
import {Flex, Text, Stack, Image, Heading} from '@chakra-ui/react'
import {useAutoUpdateState} from '../../providers/update-context'
import {PrimaryButton} from '../button'
import {Progress, TextLink} from '../components'
import {useNode} from '../../providers/node-context'
import {useSettings} from '../../providers/settings-context'
import {OfflineBanner} from './offline'
import {TroubleshootingScreen} from '../../../screens/troubleshooting'
import {FillCenter} from '../fill'

export function OfflineApp() {
  const [{nodeReady, nodeFailed, unsupportedMacosVersion}] = useNode()

  const [
    {useExternalNode, runInternalNode},
    {toggleRunInternalNode, toggleUseExternalNode},
  ] = useSettings()

  const {nodeProgress} = useAutoUpdateState()

  const {t} = useTranslation()

  const isDownloadingBuiltinNode =
    !nodeReady &&
    !useExternalNode &&
    runInternalNode &&
    !nodeFailed &&
    nodeProgress

  const isExternalNodeOffline = useExternalNode || !runInternalNode

  const isStartingBuiltinNode =
    !useExternalNode &&
    runInternalNode &&
    !unsupportedMacosVersion &&
    (nodeReady || (!nodeReady && !nodeFailed && !nodeProgress))

  const isFailedBuiltinNode = nodeFailed && runInternalNode && !useExternalNode

  const isUnsupportedMacosVersion =
    runInternalNode && !useExternalNode && unsupportedMacosVersion

  const toMb = (b) =>
    (b / (1024 * 1024)).toLocaleString(undefined, {
      maximumFractionDigits: 2,
    })

  return (
    <FillCenter px={6} bg="graphite.500" color="white" position="relative">
      <OfflineBanner />

      {isDownloadingBuiltinNode && (
        <Stack spacing={3} w="full" maxW="md">
          <Stack isInline spacing={4} align="center">
            <Image src="/static/idena_white.svg" alt="logo" boxSize={12} />
            <Stack spacing={1} flex={1}>
              <Heading fontSize="lg" fontWeight={500}>
                {t('Downloading Idena Node...')}
              </Heading>
              <Flex justify="space-between" alignSelf="stretch">
                <Text color="xwhite.085">
                  {t('Version {{version}}', {
                    version: nodeProgress.version,
                  })}
                </Text>
                <Text>
                  {toMb(nodeProgress.transferred)} MB{' '}
                  <Text as="span" color="xwhite.040">
                    {t('out of')}
                  </Text>{' '}
                  {toMb(nodeProgress.length)} MB
                </Text>
              </Flex>
            </Stack>
          </Stack>
          <Progress value={nodeProgress.percentage} max={100} />
        </Stack>
      )}

      {isExternalNodeOffline && (
        <Stack spacing={5} w="full" maxW={416}>
          <Heading fontSize="lg" fontWeight={500}>
            {useExternalNode
              ? t('Your external node is offline')
              : t('Your node is offline')}
          </Heading>
          <Stack spacing={4} align="flex-start">
            <PrimaryButton
              onClick={() => {
                if (!runInternalNode) {
                  toggleRunInternalNode(true)
                } else {
                  toggleUseExternalNode(false)
                }
              }}
            >
              {t('Run the built-in node')}
            </PrimaryButton>
            <Text color="xwhite.085" fontSize="mdx">
              <Trans i18nKey="nodeOfflineCheckSettings" t={t}>
                If you have already node running, please check your connection{' '}
                <TextLink href="/settings/node" color="blue.onDark">
                  settings
                </TextLink>
              </Trans>
            </Text>
          </Stack>
        </Stack>
      )}

      {isStartingBuiltinNode && (
        <Heading fontSize="mdx" fontWeight={500}>
          {t('Idena Node is starting...')}
        </Heading>
      )}

      {isFailedBuiltinNode && <TroubleshootingScreen />}

      {isUnsupportedMacosVersion && (
        <Stack spacing={5} w="full" maxW={416}>
          <Heading fontSize="mdx" fontWeight={500}>
            {t(
              'Can not start built-in node. The minimum required version is macOS Catalina'
            )}
          </Heading>
          <Stack spacing={4} align="flex-start">
            <Text color="xwhite.085" fontSize="mdx">
              <Trans i18nKey="unsupportedMacosVersion" t={t}>
                Please update your macOS or{' '}
                <TextLink href="/settings/node" color="blue.onDark">
                  connect to remote node
                </TextLink>
                .
              </Trans>
            </Text>
          </Stack>
        </Stack>
      )}
    </FillCenter>
  )
}

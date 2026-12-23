/* eslint-disable react/prop-types */
import * as React from 'react'
import {
  Box,
  Button,
  Flex,
  FormControl,
  IconButton,
  InputGroup,
  InputRightElement,
  Select,
  Stack,
  Text,
  useClipboard,
  useToast,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {QRCodeSVG as QrCode} from 'qrcode.react'
import {useMachine} from '@xstate/react'
import {createMachine} from 'xstate'
import {assign} from 'xstate/lib/actions'
import {
  InfoButton,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components/button'
import {
  Checkbox,
  Dialog,
  DialogBody,
  DialogFooter,
  FormLabel,
  Input,
  Toast,
  Tooltip,
} from '../../shared/components/components'
import {ErrorDetails} from '../../shared/components/states'
import {callRpc, eitherState} from '../../shared/utils/utils'
import {
  useNodeDispatch,
  useNodeState,
} from '../../shared/providers/node-context'
import {importKey} from '../../shared/api/dna'
import {
  createImportAttempts,
  importKeyErrorText,
  importKeyWhenReady,
} from './import-key'
import {
  useSettingsDispatch,
  useSettingsState,
} from '../../shared/providers/settings-context'
import {useEpochState} from '../../shared/providers/epoch-context'
import {NODE_COMMAND} from '../../../main/channels'
import {
  DB_WRITE_BUFFERS,
  DEFAULT_WRITE_BUFFER_MIB,
  IPFS_CONNECTION_CHOICES,
  IPFS_WRITE_BUFFERS,
  PEER_LEVEL_CHOICES,
  WRITE_BUFFER_NOTE,
  nodePortChoices,
  pendingNodeOptions,
  restartRisk,
} from './advanced-settings'
import {ipfsConnectionsFor} from '../../../main/node-peers'
import {DirectPeersSettings} from './direct-peers'
import {RouterPortSettings} from './router-port'
import {NodeReportsSettings} from './node-reports'
import {AVAILABLE_LANGS, isoLangs} from '../../i18n'
import {EyeIcon, EyeOffIcon} from '../../shared/components/icons'
import {KeyBackupCheckDialog} from './key-backup-check'
import {FillCenter} from '../../shared/components/fill'

/** The export of the private key, then the check of what was saved. */
export function ExportPrivateKeyDialog({isOpen, onClose, ...props}) {
  const [isChecking, setIsChecking] = React.useState(false)
  const close = () => {
    setIsChecking(false)
    onClose()
  }
  return (
    <>
      <ExportDialog
        isOpen={isOpen && !isChecking}
        onClose={close}
        onCheck={() => setIsChecking(true)}
        {...props}
      />
      <KeyBackupCheckDialog isOpen={isOpen && isChecking} onClose={close} />
    </>
  )
}

function ExportDialog({isOpen, onClose, onCheck, ...props}) {
  const {t} = useTranslation()

  const [current, send] = useMachine(
    createMachine({
      initial: 'password',
      states: {
        password: {
          entry: [assign({password: ''})],
          on: {
            CHANGE_PASSWORD: {
              actions: [
                assign({
                  password: (_, {value}) => value,
                }),
              ],
            },
            ENCODE: 'encoding',
            RESET: 'password',
          },
        },
        encoding: {
          invoke: {
            // eslint-disable-next-line no-shadow
            src: ({password}) => callRpc('dna_exportKey', password),
            onDone: 'encoded',
            onError: 'fail',
          },
        },
        encoded: {
          entry: [
            assign({
              encodedPrivateKey: (_, {data}) => data,
            }),
          ],
          on: {
            RESET: 'password',
          },
        },
        fail: {
          entry: [assign({error: (_, {data}) => data})],
          on: {
            RESET: 'password',
          },
        },
      },
    })
  )

  const {password, encodedPrivateKey, error} = current.context

  const is = (state) => eitherState(current, state)

  const [revealPassword, setRevealPassword] = React.useState()

  const {onCopy, hasCopied} = useClipboard(encodedPrivateKey)

  // Closed in any way, the dialog forgets the password and the key.
  React.useEffect(() => {
    if (!isOpen) {
      send('RESET')
      setRevealPassword(false)
    }
  }, [isOpen, send])

  return (
    <Dialog
      size="mdx"
      title={t('Export private key')}
      isOpen={isOpen}
      onClose={onClose}
      {...props}
    >
      <DialogBody minH={48}>
        {is('password') && (
          <Stack spacing={5}>
            <Text color="muted" fontSize="mdx">
              {t('Create a new password to export your private key')}
            </Text>
            <FormControl>
              <FormLabel>{t('New password')}</FormLabel>
              <InputGroup>
                <Input
                  id="password"
                  type={revealPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    send('CHANGE_PASSWORD', {value: e.target.value})
                  }}
                />
                <InputRightElement h="full">
                  <IconButton
                    aria-label={
                      revealPassword ? t('Hide password') : t('Show password')
                    }
                    icon={revealPassword ? <EyeOffIcon /> : <EyeIcon />}
                    size="xs"
                    bg={revealPassword ? 'gray.300' : 'surface'}
                    fontSize={20}
                    w={8}
                    _hover={{
                      bg: revealPassword ? 'gray.300' : 'surface',
                    }}
                    onClick={() => setRevealPassword(!revealPassword)}
                  />
                </InputRightElement>
              </InputGroup>
            </FormControl>
          </Stack>
        )}
        {is('encoded') && (
          <Stack spacing={5}>
            <Text color="muted" fontSize="mdx">
              {t(
                'Scan QR by your mobile phone or copy code below for export private key.'
              )}
            </Text>
            <FillCenter>
              <QrCode value={encodedPrivateKey} />
            </FillCenter>
            <FormControl>
              <Stack spacing={1}>
                <Flex justify="space-between" align="center">
                  <FormLabel>{t('Encrypted private key')}</FormLabel>
                  <Button
                    variant="link"
                    colorScheme="blue"
                    fontWeight={500}
                    _hover={null}
                    _active={null}
                    onClick={onCopy}
                  >
                    {hasCopied ? t('Copied') : t('Copy')}
                  </Button>
                </Flex>
                <Input type="password" value={encodedPrivateKey} isDisabled />
              </Stack>
            </FormControl>
            <Text color="muted">
              {t(
                'Save the code and its password outside this computer, then check what you saved.'
              )}
            </Text>
          </Stack>
        )}
        {is('fail') && (
          <Stack spacing={2} role="alert">
            <Text>{t('The node did not export the key.')}</Text>
            <ErrorDetails error={error} />
          </Stack>
        )}
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton>
        {is('password') && (
          <PrimaryButton
            isDisabled={!password}
            onClick={() => {
              send('ENCODE')
            }}
          >
            {t('Export')}
          </PrimaryButton>
        )}
        {is('encoded') && (
          <PrimaryButton onClick={onCheck}>
            {t('Check my backup')}
          </PrimaryButton>
        )}
        {is('fail') && (
          <PrimaryButton onClick={() => send('RESET')}>
            {t('Try again')}
          </PrimaryButton>
        )}
      </DialogFooter>
    </Dialog>
  )
}

export function ImportPrivateKeyDialog(props) {
  const {t} = useTranslation()

  const toast = useToast()

  const {importNodeKey} = useNodeDispatch()

  const {nodeFailed} = useNodeState()
  const nodeFailedNow = React.useRef(nodeFailed)
  nodeFailedNow.current = nodeFailed

  const [password, setPassword] = React.useState()

  const [key, setKey] = React.useState()

  const [shouldResetNode, setShouldResetNode] = React.useState()

  const [isImporting, setIsImporting] = React.useState(false)

  const [isWaitingForNode, setIsWaitingForNode] = React.useState(false)

  // Closing the dialog or leaving the page ends the import under way: its answer is dropped.
  const [attempts] = React.useState(createImportAttempts)
  // eslint-disable-next-line react/destructuring-assignment
  const {isOpen} = props
  React.useEffect(() => {
    if (!isOpen) {
      attempts.endAll()
      setIsImporting(false)
      setIsWaitingForNode(false)
    }
  }, [attempts, isOpen])
  React.useEffect(() => () => attempts.endAll(), [attempts])

  const submit = async () => {
    const attempt = attempts.start()
    setIsImporting(true)
    setIsWaitingForNode(false)
    const result = await importKeyWhenReady(importKey, key, password, {
      onWaiting: () => setIsWaitingForNode(true),
      isCancelled: () => !attempt.isCurrent(),
      isNodeFailed: () => nodeFailedNow.current,
    })
    if (result.reason === 'cancelled') return result
    setIsImporting(false)
    setIsWaitingForNode(false)
    if (result.ok) {
      importNodeKey(shouldResetNode)
      toast({
        // eslint-disable-next-line react/display-name
        render: () => (
          <Toast
            title={t('Success')}
            description={t(
              'Key was imported, please, wait, while node is restarting'
            )}
          />
        ),
      })
      setKey('')
      setPassword('')
    } else if (result.reason !== 'cancelled') {
      toast({
        status: 'error',
        // eslint-disable-next-line react/display-name
        render: () => (
          <Toast
            title={t('Error while importing key')}
            description={importKeyErrorText(result, t)}
            status="error"
          />
        ),
      })
    }
    return result
  }

  const [revealPassword, setRevealPassword] = React.useState()

  return (
    <Dialog title={t('Import private key')} {...props}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const result = await submit()
          // A refused key keeps the dialog open, to fix the password or the key.
          // eslint-disable-next-line react/destructuring-assignment
          if (result.ok) props.onClose()
        }}
      >
        <DialogBody>
          <Stack spacing={5} mt={3}>
            <FormControl>
              <FormLabel htmlFor="key">{t('Encrypted private key')}</FormLabel>
              <Input
                value={key}
                type="text"
                onChange={(e) => setKey(e.target.value)}
              />
            </FormControl>
            <FormControl>
              <FormLabel htmlFor="password">{t('Password')}</FormLabel>
              <InputGroup>
                <Input
                  id="password"
                  value={password}
                  type={revealPassword ? 'text' : 'password'}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <InputRightElement h="full">
                  <IconButton
                    aria-label={
                      revealPassword ? t('Hide password') : t('Show password')
                    }
                    icon={revealPassword ? <EyeOffIcon /> : <EyeIcon />}
                    size="xs"
                    bg={revealPassword ? 'gray.300' : 'surface'}
                    w={8}
                    _hover={{
                      bg: revealPassword ? 'gray.300' : 'surface',
                    }}
                    onClick={() => {
                      setRevealPassword(!revealPassword)
                    }}
                  />
                </InputRightElement>
              </InputGroup>
            </FormControl>
            <FormControl>
              <Stack isInline>
                <Checkbox
                  isChecked={shouldResetNode}
                  onChange={(e) => {
                    setShouldResetNode(e.target.checked)
                  }}
                >
                  {t('Re-sync node from scratch')}
                </Checkbox>
                <Tooltip
                  label={t(
                    'Please re-sync the node if you want to have an up-to-date transaction history for the new address. It will take some time to re-sync.'
                  )}
                  zIndex="tooltip"
                >
                  <InfoButton />
                </Tooltip>
              </Stack>
            </FormControl>
            {isWaitingForNode && (
              <Text color="muted" fontSize="sm">
                {t(
                  'The node is still starting. The key is imported as soon as it is ready.'
                )}
              </Text>
            )}
          </Stack>
        </DialogBody>
        <DialogFooter>
          {/* eslint-disable-next-line react/destructuring-assignment */}
          <SecondaryButton type="button" onClick={props.onClose}>
            {t('Close')}
          </SecondaryButton>
          <PrimaryButton
            type="submit"
            disabled={!password || !key}
            isLoading={isImporting}
          >
            {t('Import')}
          </PrimaryButton>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

export function LocaleSwitcher({id}) {
  const {i18n} = useTranslation()

  const {changeLanguage} = useSettingsDispatch()

  return (
    <Select
      id={id}
      value={i18n.language}
      borderColor="gray.300"
      h={8}
      onChange={(e) => {
        const nextLanguage = e.target.value
        i18n.changeLanguage(nextLanguage)
        changeLanguage(nextLanguage)
      }}
    >
      {AVAILABLE_LANGS.map((lang) => (
        <option key={lang} value={lang}>
          {isoLangs[lang].nativeName} ({lang.toUpperCase()})
        </option>
      ))}
    </Select>
  )
}

/**
 * The built-in node's Advanced settings: its peer level and IPFS connection limit (main/node-peers.js), the
 * write buffers of its chain database and IPFS datastore (main/node-write-buffer.js), and its port
 * (main/router-port.js NODE_PORTS; the Router port row's "Use port" sets it too). The node takes them
 * at its start: while it runs with others, a line offers a restart (not during the validation), and so does a
 * dialog right after a change. A setting the node binary has no flag for (an official one) is disabled.
 */
export function AdvancedNodeSettings() {
  const {t} = useTranslation()

  const settings = useSettingsState()
  const {setNodeOptions} = useSettingsDispatch()
  const {
    nodeStarted,
    nodeOptions: running,
    nodeOptionsSupported: supported,
  } = useNodeState()
  const epoch = useEpochState()

  const [isConfirming, setIsConfirming] = React.useState(false)

  const pending = settings.runInternalNode
    ? pendingNodeOptions({nodeStarted, running, supported, settings})
    : []
  const risk = restartRisk(new Date(), epoch)

  // Saves `options`, and asks for the restart at once when the setting `title` is one the node does not run
  // with now.
  const save = (title, options) => {
    setNodeOptions(options)
    setIsConfirming(
      pendingNodeOptions({
        nodeStarted,
        running,
        supported,
        settings: {...settings, ...options},
      }).some((it) => it.title === title)
    )
  }

  const peerLevel =
    PEER_LEVEL_CHOICES.find(({value}) => value === settings.peerLevel) ??
    PEER_LEVEL_CHOICES[1]
  const ipfsConnections = ipfsConnectionsFor(
    settings.ipfsConnections,
    peerLevel.value
  )
  // A size not offered starts the node without the flag: at idena-go's default.
  const dbBuffer =
    DB_WRITE_BUFFERS.find(({mib}) => mib === settings.dbWriteBufferMiB) ??
    DB_WRITE_BUFFERS[0]
  const ipfsBuffer =
    IPFS_WRITE_BUFFERS.find(({mib}) => mib === settings.ipfsWriteBufferMiB) ??
    IPFS_WRITE_BUFFERS[0]
  const unsupported = (flag) =>
    settings.runInternalNode && supported?.[flag] === false
  // "Default · 4 MiB", then "16 MiB"...
  const bufferOption = ({mib, label}) => ({
    value: mib,
    label:
      mib === DEFAULT_WRITE_BUFFER_MIB ? `${t(label)} · ${mib} MiB` : label,
  })

  return (
    <Stack spacing={4}>
      {pending.length > 0 && (
        <Stack isInline spacing={3} align="center">
          <Text flex={1} color="muted">
            {t('Restart to apply: {{settings}}', {
              settings: pending.map((it) => t(it.title)).join(', '),
              nsSeparator: '!!',
            })}
          </Text>
          <SecondaryButton onClick={() => setIsConfirming(true)}>
            {t('Restart')}
          </SecondaryButton>
        </Stack>
      )}
      <NodeOptionRow
        title={t('Peer level')}
        description={
          unsupported('peerLimits')
            ? t('The node in use cannot change it: it runs with Normal', {
                nsSeparator: '!!',
              })
            : `${t(
                'How many Idena nodes this computer stays connected to. Blocks, votes and transactions come from them'
              )}. ${t(peerLevel.detail, {nsSeparator: '!!'})}`
        }
        value={peerLevel.value}
        isDisabled={!settings.runInternalNode || unsupported('peerLimits')}
        onChange={(value) =>
          save('Peer level', {
            peerLevel: value,
            ipfsConnections: ipfsConnectionsFor(
              settings.ipfsConnections,
              value
            ),
          })
        }
        options={PEER_LEVEL_CHOICES.map((choice) => ({
          value: choice.value,
          label: `${t(choice.label)} · ${
            choice.isDefault
              ? t('up to {{count}} peers, default', {count: choice.maxPeers})
              : t('up to {{count}} peers', {count: choice.maxPeers})
          }`,
        }))}
      />
      <NodeOptionRow
        title={t('IPFS connections')}
        description={
          unsupported('peerLimits')
            ? t('The node in use cannot change it: it runs with 50', {
                nsSeparator: '!!',
              })
            : t(
                'IPFS connections carry flips, posts and the records that tell which node has them. The node finds its Idena peers among them. Above the limit it closes the least used ones and keeps its Idena peers: fewer connections use less traffic',
                {nsSeparator: '!!'}
              )
        }
        value={ipfsConnections}
        isDisabled={!settings.runInternalNode || unsupported('peerLimits')}
        onChange={(value) =>
          save('IPFS connections', {ipfsConnections: Number(value)})
        }
        options={IPFS_CONNECTION_CHOICES.map(({high, label, isDefault}) => {
          const allowed = ipfsConnectionsFor(high, peerLevel.value) === high
          let note = null
          if (!allowed) {
            note = t('too few for {{level}}', {level: t(peerLevel.label)})
          } else if (isDefault) {
            note = t('default')
          }
          return {
            value: high,
            isDisabled: !allowed,
            label: note ? `${t(label)} · ${note}` : t(label),
          }
        })}
      />
      <NodeOptionRow
        title={t('Chain database buffer')}
        description={
          unsupported('dbWriteBuffer')
            ? t('The node in use cannot change it: it runs with 4 MiB', {
                nsSeparator: '!!',
              })
            : `${t(
                'The chain database holds the blockchain: the node writes to it at every block',
                {nsSeparator: '!!'}
              )}. ${t(WRITE_BUFFER_NOTE)}`
        }
        value={dbBuffer.mib}
        isDisabled={!settings.runInternalNode || unsupported('dbWriteBuffer')}
        onChange={(value) =>
          save('Chain database buffer', {
            dbWriteBufferMiB: Number(value),
          })
        }
        options={DB_WRITE_BUFFERS.map(bufferOption)}
      />
      <NodeOptionRow
        title={t('IPFS database buffer')}
        description={
          unsupported('ipfsWriteBuffer')
            ? t('The node in use cannot change it: it runs with 4 MiB', {
                nsSeparator: '!!',
              })
            : `${t(
                'The IPFS database holds what the network uses to find content (which node has which flip, post or block). When nodes outside can reach this computer (a port open on the router), they store these records on it, and this database writes the most'
              )}. ${t(WRITE_BUFFER_NOTE)}`
        }
        value={ipfsBuffer.mib}
        isDisabled={!settings.runInternalNode || unsupported('ipfsWriteBuffer')}
        onChange={(value) =>
          save('IPFS database buffer', {
            ipfsWriteBufferMiB: Number(value),
          })
        }
        options={IPFS_WRITE_BUFFERS.map(bufferOption)}
      />
      <NodeOptionRow
        title={t('Node port')}
        description={t(
          'The port the node listens on for Idena nodes that connect to this computer. Behind one router each device needs its own port: a router forwards a port to one device only. Pick another one for a second computer or a phone on the same network, then open it in Router port. The node takes the port at its start',
          {nsSeparator: '!!'}
        )}
        value={Number(settings.ipfsPort)}
        isDisabled={!settings.runInternalNode}
        onChange={(value) => save('Node port', {ipfsPort: Number(value)})}
        options={nodePortChoices(Number(settings.ipfsPort)).map(
          ({value, isDefault}) => ({
            value,
            label: isDefault ? `${value} · ${t('default')}` : String(value),
          })
        )}
      />
      <RouterPortSettings
        isDisabled={!settings.runInternalNode}
        onUsePort={(port) => save('Node port', {ipfsPort: port})}
      />
      <NodeReportsSettings isDisabled={!settings.runInternalNode} />
      <DirectPeersSettings
        isDisabled={!settings.runInternalNode || unsupported('directPeers')}
        description={
          unsupported('directPeers')
            ? t('The node in use cannot keep direct peers', {
                nsSeparator: '!!',
              })
            : t(
                "Up to 3 nodes this node keeps as peers on top of its peer level: a friend's computer, your phone. It accepts them even when its slots are full, never drops them to make room, and connects again when the connection drops. Share your node's code and add the other person's: both sides should add each other. One of the two must be reachable (its port open on the router). The node takes the list at its start",
                {nsSeparator: '!!'}
              )
        }
        onSave={save}
      />
      <Dialog
        isOpen={isConfirming}
        onClose={() => setIsConfirming(false)}
        title={t('Restart the node?')}
      >
        <DialogBody>
          <Text>
            {t('The node takes these at its next start:', {nsSeparator: '!!'})}
          </Text>
          <Box as="ul" pl={5} mt={1}>
            {pending.map((it) => (
              <li key={it.title}>{`${t(it.title)}: ${t(it.value)}`}</li>
            ))}
          </Box>
          <Text mt={2}>
            {t(
              'A restart takes a few minutes: the node opens its databases and looks for peers again.',
              {nsSeparator: '!!'}
            )}
          </Text>
          {risk && (
            <Text color="red.text" mt={2}>
              {t(risk.message, {nsSeparator: '!!'})}
            </Text>
          )}
        </DialogBody>
        <DialogFooter>
          <SecondaryButton onClick={() => setIsConfirming(false)}>
            {t('Later')}
          </SecondaryButton>
          <PrimaryButton
            isDisabled={risk?.canRestart === false}
            onClick={() => {
              setIsConfirming(false)
              global.ipcRenderer.send(NODE_COMMAND, 'restart-node')
            }}
          >
            {t('Restart now')}
          </PrimaryButton>
        </DialogFooter>
      </Dialog>
    </Stack>
  )
}

/** One Advanced setting: its title and description, and a menu of `options` ({value, label, isDisabled}). */
function NodeOptionRow({
  title,
  description,
  value,
  options,
  isDisabled,
  onChange,
}) {
  return (
    <Stack isInline spacing={3} align="center">
      <Box flex={1}>
        <Text fontWeight={500}>{title}</Text>
        <Text color="muted">{description}</Text>
      </Box>
      <Box>
        <Select
          value={value}
          isDisabled={isDisabled}
          borderColor="gray.300"
          h={8}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.isDisabled}
            >
              {option.label}
            </option>
          ))}
        </Select>
      </Box>
    </Stack>
  )
}

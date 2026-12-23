/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {
  Text,
  Stack,
  Image,
  Box,
  Heading,
  UnorderedList,
  ListItem,
  useDisclosure,
  RadioGroup,
  Radio,
  useToast,
} from '@chakra-ui/react'
import {useMachine} from '@xstate/react'
import semver from 'semver'
import {PrimaryButton, SecondaryButton} from '../button'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  Toast,
} from '../components'
import {activateMiningMachine} from '../../../screens/home/machines'
import {eitherState} from '../../utils/utils'
import {ChevronRightIcon, GithubIcon} from '../icons'
import {useIdentityState} from '../../providers/identity-context'
import {FillCenter} from '../fill'
import {ActivateMiningDrawer} from '../../../screens/home/components/mining'

export function HardForkScreen({
  version,
  changes,
  didActivateFork,
  startActivationDate,
  endActivationDate,
  onUpdate,
  onReject,
}) {
  const {t} = useTranslation()

  const identity = useIdentityState()

  const {
    isOpen: isOpenRejectDialog,
    onOpen: onOpenRejectDialog,
    onClose: onCloseRejectDialog,
  } = useDisclosure()

  const toast = useToast()

  const [currentActivateMining, sendActivateMining] = useMachine(
    activateMiningMachine,
    {
      context: {
        isOnline: identity.online,
        delegatee: identity.delegatee,
        delegationEpoch: identity.delegationEpoch,
      },
      actions: {
        onError: (_, {data: {message}}) => {
          toast({
            status: 'error',
            // eslint-disable-next-line react/display-name
            render: () => <Toast title={message} status="error" />,
          })
        },
      },
    }
  )
  const {mode} = currentActivateMining.context

  const shouldActivateMining =
    !didActivateFork &&
    (identity.isValidated || identity.isPool) &&
    !identity.online

  const canVote =
    !didActivateFork &&
    (identity.isValidated || identity.isPool) &&
    identity.online

  return (
    <>
      <FillCenter px={6} bg="graphite.500">
        <Stack spacing={10} w="full" maxW="md">
          <Stack spacing={6}>
            <Stack spacing={8}>
              <Stack isInline spacing={5} align="center">
                <Image
                  src="/static/idena_white.svg"
                  alt={t('Idena logo')}
                  boxSize={20}
                />
                <Stack spacing={1}>
                  <Heading fontSize="lg" fontWeight={500} color="white">
                    {t('Hard fork update')}
                  </Heading>
                  <Box>
                    <Text color="mutedOnDark" fontSize="mdx">
                      {t('The new node version is available: {{version}}', {
                        version,
                        nsSeparator: '!!',
                      })}
                    </Text>
                  </Box>
                </Stack>
              </Stack>
              <Stack spacing={1} color="xwhite.085">
                <Text color="white">{t('Details')}</Text>
                <Box bg="xblack.016" rounded="md" p={1}>
                  <Stack spacing={5} p={3} h={188} overflowY="auto">
                    <Stack spacing={3}>
                      <Text color="white">{t('Changes')}</Text>
                      <UnorderedList spacing="2" pl="4">
                        {changes.map((change) => (
                          <ListItem key={change}>{change}</ListItem>
                        ))}
                        {changes.length === 0 && <Text>No changes 🤷‍♂️</Text>}
                      </UnorderedList>
                    </Stack>
                    <Stack spacing={3}>
                      <Text color="white">
                        {t('Hard fork activation schedule')}
                      </Text>
                      <UnorderedList spacing="2" pl="4">
                        <ListItem>
                          {t(
                            'Hard fork will be activated at any date after {{startActivationDate}}',
                            {
                              startActivationDate: new Date(
                                startActivationDate
                              ).toLocaleString(),
                            }
                          )}
                        </ListItem>
                        <ListItem>
                          {t(
                            'Hard fork will be blocked on {{endActivationDate}} if voting criteria are not met',
                            {
                              endActivationDate: new Date(
                                endActivationDate
                              ).toLocaleString(),
                            }
                          )}
                        </ListItem>
                      </UnorderedList>
                    </Stack>
                  </Stack>
                </Box>
              </Stack>
            </Stack>
            <Stack isInline justify="flex-end">
              <SecondaryButton
                onClick={() => {
                  global.openExternal(
                    `https://github.com/truongfelix/idena-go/releases/tag/v${semver.minVersion(
                      `<=${version} >=${`${semver.major(
                        version
                      )}.${semver.minor(version)}.0`}`,
                      version
                    )}`
                  )
                }}
              >
                <Stack isInline align="center">
                  <GithubIcon boxSize="4" color="blue.500" />
                  <Text>{t('Check on Github')}</Text>
                </Stack>
              </SecondaryButton>
              {!canVote && (
                <PrimaryButton onClick={onUpdate}>
                  {t('Update Node Version')}
                </PrimaryButton>
              )}
            </Stack>
          </Stack>

          {shouldActivateMining && (
            <Stack
              spacing="2.5"
              align="flex-start"
              bg="xwhite.010"
              rounded="lg"
              py={4}
              px={6}
            >
              <Text color="xwhite.085" fontSize="mdx">
                {t(`You can not vote for the hard fork update since your mining status is deactivated.
                Please activate your mining status to vote or update the node.`)}
              </Text>
              <PrimaryButton
                variant="link"
                color="white"
                fontSize="sm"
                textDecoration="none"
                _active={{}}
                _focus={{}}
                onClick={() => {
                  sendActivateMining('SHOW')
                }}
              >
                {t('Activate mining status')}
                <ChevronRightIcon boxSize="4" />
              </PrimaryButton>
            </Stack>
          )}

          {canVote && (
            <form
              onSubmit={(e) => {
                e.preventDefault()

                const {votingOption} = e.target.elements

                if (votingOption.value === 'approve') onUpdate()
                else onOpenRejectDialog()
              }}
            >
              <Stack
                spacing={6}
                bg="xwhite.010"
                color="white"
                rounded="lg"
                px={10}
                py={8}
              >
                <Heading as="h4" fontSize="lg" fontWeight={500}>
                  {t('Do you support upcoming changes?')}
                </Heading>
                <Stack spacing={3}>
                  <Text color="xwhite.085" fontSize="sm">
                    {t('Choose an option to vote')}
                  </Text>
                  <RadioGroup name="votingOption">
                    <Stack spacing="2">
                      <Radio value="approve" borderColor="gray.100">
                        {t('Yes, use node version {{version}}', {version})}
                      </Radio>
                      <Radio value="reject" borderColor="gray.100">
                        {t('No, reject node {{version}}', {version})}
                      </Radio>
                    </Stack>
                  </RadioGroup>
                </Stack>
                <Box alignSelf="flex-end">
                  <PrimaryButton type="submit">{t('Vote')}</PrimaryButton>
                </Box>
              </Stack>
            </form>
          )}
        </Stack>
      </FillCenter>

      {identity.address && (
        <ActivateMiningDrawer
          mode={mode}
          isOpen={eitherState(currentActivateMining, 'showing')}
          isCloseable={false}
          isLoading={eitherState(currentActivateMining, 'showing.mining')}
          onChangeMode={(value) => {
            sendActivateMining({type: 'CHANGE_MODE', mode: value})
          }}
          // eslint-disable-next-line no-shadow
          onActivate={({delegatee}) => {
            sendActivateMining('ACTIVATE', {delegatee})
          }}
          onClose={() => {
            sendActivateMining('CANCEL')
          }}
        />
      )}

      <Dialog isOpen={isOpenRejectDialog} onClose={onCloseRejectDialog}>
        <DialogHeader>
          {t('Are you sure you want to reject the hard fork update?')}
        </DialogHeader>
        <DialogBody>
          {t(`The mining penalties might be charged if the fork is activated by the
          network majority.`)}
        </DialogBody>
        <DialogFooter>
          <SecondaryButton onClick={onCloseRejectDialog}>
            {t('Cancel')}
          </SecondaryButton>
          <PrimaryButton
            colorScheme="red"
            onClick={() => {
              onReject()
              onCloseRejectDialog()
            }}
          >
            {t('Reject')}
          </PrimaryButton>
        </DialogFooter>
      </Dialog>
    </>
  )
}

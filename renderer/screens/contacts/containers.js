/* eslint-disable react/prop-types */
import * as React from 'react'
import {
  FormControl,
  Stack,
  Text,
  Flex,
  Button,
  useClipboard,
  Box,
  useDisclosure,
  Collapse,
  IconButton,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  mapToFriendlyStatus,
  useIdentityState,
} from '../../shared/providers/identity-context'
import {
  byId,
  dummyAddress,
  toLocaleDna,
  toPercent,
} from '../../shared/utils/utils'
import {
  FormLabel,
  Input,
  VDivider,
  Drawer,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  Tooltip,
  SmallText,
} from '../../shared/components/components'
import {
  useInvite,
  useInviteDispatch,
} from '../../shared/providers/invite-context'
import {PrimaryButton, IconButton2} from '../../shared/components/button'
import {
  ContactAvatar,
  ContactCardBadge,
  ContactDrawerHeader,
  ContactStat,
} from './components'
import {useSuccessToast} from '../../shared/hooks/use-toast'
import {IdentityStatus} from '../../shared/types'
import {useInviteScore} from '../home/hooks'
import {isTerminatedInvite} from './utils'
import {
  BasketIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DeleteIcon,
  EditIcon,
  InfoIcon,
  PlusSolidIcon,
  UserIcon,
} from '../../shared/components/icons'
import {ShownName} from '../social/components/profile-public'
import {MailIcon} from '../social/components/icons'
import {AdDrawer} from '../oracles/ads/drawer'

/** Invite people, and how many invitations are left; `isDisabled`: the node cannot send one now. */
export function InviteActionBar({isDisabled, onNewContact, ...props}) {
  const {t} = useTranslation()

  const {invites: availableInviteCount, canInvite} = useIdentityState()

  return (
    <Flex align="center" {...props}>
      <Stack isInline spacing={3} align="center">
        <IconButton
          aria-label={t('Invite people')}
          icon={<PlusSolidIcon />}
          colorScheme="blue"
          bg="blue.012"
          color="blue.500"
          fontSize="base"
          isDisabled={isDisabled || !canInvite}
          h={8}
          w={8}
          minW={8}
          _hover={{
            bg: 'brandBlue.20',
          }}
          _active={{
            bg: 'brandBlue.20',
          }}
          onClick={onNewContact}
        />
        <Box fontWeight={500}>
          <Text lineHeight="shorter">{t('Invite people')}</Text>
          <SmallText color="blue.500" lineHeight={14 / 11}>
            {t('{{availableInviteCount}} invites left', {availableInviteCount})}
          </SmallText>
        </Box>
      </Stack>
      <Box ml={3}>
        <InvitationRewardRatioInfo />
      </Box>
    </Flex>
  )
}

function InvitationRewardRatioInfo() {
  const {t} = useTranslation()

  const inviteScore = useInviteScore()

  return (
    <Tooltip
      label={t(
        'You will get {{invitationRewardRatio}} of the invitation rewards if your invite is activated now',
        {invitationRewardRatio: toPercent(inviteScore)}
      )}
      placement="right"
      w={151}
    >
      <InfoIcon boxSize="5" color="blue.500" />
    </Tooltip>
  )
}

export function ContactCard({
  contact,
  onEditContact,
  onRemoveContact,
  onKillContact,
  onProfile,
  onMessage,
  canSend,
}) {
  const {
    t,
    i18n: {language},
  } = useTranslation()

  const [{invites}, {deleteInvite, recoverInvite}] = useInvite()

  const invitee = invites.find(byId(contact))

  const {
    id,
    dbkey = id,
    key,
    receiver,
    address = receiver,
    firstName,
    lastName,
    canKill,
    mining,
    terminating,
    terminateHash,
    activated,
    identity: {state, stake} = {},
  } = {...contact, ...invitee}

  const {onCopy: onCopyKey} = useClipboard(key)

  const successToast = useSuccessToast()

  const isInviteExpired =
    state === IdentityStatus.Undefined && !canKill && !mining && !activated

  // eslint-disable-next-line no-nested-ternary
  const status = isTerminatedInvite({terminateHash, terminating, state})
    ? t('Terminated', {context: 'invitation'})
    : // eslint-disable-next-line no-nested-ternary
    isInviteExpired
    ? t('Expired invitation')
    : // eslint-disable-next-line no-nested-ternary
    mining
    ? t('Mining...')
    : // eslint-disable-next-line no-nested-ternary
    terminating
    ? t('Terminating...')
    : state === IdentityStatus.Invite
    ? t('Invitation')
    : mapToFriendlyStatus(state) ?? 'Unknown'

  const toDna = toLocaleDna(language)
  const fullName = `${firstName ?? ''} ${lastName ?? ''}`.trim()

  // An invitation's own address, until it is accepted, is nobody's account.
  const isAccount =
    Boolean(address) &&
    state !== IdentityStatus.Invite &&
    !isInviteExpired &&
    !mining

  return (
    <Stack spacing={6} w="full">
      <Stack spacing={4}>
        <Stack isInline spacing={6} align="center" py={2}>
          <ContactAvatar address={address} h="20" w="20" borderRadius={20} />
          <Stack spacing="1.5" fontWeight={500}>
            <Stack isInline align="center">
              {fullName && <Text fontSize="lg">{fullName}</Text>}
              {mining && (
                <ContactCardBadge bg="orange.010" color="orange.text">
                  {t('Mining...')}
                </ContactCardBadge>
              )}
              {terminating && (
                <ContactCardBadge bg="red.010" color="red.text">
                  {t('Terminating...')}
                </ContactCardBadge>
              )}
            </Stack>
            <ShownName address={address} fontSize="mdx" />
            <Text color="muted" fontSize="mdx" wordBreak="break-all">
              {address}
            </Text>
          </Stack>
        </Stack>

        <Flex wrap="wrap" align="center" columnGap={1} rowGap={1} w="full">
          {isAccount && (
            <>
              <IconButton2
                icon={<UserIcon />}
                onClick={() => onProfile(address)}
              >
                {t('Profile')}
              </IconButton2>
              <VDivider />
              <IconButton2
                icon={<MailIcon boxSize={5} />}
                onClick={() => onMessage(address)}
              >
                {t('Message')}
              </IconButton2>
              <VDivider />
            </>
          )}
          <IconButton2 icon={<EditIcon />} onClick={onEditContact}>
            {t('Edit')}
          </IconButton2>
          <VDivider />
          <Tooltip label={t('Remove from device')}>
            <IconButton2
              icon={<BasketIcon />}
              onClick={() => {
                deleteInvite(dbkey)
                successToast({
                  title: t('Contact deleted'),
                  onAction: () => {
                    recoverInvite(dbkey)
                  },
                  actionContent: t('Undo'),
                })
                onRemoveContact()
              }}
            >
              {t('Delete contact')}
            </IconButton2>
          </Tooltip>
          {canKill && !terminating && !mining && (
            <>
              <VDivider />
              <Button
                variant="ghost"
                colorScheme="red"
                leftIcon={<DeleteIcon />}
                px="1"
                _active={{
                  bg: 'red.012',
                }}
                _focus={{
                  boxShadow: '0 0 0 3px rgb(255 102 102 /0.50)',
                }}
                isDisabled={!canSend}
                onClick={onKillContact}
              >
                {t('Terminate invitation')}
              </Button>
            </>
          )}
        </Flex>
      </Stack>

      <Stack spacing={5} bg="gray.50" px={10} py={8} borderRadius="md">
        <Stack spacing={0}>
          <ContactStat label={t('Status')} value={status} pt={2} pb={3} />

          {stake > 0 && <ContactStat label={t('Stake')} value={toDna(stake)} />}
        </Stack>

        {!isInviteExpired && !activated && (
          <FormControl>
            <Stack spacing={3}>
              <Flex align="center" justify="space-between">
                <FormLabel pb={0}>{t('Invitation code')}</FormLabel>
                {!activated && (
                  <Button
                    variant="link"
                    colorScheme="blue"
                    fontWeight={500}
                    _hover={null}
                    _active={null}
                    onClick={onCopyKey}
                  >
                    {t('Copy')}
                  </Button>
                )}
              </Flex>
              <Input label={t('Invitation code')} value={key} isDisabled />
            </Stack>
          </FormControl>
        )}
      </Stack>
    </Stack>
  )
}

export function IssueInviteDrawer({
  inviteeAddress,
  canSend,
  onIssue,
  onIssueFail,
  ...props
}) {
  const {t} = useTranslation()

  const {isOpen: isOpenAdvancedOptions, onToggle: onToggleAdvancedOptions} =
    useDisclosure({defaultIsOpen: Boolean(inviteeAddress)})

  const {addInvite} = useInviteDispatch()

  const [isSubmitting, setIsSubmitting] = React.useState()

  return (
    <AdDrawer {...props}>
      <DrawerHeader>
        <ContactDrawerHeader address={dummyAddress}>
          {t('Invite new person')}
        </ContactDrawerHeader>
      </DrawerHeader>
      <DrawerBody>
        <Text color="brandGray.500" fontSize="md" mt={5} mb={6}>
          {t(
            `You can issue the invitation to the specific identity address in Advanced section`
          )}
        </Text>
        <Stack
          as="form"
          spacing={5}
          onSubmit={async (e) => {
            e.preventDefault()

            const {
              address: {value: address},
              firstName: {value: firstName},
              lastName: {value: lastName},
            } = e.target.elements

            try {
              setIsSubmitting(true)
              const invite = await addInvite(address, null, firstName, lastName)
              setIsSubmitting(false)

              onIssue(invite)
            } catch (error) {
              setIsSubmitting(false)
              onIssueFail(error?.message)
            }
          }}
        >
          <Stack isInline spacing={4}>
            <FormControl>
              <FormLabel htmlFor="firstName">{t('First name')}</FormLabel>
              <Input id="firstName" />
            </FormControl>
            <FormControl>
              <FormLabel htmlFor="lastName">{t('Last name')}</FormLabel>
              <Input id="lastName" />
            </FormControl>
          </Stack>
          <Box>
            <Button
              background="transparent"
              color="brandGray.500"
              px={0}
              _hover={{background: 'transparent'}}
              _active={{background: 'transparent'}}
              _focus={{outline: 'none'}}
              onClick={onToggleAdvancedOptions}
            >
              {t('Advanced')}
              {isOpenAdvancedOptions ? (
                <ChevronUpIcon boxSize="5" color="muted" ml={2} />
              ) : (
                <ChevronDownIcon boxSize="5" color="muted" ml={2} />
              )}
            </Button>
            <Collapse in={isOpenAdvancedOptions} mt={4}>
              <FormControl>
                <FormLabel htmlFor="address">{t('Address')}</FormLabel>
                <Input
                  id="address"
                  defaultValue={inviteeAddress}
                  placeholder={t('Invitee address')}
                />
              </FormControl>
            </Collapse>
          </Box>
          <PrimaryButton
            ml="auto"
            type="submit"
            isDisabled={!canSend}
            isLoading={isSubmitting}
          >
            {t('Create invitation')}
          </PrimaryButton>
        </Stack>
      </DrawerBody>
    </AdDrawer>
  )
}
export function EditContactDrawer({contact, onRename, ...props}) {
  const {t} = useTranslation()

  const {updateInvite} = useInviteDispatch()

  const [isSubmitting, setIsSubmitting] = React.useState()

  const {id, firstName, lastName, receiver} = contact

  const contactName = `${firstName} ${lastName}`.trim() || receiver

  return (
    <Drawer {...props}>
      <DrawerHeader>
        <ContactDrawerHeader address={receiver} name={contactName} />
      </DrawerHeader>
      <Flex
        as="form"
        direction="column"
        flex={1}
        onSubmit={async (e) => {
          e.preventDefault()

          const {
            firstName: {value: firstNameValue},
            lastName: {value: lastNameValue},
          } = e.target.elements

          setIsSubmitting(true)
          await updateInvite(id, firstNameValue, lastNameValue)
          setIsSubmitting(false)

          onRename({firstName: firstNameValue, lastName: lastNameValue})
        }}
      >
        <DrawerBody>
          <Stack isInline spacing={4} mt={5}>
            <FormControl>
              <FormLabel>{t('First name')}</FormLabel>
              <Input id="firstName" defaultValue={firstName} />
            </FormControl>
            <FormControl>
              <FormLabel>{t('Last name')}</FormLabel>
              <Input id="lastName" defaultValue={lastName} />
            </FormControl>
          </Stack>
        </DrawerBody>
        <DrawerFooter>
          <PrimaryButton type="submit" ml="auto" isLoading={isSubmitting}>
            {t('Save')}
          </PrimaryButton>
        </DrawerFooter>
      </Flex>
    </Drawer>
  )
}

export function KillInviteDrawer({invite, onKill, onKillFail, ...props}) {
  const {t, i18n} = useTranslation()

  const [isSubmitting, setIsSubmitting] = React.useState()

  const {address} = useIdentityState()

  const [{invites}, {killInvite}] = useInvite()

  const invitee = invites.find(byId(invite))

  const {
    id,
    firstName,
    lastName,
    receiver,
    state: status,
    stake,
  } = {
    ...invite,
    state: invitee?.identity?.state,
  }

  const contactName = receiver || `${firstName} ${lastName}`.trim()

  return (
    <Drawer {...props}>
      <DrawerHeader>
        <ContactDrawerHeader address={receiver}>
          {t('Terminate invitation')}
        </ContactDrawerHeader>
      </DrawerHeader>
      <Flex
        as="form"
        direction="column"
        flex={1}
        onSubmit={async (e) => {
          e.preventDefault()

          setIsSubmitting(true)

          try {
            const {result, error} = await killInvite(id, address, receiver)

            setIsSubmitting(false)

            if (error) onKillFail(error?.message)
            else onKill(result)
          } catch (error) {
            setIsSubmitting(false)
            onKillFail(error?.message)
          }
        }}
      >
        <DrawerBody>
          <Text
            color="brandGray.500"
            fontSize="md"
            fontWeight={500}
            mt={5}
            mb={6}
          >
            {}
          </Text>
          <Stack bg="gray.50" px={6} py={3} borderRadius="lg" spacing={5}>
            <ContactStat label={t('Address')} value={contactName} />
            <ContactStat label={t('Status')} value={status} />
            <ContactStat
              label={t('Stake')}
              value={toLocaleDna(i18n.language)(stake ?? 0)}
            />
          </Stack>
        </DrawerBody>
        <DrawerFooter>
          <PrimaryButton type="submit" ml="auto" isLoading={isSubmitting}>
            {t('Terminate invitation')}
          </PrimaryButton>
        </DrawerFooter>
      </Flex>
    </Drawer>
  )
}

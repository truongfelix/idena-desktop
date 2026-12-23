/* eslint-disable react/prop-types */
import React from 'react'
import {
  Stack,
  Text,
  Box,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverArrow,
  PopoverBody,
  Tag,
  WrapItem,
  Wrap,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {TextLink} from '../../../shared/components/components'
import {useIdentity} from '../../../shared/providers/identity-context'
import {humanizeDuration, toPercent} from '../../../shared/utils/utils'
import {useEpochState} from '../../../shared/providers/epoch-context'
import {useInviteScore} from '../hooks'
import {useTotalValidationScore} from '../../validation/report/hooks'
import {ChevronRightIcon} from '../../../shared/components/icons'

export function ProfileTagList() {
  const {t} = useTranslation()

  const [{age, penaltySeconds, totalShortFlipPoints, totalQualifiedFlips}] =
    useIdentity()

  const epoch = useEpochState()

  const score = useTotalValidationScore()

  const inviteScore = useInviteScore()

  return (
    <Wrap spacing="1" w="full">
      {age > 0 && (
        <WrapItem>
          <SimpleProfileTag label={t('Age')} value={age} />
        </WrapItem>
      )}

      {Number.isFinite(score) && (
        <WrapItem>
          <Popover placement="top" arrowShadowColor="transparent">
            <PopoverTrigger>
              <Box>
                <SimpleProfileTag
                  label={t('Score')}
                  value={toPercent(score)}
                  cursor="help"
                />
              </Box>
            </PopoverTrigger>
            <PopoverContent border="none" fontSize="sm" w="max-content">
              <PopoverArrow bg="graphite.500" />
              <PopoverBody bg="graphite.500" borderRadius="sm" p="2" pt="1">
                <Stack>
                  <Stack spacing="0.5">
                    <Text color="mutedOnDark" lineHeight="shorter">
                      {t('Total score')}
                    </Text>
                    <Text color="white" lineHeight="4">
                      {t(
                        `{{totalShortFlipPoints}} out of {{totalQualifiedFlips}}`,
                        {
                          totalShortFlipPoints,
                          totalQualifiedFlips,
                        }
                      )}
                    </Text>
                  </Stack>
                  <Stack spacing="0.5">
                    <Text color="mutedOnDark" lineHeight="shorter">
                      {t('Epoch #{{epoch}}', {epoch: epoch?.epoch})}
                    </Text>
                    <TextLink
                      href="/validation/report"
                      color="white"
                      lineHeight="4"
                    >
                      {t('Validation report')}
                      <ChevronRightIcon />
                    </TextLink>
                  </Stack>
                </Stack>
              </PopoverBody>
            </PopoverContent>
          </Popover>
        </WrapItem>
      )}

      {penaltySeconds > 0 && (
        <WrapItem>
          <ProfileTag bg={[null, 'red.012']}>
            <ProfileTagLabel color="red.text">
              {t('Mining penalty')}
            </ProfileTagLabel>
            <ProfileTagValue color="red.text">
              {humanizeDuration(penaltySeconds)}
            </ProfileTagValue>
          </ProfileTag>
        </WrapItem>
      )}

      {inviteScore > 0 && (
        <WrapItem>
          <ProfileTagPopover>
            <ProfileTagPopoverTrigger>
              <ProfileTag
                cursor="help"
                bg={
                  // eslint-disable-next-line no-nested-ternary
                  inviteScore < 0.75
                    ? 'red.010'
                    : inviteScore < 0.99
                    ? 'orange.010'
                    : 'green.010'
                }
                color={
                  // eslint-disable-next-line no-nested-ternary
                  inviteScore < 0.75
                    ? 'red.text'
                    : inviteScore < 0.99
                    ? 'orange.text'
                    : 'green.text'
                }
              >
                <ProfileTagLabel>{t('Invitation rewards')}</ProfileTagLabel>
                <ProfileTagValue>{toPercent(inviteScore)}</ProfileTagValue>
              </ProfileTag>
            </ProfileTagPopoverTrigger>
            <ProfileTagPopoverContent>
              <Stack spacing="2px" w={40}>
                <Text color="xwhite.040" lineHeight="base">
                  {t(
                    'You will get {{invitationRewardRatio}} of the invitation rewards if your invite is activated now',
                    {invitationRewardRatio: toPercent(inviteScore)}
                  )}
                </Text>
                <TextLink
                  href="/social?view=contacts"
                  color="white"
                  lineHeight="base"
                >
                  {t('Check invites')}
                  <ChevronRightIcon />
                </TextLink>
              </Stack>
            </ProfileTagPopoverContent>
          </ProfileTagPopover>
        </WrapItem>
      )}
    </Wrap>
  )
}

function ProfileTag({children, ...props}) {
  return (
    <Tag
      bg={[null, 'gray.016']}
      borderRadius={[null, 'xl']}
      borderBottomWidth={[1, 0]}
      borderBottomColor="gray.100"
      color="gray.500"
      fontSize={['base', 'sm']}
      px={[null, '3']}
      pt={['2', 0]}
      pb={['2.5', 0]}
      w={['full', null]}
      {...props}
    >
      <Stack direction={['column', 'row']} spacing={['1.5', '1']} w={['full']}>
        {children}
      </Stack>
    </Tag>
  )
}

function ProfileTagLabel(props) {
  return <Text {...props} />
}

function ProfileTagValue(props) {
  return <Text color={['muted', 'inherit']} {...props} />
}

// eslint-disable-next-line react/display-name
const SimpleProfileTag = React.forwardRef(({label, value, ...props}, ref) => (
  <ProfileTag ref={ref} {...props}>
    <ProfileTagLabel>{label}</ProfileTagLabel>
    <ProfileTagValue>{value}</ProfileTagValue>
  </ProfileTag>
))

export function ProfileTagPopover(props) {
  return <Popover placement="top" arrowShadowColor="transparent" {...props} />
}

function ProfileTagPopoverTrigger({children}) {
  return (
    <PopoverTrigger>
      <Box>{children}</Box>
    </PopoverTrigger>
  )
}

function ProfileTagPopoverContent({children}) {
  return (
    <PopoverContent
      border="none"
      fontSize="sm"
      w="fit-content"
      zIndex="popover"
      _focus={{
        outline: 'none',
      }}
    >
      <PopoverArrow bg="graphite.500" />
      <PopoverBody bg="graphite.500" borderRadius="sm" p="2" pt="1">
        {children}
      </PopoverBody>
    </PopoverContent>
  )
}

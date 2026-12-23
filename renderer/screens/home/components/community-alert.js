/* eslint-disable react/prop-types */
import {Box, Flex, Button, Alert} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {DiscordIcon, TelegramIcon} from '../../../shared/components/icons'

/** Where the community talks: the same links as the phone app. */
const COMMUNITY_LINKS = [
  {
    name: 'Telegram',
    href: 'https://t.me/IdenaNetworkPublic',
    icon: TelegramIcon,
  },
  {
    name: 'Discord',
    href: 'https://discord.com/invite/idena-community-634481767352369162',
    icon: DiscordIcon,
  },
]

export function CommunityAlert({onClose}) {
  const {t} = useTranslation()

  return (
    <Alert
      variant="solid"
      bg="blue.solid"
      justifyContent="center"
      flexShrink={0}
      boxShadow="0 3px 12px 0 rgb(255 163 102 /0.1), 0 2px 3px 0 rgb(255 163 102 /0.2)"
      color="white"
      fontWeight={500}
      rounded="md"
      h={10}
      mt={2}
      mx={2}
      w="auto"
    >
      <Flex flexGrow={1}>
        <Flex flexGrow={1} alignItems="center" justifyContent="center">
          <Box ml={6}>{t('Talk with the Idena community')}</Box>
          {COMMUNITY_LINKS.map(({name, href, icon: LinkIcon}) => (
            <Button
              key={name}
              variant="link"
              colorScheme="white"
              ml={4}
              fontWeight={500}
              leftIcon={<LinkIcon boxSize="5" />}
              _active={null}
              onClick={() => global.openExternal(href)}
            >
              {name}
            </Button>
          ))}
        </Flex>
        <Flex ml="auto">
          <Button
            variant="link"
            colorScheme="white"
            minW={12}
            px={2}
            height={10}
            fontWeight={500}
            _hover={null}
            _active={null}
            onClick={onClose}
          >
            {t('Close')}
          </Button>
        </Flex>
      </Flex>
    </Alert>
  )
}

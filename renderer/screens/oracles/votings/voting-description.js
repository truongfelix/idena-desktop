/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {Box, Stack, Text, Button, HStack} from '@chakra-ui/react'
import {ExternalLink} from '../../../shared/components/components'
import {getUrls} from './utils'
import {AdImage} from '../ads/components'
import {AD_MEDIA_SIZE} from '../ads/ad-content'

function splitMany(str, ...separators) {
  const acc = []
  let nextStr = str

  for (const s of separators) {
    const [s1, s2] = nextStr.split(s)
    acc.push(s1, s)
    nextStr = s2
  }

  acc.push(nextStr)

  return acc
}

export function Linkify({onClick, children}) {
  if (!children) return null

  if (typeof children !== 'string') throw new Error('Only text nodes supported')

  const urls = getUrls(children)
  const parts = urls.length > 0 ? splitMany(children, ...urls) : [children]

  return (
    <>
      {parts.map((part) =>
        part.startsWith('http') ? (
          <Button
            variant="link"
            colorScheme="blue"
            fontWeight={500}
            _hover={{background: 'transparent'}}
            _focus={{
              outline: 'none',
            }}
            onClick={() => {
              onClick(part)
            }}
          >
            {part}
          </Button>
        ) : (
          // eslint-disable-next-line react/jsx-no-useless-fragment
          <>{part}</>
        )
      )}
    </>
  )
}

export function OracleAdDescription({ad}) {
  const {t} = useTranslation()

  return (
    <Stack spacing="7" bg="surface" rounded="lg" p="6" pt="4">
      <Stack spacing="2">
        <Stack spacing="1">
          <Text fontWeight={500}>{ad.title}</Text>
          <Text color="muted">{ad.desc}</Text>
        </Stack>
        <Stack alignItems="flex-start" spacing={4}>
          <ExternalLink
            href={ad.url}
            fontWeight={500}
            withArrow={false}
            textProps={{wordBreak: 'break-all', whiteSpace: 'normal'}}
            noOfLines={1}
            maxW="full"
          >
            {ad.url}
          </ExternalLink>
        </Stack>
      </Stack>
      <HStack spacing="6">
        <HStack spacing="4">
          <AdImage src={ad.media} w="10" objectFit="cover" />
          <Box>
            <Text>{t('Media')}</Text>
            <Text fontSize="sm" color="muted">
              {t('{{size}}x{{size}}px', {size: AD_MEDIA_SIZE})}
            </Text>
          </Box>
        </HStack>
        <HStack spacing="4">
          <AdImage src={ad.thumb} w="10" objectFit="cover" />
          <Box>
            <Text>{t('Thumbnail')}</Text>
            <Text fontSize="sm" color="muted">
              {t('80x80 px')}
            </Text>
          </Box>
        </HStack>
      </HStack>
    </Stack>
  )
}

export function MaliciousAdOverlay({children}) {
  return (
    <Box position="relative" filter="blur(2px)">
      <Box
        position="absolute"
        inset={0}
        backdropFilter="blur(2px)"
        zIndex="banner"
      />
      {children}
    </Box>
  )
}

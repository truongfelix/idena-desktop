/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {hiddenEntries} from '../hiding'
import {Chip} from '../components/chips'
import {ModeratedLine} from '../components/moderated'
import {NearRow} from '../components/near-row'
import {PostRow} from '../components/post'
import {MoreOnScroll, PAGE_SIZE, Rows, useShownCount} from './common'

/** A saved post that cannot be shown, why, and the way to take it out of the list. */
function MissingPost({entry: {hash, node}, onRemove}) {
  const {t} = useTranslation()
  return (
    <HStack spacing={3} px={3} py={3}>
      <Stack spacing={0} flex={1} minW={0}>
        {node?.moderated ? (
          <ModeratedLine node={node} />
        ) : (
          <>
            <Text fontFamily="mono" fontSize="sm">
              {`${hash.slice(0, 10)}…${hash.slice(-6)}`}
            </Text>
            <SmallText>
              {node
                ? t(
                    'Its author is blocked. Unblock them in Social settings to see it.'
                  )
                : t('Not in the posts read so far.')}
            </SmallText>
          </>
        )}
      </Stack>
      <Chip onClick={onRemove}>{t('Remove from saved')}</Chip>
    </HStack>
  )
}

/** The posts, replies and comments saved, the last saved first; a click opens one in its thread. */
export function SavedPosts({now, openThread, openProfile}) {
  const {t} = useTranslation()
  const {feed, savedPosts, setPostSaved, hidden, me} = useSocial()
  const [shown, setShown] = useShownCount('saved.shown')
  const entries = React.useMemo(() => {
    const found = new Map(
      hiddenEntries(feed, savedPosts).map((entry) => [entry.hash, entry])
    )
    return [...savedPosts].reverse().map((hash) => found.get(hash))
  }, [feed, savedPosts])
  const isShown = ({node}) =>
    node &&
    !node.moderated &&
    (node.call.author === me || !hidden.blocked.has(node.call.author))
  return (
    <>
      <SmallText>
        {t('For you alone: kept on this computer, never published.', {
          nsSeparator: '|',
        })}
      </SmallText>
      {entries.length === 0 && (
        <SmallText>
          {t('Nothing is saved yet. To save a post: the bookmark under it.', {
            nsSeparator: '|',
          })}
        </SmallText>
      )}
      <Rows>
        {entries.slice(0, shown).map((entry) =>
          isShown(entry) ? (
            <NearRow key={entry.hash} id={entry.hash}>
              {() => (
                <PostRow
                  node={entry.node}
                  now={now}
                  onOpen={() => openThread(entry.threadId, entry.node.id)}
                  onProfile={openProfile}
                />
              )}
            </NearRow>
          ) : (
            <MissingPost
              key={entry.hash}
              entry={entry}
              onRemove={() => setPostSaved(entry.hash, false)}
            />
          )
        )}
      </Rows>
      <MoreOnScroll
        shown={shown}
        total={entries.length}
        onMore={() => setShown(shown + PAGE_SIZE)}
      />
    </>
  )
}

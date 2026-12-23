/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Flex, HStack, Stack, Text, useClipboard} from '@chakra-ui/react'
import {
  Dialog,
  DialogBody,
  DialogFooter,
} from '../../../shared/components/components'
import {SecondaryButton} from '../../../shared/components/button'
import {useSocial} from '../provider'
import {validTipAmount} from '../calls'
import {IdentityLabel, NameLink} from './identity'
import {TipDialog} from './send-dialogs'
import {PersonAvatar} from './profile-public'
import {TimeAgo} from './rich-text'
import {
  BookmarkFilledIcon,
  BookmarkIcon,
  CheckIcon,
  CoinIcon,
  CommentIcon,
  HeartFilledIcon,
  HeartIcon,
  LinkIcon,
  ReplyIcon,
} from './icons'
import {LIKED, LINK, MUTED, TIPPED} from './theme'
import {likeCount, replyCount, tipTotal} from '../feed'
import {tipText} from '../format'
import {postLink} from '../post-links'
import {displayName} from '../people'

const stop = (e) => e.stopPropagation()

/** A button of the actions row: an icon and its text, in the action's color under the pointer or once done. */
function ActionButton({
  icon: ActionIcon = null,
  label,
  tint,
  isDone = false,
  isDisabled = false,
  onClick,
  children = null,
  ...props
}) {
  return (
    <Box
      as="button"
      type="button"
      aria-label={label}
      title={label}
      disabled={isDisabled}
      display="inline-flex"
      alignItems="center"
      h={8}
      px={2}
      rounded="full"
      fontSize="sm"
      fontWeight={500}
      whiteSpace="nowrap"
      color={isDone ? tint : MUTED}
      opacity={isDisabled ? 0.5 : 1}
      cursor={isDisabled ? 'default' : 'pointer'}
      transition="color 0.15s, background-color 0.15s"
      _hover={isDisabled ? undefined : {color: tint, bg: 'gray.50'}}
      _focusVisible={{boxShadow: 'outline'}}
      onClick={onClick}
      {...props}
    >
      {ActionIcon && <ActionIcon />}
      {children !== null && (
        <Box as="span" ml={ActionIcon ? 1.5 : 0}>
          {children}
        </Box>
      )}
    </Box>
  )
}

/**
 * The likes of a post as shown now: {liked, count, waits}. A like or an unlike on its way counts at once, and `waits`:
 * neither can be asked again before its block.
 */
export function likeState(node, me, {pendingLikes, pendingUnlikes}) {
  const inBlock = node.likeCalls.some(({author}) => author === me)
  const liking = pendingLikes.has(node.id)
  const unliking = pendingUnlikes.has(node.id)
  const liked = (inBlock || liking) && !unliking
  const count = likeCount(node) + Number(liked) - Number(inBlock)
  return {liked, count: Math.max(0, count), waits: liking || unliking}
}

/** Copies the post's page on the website, `link`: anyone can open it. */
function CopyLinkButton({link}) {
  const {t} = useTranslation()
  const {hasCopied, onCopy} = useClipboard(link)
  return (
    <ActionButton
      icon={hasCopied ? CheckIcon : LinkIcon}
      label={t('Copy the link')}
      tint={LINK}
      isDone={hasCopied}
      onClick={onCopy}
    >
      {hasCopied ? t('Copied') : null}
    </ActionButton>
  )
}

/** Saves the post for later, on this computer alone, or takes it out of the saved ones. */
function SaveButton({hash}) {
  const {t} = useTranslation()
  const {savedPosts, setPostSaved} = useSocial()
  const isSaved = savedPosts.includes(String(hash).toLowerCase())
  return (
    <ActionButton
      icon={isSaved ? BookmarkFilledIcon : BookmarkIcon}
      label={isSaved ? t('Remove from saved') : t('Save the post')}
      tint={LINK}
      isDone={isSaved}
      onClick={() => setPostSaved(hash, !isSaved)}
    />
  )
}

/**
 * The counters and actions of a post, reply or comment: the likes (the heart filled once liked, by the scan or a like
 * still on its way), the answers (in a thread: answer it), Tip and the iDNA tipped. A count shows once it is not zero.
 * A click on the count of the likes or the tips opens who liked and tipped; one's own post has no Tip, only its tipped
 * total. Each of these actions shows its fee before anything is sent. At the end, Copy the link and Save, which send
 * nothing. `onAnswers` opens the thread.
 */
export function ActionBar({node, onAnswers, onProfile, showAnswers = true}) {
  const {t} = useTranslation()
  const {me, names, targets, sending} = useSocial()
  const [isWhoOpen, setIsWhoOpen] = React.useState(false)
  const [isTipOpen, setIsTipOpen] = React.useState(false)
  const {liked, count: likes, waits} = likeState(node, me, sending)
  const answers = replyCount(node)
  const tips = tipTotal(node)
  const target = targets.get(node.id)
  const canAct = sending.canAct && Boolean(target)
  const {author: postAuthor} = node.call
  const isOwn = postAuthor === me
  const openWho = () => setIsWhoOpen(true)
  const link = postLink(node.id)
  return (
    // A click here, or in the dialogs opened from here, is not one on the post.
    <HStack
      spacing={5}
      align="center"
      // The first icon under the text's edge, its button around it.
      position="relative"
      left={-2}
      flexWrap="wrap"
      onClick={stop}
      cursor="default"
    >
      <Flex>
        <ActionButton
          icon={liked ? HeartFilledIcon : HeartIcon}
          label={liked ? t('Unlike') : t('Like')}
          tint={LIKED}
          isDone={liked}
          isDisabled={!canAct || waits}
          onClick={() =>
            liked
              ? sending.prepareUnlike(node.id)
              : sending.prepareLike(node.id)
          }
        />
        {likes > 0 && (
          <ActionButton
            label={t('Who liked and tipped')}
            tint={LIKED}
            isDone={liked}
            px={1.5}
            ml={-1}
            onClick={openWho}
          >
            {likes}
          </ActionButton>
        )}
      </Flex>
      {showAnswers ? (
        <ActionButton
          icon={CommentIcon}
          label={t('Answers')}
          tint={LINK}
          onClick={onAnswers}
        >
          {answers > 0 ? answers : null}
        </ActionButton>
      ) : (
        <ActionButton
          icon={ReplyIcon}
          label={t('Answer')}
          tint={LINK}
          isDisabled={!canAct}
          onClick={() => sending.startDraft(target, node.call)}
        >
          {t('Reply')}
        </ActionButton>
      )}
      {isOwn ? (
        tips > 0 && (
          <ActionButton
            icon={CoinIcon}
            label={t('Who liked and tipped')}
            tint={TIPPED}
            onClick={openWho}
          >
            {tipText(tips)}
          </ActionButton>
        )
      ) : (
        <Flex>
          <ActionButton
            icon={CoinIcon}
            label={t('Tip')}
            tint={TIPPED}
            isDisabled={!canAct}
            onClick={() => setIsTipOpen(true)}
          >
            {tips > 0 ? null : t('Tip')}
          </ActionButton>
          {tips > 0 && (
            <ActionButton
              label={t('Who liked and tipped')}
              tint={TIPPED}
              px={1.5}
              ml={-1}
              onClick={openWho}
            >
              {tipText(tips)}
            </ActionButton>
          )}
        </Flex>
      )}
      <Box flex={1} />
      <Flex>
        {link && <CopyLinkButton link={link} />}
        <SaveButton hash={node.call.hash} />
      </Flex>
      {isTipOpen && (
        <TipDialog
          name={displayName(postAuthor, names)}
          onClose={() => setIsTipOpen(false)}
          onNext={(amount) => {
            setIsTipOpen(false)
            sending.prepareTip(node.id, amount, displayName(postAuthor, names))
          }}
        />
      )}
      {isWhoOpen && (
        <WhoDialog
          node={node}
          onClose={() => setIsWhoOpen(false)}
          onProfile={(address) => {
            setIsWhoOpen(false)
            onProfile(address)
          }}
        />
      )}
    </HStack>
  )
}

/** The counts of a post alone, without its actions (a profile's lists). */
export function Counts({node}) {
  return (
    <HStack spacing={5} color={MUTED} fontSize="sm">
      {[
        [HeartIcon, likeCount(node)],
        [CommentIcon, replyCount(node)],
        [CoinIcon, tipText(tipTotal(node))],
      ].map(([CountIcon, count], index) => (
        <HStack key={index} spacing={1.5}>
          <CountIcon boxSize={4} />
          <Text>{count}</Text>
        </HStack>
      ))}
    </HStack>
  )
}

/** One who liked or tipped (`amount`): the picture, the name over the identity, and when. */
function WhoLine({address, amount = null, time, onProfile}) {
  const now = Math.floor(Date.now() / 1000)
  return (
    <HStack spacing={3}>
      <PersonAvatar
        address={address}
        boxSize={8}
        rounded="md"
        cursor="pointer"
        onClick={() => onProfile(address)}
      />
      <Stack spacing={0} flex={1} minW={0}>
        <NameLink address={address} onProfile={onProfile} noOfLines={1} />
        <IdentityLabel address={address} withAge fontSize="sm" />
      </Stack>
      <Stack spacing={0} align="flex-end">
        {amount && <Text fontWeight={600}>{amount}</Text>}
        <TimeAgo time={time} now={now} />
      </Stack>
    </HStack>
  )
}

/** Who liked and who tipped, newest first: a click on a post's likes or tips opens it. */
function WhoDialog({node, onClose, onProfile}) {
  const {t} = useTranslation()
  const likes = [...node.likeCalls].reverse()
  const tips = [...node.tips].reverse()
  const total = tipTotal(node)
  return (
    <Dialog title={t('Likes and tips')} isOpen onClose={onClose} size="md">
      <DialogBody>
        <Stack spacing={3} maxH="420px" overflowY="auto">
          {likes.length > 0 && (
            <HStack spacing={2} fontWeight={600}>
              <HeartFilledIcon color={LIKED} />
              <Text>{t('{{count}} likes', {count: likes.length})}</Text>
            </HStack>
          )}
          {likes.map((like) => (
            <WhoLine
              key={like.hash}
              address={like.author}
              time={like.time}
              onProfile={onProfile}
            />
          ))}
          {tips.length > 0 && (
            <HStack spacing={2} fontWeight={600} pt={2}>
              <CoinIcon color={TIPPED} />
              <Text>
                {t('{{total}} iDNA in {{count}} tips', {
                  total: tipText(total),
                  count: tips.length,
                })}
              </Text>
            </HStack>
          )}
          {tips.map((tip) => (
            <WhoLine
              key={tip.hash}
              address={tip.from}
              amount={`${tipText(validTipAmount(tip))} iDNA`}
              time={tip.time}
              onProfile={onProfile}
            />
          ))}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton>
      </DialogFooter>
    </Dialog>
  )
}

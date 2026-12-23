/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Link, Text} from '@chakra-ui/react'
import {linkLabel, textParts} from '../links'
import {mentionParts} from '../mentions'
import {fullTime, timeAgo} from '../format'
import {LINK, MUTED} from './theme'
import {linkedPost} from '../post-links'

/** The claimed names and what opens a profile, for the mentions of the texts: {addressOf (a Map), names, open}. */
export const MentionContext = React.createContext({
  addressOf: new Map(),
  names: {},
  open: null,
})

/** Opens the post `id` in the app, for the links to the website's posts; false when it is not read yet. */
export const OpenPostContext = React.createContext(() => false)

/**
 * A text without web addresses, its "@name" and its account addresses leading to the profile. "@0x…" shows the name
 * its account claimed; an address alone stays as written, to be read and copied.
 */
function Mentions({text, linkProps}) {
  const {addressOf, names, open} = React.useContext(MentionContext)
  return mentionParts(text, addressOf).map(({text: part, address}, index) =>
    address && open ? (
      <Link
        key={index}
        as="button"
        type="button"
        title={address}
        color={LINK}
        textAlign="start"
        wordBreak="break-all"
        userSelect="text"
        {...linkProps}
        onClick={(e) => {
          e.stopPropagation()
          open(address)
        }}
      >
        {(part.startsWith('@0x') && names[address]) || part}
      </Link>
    ) : (
      part
    )
  )
}

/** A long address on one line, its end out of view; copied, it is whole. */
const CUT = {
  display: 'inline-block',
  maxW: 'min(100%, 44ch)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  verticalAlign: 'bottom',
}

/**
 * A web address: a click opens the browser, not the post it is in; the whole address under the pointer. A link to a post
 * that the app has read opens it here.
 */
function WebLink({text, url, linkProps}) {
  const {label, canCut} = linkLabel(text, url)
  const openPost = React.useContext(OpenPostContext)
  return (
    <Link
      href={url}
      title={url}
      color={LINK}
      wordBreak="break-all"
      {...(canCut ? CUT : {})}
      {...linkProps}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const post = linkedPost(url)
        if (post === null || !openPost(post)) global.openExternal(url)
      }}
    >
      {label}
    </Link>
  )
}

/**
 * A text written by someone, its line breaks kept and its web addresses links (links.js): a click opens the browser,
 * not the post it is in. `linkProps`: how they look, where the usual blue does not read.
 */
export function RichText({text, linkProps, ...props}) {
  const parts = React.useMemo(() => textParts(text), [text])
  return (
    <Text whiteSpace="pre-wrap" wordBreak="break-word" {...props}>
      {parts.map(({text: part, url}, index) =>
        url ? (
          <WebLink key={index} text={part} url={url} linkProps={linkProps} />
        ) : (
          <Mentions key={index} text={part} linkProps={linkProps} />
        )
      )}
    </Text>
  )
}

/** How long ago `time` was; the date and time in full under the pointer. */
export function TimeAgo({time, now, ...props}) {
  const {i18n} = useTranslation()
  return (
    <Text
      as="time"
      dateTime={new Date(time * 1000).toISOString()}
      title={fullTime(time, i18n?.language)}
      color={MUTED}
      fontSize="sm"
      whiteSpace="nowrap"
      {...props}
    >
      {timeAgo(time, now)}
    </Text>
  )
}

/** A click on a card opens it, but not the end of a selection of its text (to copy it). */
export const unlessSelecting = (open) => () => {
  if (String(window.getSelection?.() ?? '') === '') open()
}

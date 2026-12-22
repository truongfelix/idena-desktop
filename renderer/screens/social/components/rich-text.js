/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Link, Text} from '@chakra-ui/react'
import {textParts} from '../links'
import {fullTime, timeAgo} from '../format'
import {LINK, MUTED} from './theme'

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
          <Link
            // eslint-disable-next-line react/no-array-index-key
            key={index}
            href={url}
            title={url}
            color={LINK}
            wordBreak="break-all"
            {...linkProps}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              global.openExternal(url)
            }}
          >
            {part}
          </Link>
        ) : (
          part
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

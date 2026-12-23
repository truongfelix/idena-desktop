import React from 'react'
import {fromBase64, openAesGcm} from './aes'
import {ipfsCid} from './calls'
import {useIpfsContent} from './hooks'
import {MediaFormat, MediaKind, kindOfType, sniffFormat} from './media-type'

// The files of posts and messages, as bytes to show: written in the post itself (base64) or on IPFS, sealed there with
// the message's password when they come from a private message.

/** Base64 as other clients write it: in lines, or as a whole "data:" address. */
const base64Bytes = (text) =>
  fromBase64(text.replace(/^data:[^,]*,/, '').replace(/\s/g, ''))

/** A sealed file once opened: its bytes, or those it writes as base64 text; null for neither. */
export function openedFile(plain) {
  if (!plain || sniffFormat(plain) !== MediaFormat.Unknown) return plain
  const written = base64Bytes(new TextDecoder().decode(plain))
  return written && sniffFormat(written) !== MediaFormat.Unknown
    ? written
    : plain
}

const lower = (type) => String(type).toLowerCase()

/** What to show for an item {media, mediaType}: a MediaKind, 'svg' (never drawn) or null for anything else. */
export function shownKind({media, mediaType}) {
  const type = lower(mediaType)
  if (type.startsWith('image/svg')) return 'svg'
  if (!media || !/^(image|video|audio)\//.test(type)) return null
  return kindOfType(type)
}

export const isPicture = (item) =>
  [MediaKind.Picture, MediaKind.Animation].includes(shownKind(item))

/**
 * The file of `item` ({media, mediaType, mediaPassword}): {state, url, bytes, retry, retrying}, `state` 'loading',
 * 'missing' (no node has it), 'unreadable' or 'ready'. Nothing is asked for while not `enabled`.
 */
export function useMediaSource({media, mediaType, mediaPassword}, enabled) {
  const cid = ipfsCid(media)
  const {data, isError, isFetching, refetch} = useIpfsContent(
    enabled ? cid : null
  )
  const inline = React.useMemo(
    () =>
      !enabled || cid || media.startsWith('ipfs://')
        ? null
        : base64Bytes(media),
    [cid, enabled, media]
  )
  // undefined while it is being opened.
  const [opened, setOpened] = React.useState(undefined)
  React.useEffect(() => {
    if (!mediaPassword || !data) return undefined
    let alive = true
    openAesGcm(data, mediaPassword).then(
      (plain) => alive && setOpened(openedFile(plain))
    )
    return () => {
      alive = false
    }
  }, [data, mediaPassword])

  let bytes = inline
  if (cid) bytes = mediaPassword && data ? opened : data
  const url = React.useMemo(
    () =>
      bytes
        ? URL.createObjectURL(new Blob([bytes], {type: lower(mediaType)}))
        : null,
    [bytes, mediaType]
  )
  React.useEffect(() => () => url && URL.revokeObjectURL(url), [url])

  let state = 'loading'
  if (url) state = 'ready'
  else if (cid && (isError || data === null)) state = 'missing'
  else if (enabled && (!cid || (data && opened === null))) state = 'unreadable'
  return {state, url, bytes, retry: refetch, retrying: isFetching}
}

/** The pictures' sizes seen so far, by their reference: a picture shown again takes its place at once. */
const sizes = new Map()
const sizeKey = ({media}) => (media.length > 200 ? media.slice(0, 200) : media)
export const knownSize = (item) => sizes.get(sizeKey(item)) ?? null
export const keepSize = (item, size) => sizes.set(sizeKey(item), size)

/** Stills of the videos played since the app started, by reference: the cover of a post that has none. */
const stills = new Map()
const MAX_STILLS = 50
export const keptStill = (item) => stills.get(sizeKey(item)) ?? null
export function keepStill(item, url) {
  stills.set(sizeKey(item), url)
  if (stills.size > MAX_STILLS) stills.delete(stills.keys().next().value)
}

const COVER_FORMATS = [MediaFormat.Webp, MediaFormat.Jpeg, MediaFormat.Png]

/** Whether the file `bytes` may be a video's cover: a still picture. */
export const isCover = (bytes) => COVER_FORMATS.includes(sniffFormat(bytes))

/** How many times its size a small picture is shown at most: larger, it would be a blur. */
const MOST_ENLARGED = 2

/** The width (pixels) a picture takes to be at most `maxHeight` high, a small one enlarged up to twice. */
export const fittedWidth = ({width, height}, maxHeight) =>
  Math.max(
    1,
    Math.round(Math.min(width * MOST_ENLARGED, (maxHeight * width) / height))
  )

const EXTENSIONS = {
  [MediaFormat.Jpeg]: 'jpg',
  [MediaFormat.AnimatedWebp]: 'webp',
  [MediaFormat.Heif]: 'heic',
  [MediaFormat.Unknown]: 'bin',
}

/** The name a file is saved under, its extension from what the file really is. */
export function savedName(bytes) {
  const format = sniffFormat(bytes)
  return `idena-social.${EXTENSIONS[format] ?? format}`
}

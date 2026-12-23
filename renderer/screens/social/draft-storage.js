import React from 'react'
import {fromBase64} from './aes'
import {loadDraft, loadDraftMedia, saveDraft, saveDraftMedia} from './storage'

// The editor's draft kept on this computer, so that closing the app loses nothing: its text and choices, saved as they
// are typed, and its media apart (megabytes, written only when they change).

/** Bytes as base64, by pieces: a picture is too long for one call (aes.js, toBase64). */
function packBytes(bytes) {
  const PIECE = 0x8000
  let text = ''
  for (let i = 0; i < bytes.length; i += PIECE)
    text += String.fromCharCode(...bytes.subarray(i, i + PIECE))
  return btoa(text)
}

const unpackBytes = (text) => {
  const bytes = typeof text === 'string' ? fromBase64(text) : null
  return bytes?.length > 0 ? bytes : null
}

/** A draft's media (image.js, pickMedia) as JSON. */
export const packMedia = (media) =>
  media.map(({bytes, sides, cover, ...item}) => ({
    ...item,
    // The size chosen is one of `sides`.
    ...(sides
      ? {sides: sides.map((one) => ({...one, bytes: packBytes(one.bytes)}))}
      : {bytes: packBytes(bytes)}),
    ...(cover ? {cover: packBytes(cover)} : {}),
  }))

/** The media of packMedia's JSON; one that is not whole is left out. */
export function unpackMedia(json) {
  const media = []
  for (const saved of Array.isArray(json) ? json : []) {
    const {
      bytes: packed,
      sides: packedSides,
      cover: packedCover,
      ...item
    } = saved ?? {}
    const sides = Array.isArray(packedSides)
      ? packedSides
          .map((one) => ({...one, bytes: unpackBytes(one?.bytes)}))
          .filter((one) => one.bytes)
      : null
    const bytes = sides
      ? sides.find((one) => one.side === item.side)?.bytes
      : unpackBytes(packed)
    const cover = unpackBytes(packedCover)
    if (bytes && typeof item.type === 'string')
      media.push({
        ...item,
        bytes,
        ...(sides ? {sides} : {}),
        ...(cover ? {cover} : {}),
      })
  }
  return media
}

/**
 * Saves with `save` (a promise) each value it is given, at once: words typed just before the app closes are kept. While
 * one is being written only the last of the next ones waits.
 */
export function latestSaver(save) {
  let isSaving = false
  let next = null
  const run = async (value) => {
    isSaving = true
    try {
      await save(value)
    } catch (error) {
      global.logger?.error('Cannot save the draft', error?.message)
    }
    isSaving = false
    if (next) {
      const [last] = next
      next = null
      run(last)
    }
  }
  return (value) => {
    if (isSaving) next = [value]
    else run(value)
  }
}

/**
 * Keeps the editor's draft (`text`, `topic`, `textOnIpfs`, `selfHosted`, `media`) on this computer, and gives the one
 * saved to `restore` when the app starts. One that cannot be read is left as it is: nothing is saved over it.
 */
export function useSavedDraft(
  {text, topic, textOnIpfs, selfHosted, media},
  restore
) {
  const [isLoaded, setIsLoaded] = React.useState(false)
  const restoreRef = React.useRef(restore)

  React.useEffect(() => {
    let alive = true
    Promise.all([loadDraft(), loadDraftMedia()])
      .then(([saved, savedMedia]) => {
        if (!alive) return
        restoreRef.current({...saved, media: unpackMedia(savedMedia)})
        setIsLoaded(true)
      })
      .catch((error) =>
        global.logger?.error('Cannot read the saved draft', error?.message)
      )
    return () => {
      alive = false
    }
  }, [])

  const {current: textSaver} = React.useRef(latestSaver(saveDraft))
  const {current: mediaSaver} = React.useRef(
    latestSaver((list) => saveDraftMedia(packMedia(list)))
  )

  React.useEffect(() => {
    if (isLoaded) textSaver({text, topic, textOnIpfs, selfHosted})
  }, [isLoaded, selfHosted, text, textOnIpfs, textSaver, topic])

  React.useEffect(() => {
    if (isLoaded) mediaSaver(media)
  }, [isLoaded, media, mediaSaver])
}

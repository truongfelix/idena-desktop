import dayjs from 'dayjs'
import {loadPersistentStateValue, persistItem} from '../../shared/utils/persist'
import {FlipType} from '../../shared/types'

export function didArchiveFlips(epoch) {
  const persistedState = loadPersistentStateValue('flipArchive', epoch)
  if (persistedState) return persistedState.archived
  return false
}

export function archiveFlips() {
  const {getFlips, saveFlips} = global.flipStore
  saveFlips(
    getFlips().map((flip) =>
      flip.type === FlipType.Archived
        ? flip
        : {...flip, type: FlipType.Archived}
    )
  )
}

export const freshFlip = ({createdAt, modifiedAt = createdAt}) =>
  dayjs().diff(modifiedAt, 'day') < 30

export const outdatedFlip = ({createdAt, modifiedAt = createdAt}) =>
  dayjs().diff(modifiedAt, 'day') >= 30

export function handleOutdatedFlips() {
  const {getFlips, saveFlips} = global.flipStore
  const flips = getFlips()
  if (flips.filter(outdatedFlip).length > 0) saveFlips(flips.filter(freshFlip))
}

export function markFlipsArchived(epoch) {
  const persistedState = loadPersistentStateValue('flipArchive', epoch)
  if (persistedState && persistedState.archived) return
  // The store bridge takes string keys only: a number threw (swallowed), so the epoch was never marked and the
  // flips were archived again at every start.
  persistItem('flipArchive', String(epoch), {
    archived: true,
    archivedAt: new Date().toISOString(),
  })
}

import {useQuery, useQueryClient} from 'react-query'
import React from 'react'
import {socialRpc, socialRpcSettled} from './node'
import {
  holderOf,
  parseRecipient,
  profilesEnabled,
  readProfiles,
  readTrust,
  readTrustsGiven,
  recipientAddress,
} from './profiles'
import {
  readChallenge,
  readMembers,
  readOffer,
  readOffersFrom,
  readOffersTo,
} from './vouching'
import {calledAddresses} from './mentions'
import {readIdentities} from './profile-lists'
import {useModeratedProfile} from './moderation-hooks'

/** How long a read profile or Trust count is shown before it is read again. */
const PROFILE_STALE_MS = 10 * 60 * 1000

/** The addresses a feed shows: the authors of its posts, answers and likes, the tippers, and who is called by "@0x…". */
export function feedAddresses(feed) {
  const addresses = new Set()
  const walk = (node) => {
    addresses.add(node.call.author)
    calledAddresses(node.call.message).forEach((a) => addresses.add(a))
    for (const like of node.likeCalls || []) addresses.add(like.author)
    for (const tip of node.tips || []) if (tip.from) addresses.add(tip.from)
    for (const reply of node.replies || []) walk(reply)
  }
  feed.forEach(walk)
  return addresses
}

/**
 * The query of the feed's profiles (useProfiles) for a sorted list of lowercase addresses; `read` reads them. A
 * failed read is tried again until the node answers, after react-query's own pause (1 s, doubling up to 30 s): a node
 * that just started answers only bcn_ calls for its first seconds, and a feed left without its profiles showed no
 * names and no pictures until the window was focused again.
 */
export function feedProfilesQuery(
  list,
  read = (addresses) => readProfiles(socialRpcSettled, addresses)
) {
  return {
    queryKey: ['profiles', list.join(',')],
    queryFn: () => read(list),
    enabled: profilesEnabled && list.length > 0,
    staleTime: PROFILE_STALE_MS,
    keepPreviousData: true,
    retry: true,
  }
}

/**
 * Whether the feed's profiles are being read, from the query's result: not once a read failed, while it is tried
 * again (the notices waiting for names would wait for every one of them).
 */
export const profilesReading = ({isFetching, failureCount}) =>
  isFetching && failureCount === 0

/**
 * The profiles (readProfiles) of `addresses`, by lowercase address (`profiles`; {} before the first read, or without
 * a profiles contract), and whether they are being read (`reading`: a new address keeps the previous profiles until
 * the read ends; profilesReading). Read again after PROFILE_STALE_MS, or when `refreshProfiles` is called after a
 * change.
 */
export function useProfiles(addresses) {
  const list = React.useMemo(
    () =>
      [
        ...new Set([...addresses].filter(Boolean).map((a) => a.toLowerCase())),
      ].sort(),
    [addresses]
  )
  const result = useQuery(feedProfilesQuery(list))
  return {profiles: result.data || {}, reading: profilesReading(result)}
}

/** The profile of one address (readProfiles), with its loading state and error. */
export function useProfile(address) {
  const key = address ? address.toLowerCase() : null
  const query = useQuery(
    ['profile', key],
    async () => (await readProfiles(socialRpcSettled, [key]))[key],
    {enabled: profilesEnabled && Boolean(key), staleTime: PROFILE_STALE_MS}
  )
  // A banned account shows no name, bio or picture while Community moderation is on (moderation-feed.js).
  const data = useModeratedProfile(query.data, key)
  return data === query.data ? query : {...query, data}
}

/** The query of the Trust of `target` (useTrust), for reading several at once. */
export function trustQuery(target) {
  const key = target ? String(target).toLowerCase() : null
  return {
    queryKey: ['trust', key],
    queryFn: () => readTrust(socialRpc, socialRpcSettled, key),
    enabled: profilesEnabled && Boolean(key),
    staleTime: PROFILE_STALE_MS,
  }
}

/** The Trust of `target` (an address or "r/<topic>"): its givers and the counts (readTrust). */
export const useTrust = (target) => useQuery(trustQuery(target))

/** Asks the node again for what it did not answer of the profile, the Trust and the lists on screen. */
export function useRetryProfile() {
  const client = useQueryClient()
  return React.useCallback(
    () =>
      client.refetchQueries({
        active: true,
        predicate: ({queryKey, state}) =>
          state.status === 'error' &&
          ['profile', 'trust'].includes(queryKey[0]),
      }),
    [client]
  )
}

/** Reads the profiles and Trust again: after a change of one's own in a block. */
export function useRefreshProfiles() {
  const client = useQueryClient()
  return React.useCallback(() => {
    client.invalidateQueries('profiles')
    client.invalidateQueries('profile')
    client.invalidateQueries('trust')
    // The identities too: a profile's invitees and inviter come with them.
    client.invalidateQueries('social-identity')
  }, [client])
}

/** The identity state and age of each address (readIdentities), for a profile's lists of invitees and members. */
export function useIdentities(addresses) {
  return useQuery(
    ['profile', 'identities', addresses.join(',')],
    () => readIdentities(socialRpcSettled, addresses),
    {
      enabled: addresses.length > 0,
      staleTime: PROFILE_STALE_MS,
      keepPreviousData: true,
    }
  )
}

/** The vouches offered to `member` (readOffersTo). */
export function useOffersTo(member) {
  return useQuery(
    ['profile', 'offers-to', member],
    () => readOffersTo(socialRpc, member),
    {enabled: profilesEnabled && Boolean(member), staleTime: PROFILE_STALE_MS}
  )
}

/** The vouches `voucher` offered that wait for their answer (readOffersFrom). */
export function useOffersFrom(voucher) {
  return useQuery(
    ['profile', 'offers-from', voucher],
    () => readOffersFrom(socialRpc, voucher),
    {enabled: profilesEnabled && Boolean(voucher), staleTime: PROFILE_STALE_MS}
  )
}

/** The Trusts `giver` gives, to people and topics (readTrustsGiven). */
export function useTrustsGiven(giver) {
  return useQuery(
    ['profile', 'trusts-given', giver],
    () => readTrustsGiven(socialRpc, giver),
    {enabled: profilesEnabled && Boolean(giver), staleTime: PROFILE_STALE_MS}
  )
}

/** The members `voucher` vouches for (readMembers). */
export function useMembers(voucher) {
  return useQuery(
    ['profile', 'members', voucher],
    () => readMembers(socialRpc, voucher),
    {enabled: profilesEnabled && Boolean(voucher), staleTime: PROFILE_STALE_MS}
  )
}

/** Whether `voucher` offered to vouch for `member` (readOffer: its epoch, or null). */
export function useOffer(member, voucher) {
  return useQuery(
    ['profile', 'offer', member, voucher],
    () => readOffer(socialRpcSettled, member, voucher),
    {
      enabled: profilesEnabled && Boolean(member) && Boolean(voucher),
      staleTime: PROFILE_STALE_MS,
    }
  )
}

/** The challenge of `challenger` on `name` (readChallenge). */
export function useChallenge(name, challenger) {
  return useQuery(
    ['profile', 'challenge', name, challenger],
    () => readChallenge(socialRpcSettled, name, challenger),
    {
      enabled: profilesEnabled && Boolean(name) && Boolean(challenger),
      staleTime: PROFILE_STALE_MS,
    }
  )
}

/**
 * The recipient a "To" field names (parseRecipient), with, for "@name", its holder and the holder's profile
 * ({holder: null} when nobody holds it); `address` is whom to send to (recipientAddress).
 */
export function useRecipient(text) {
  const recipient = parseRecipient(text)
  const name = recipient.kind === 'name' ? recipient.name : null
  const query = useQuery(
    ['profile', 'recipient', name],
    async () => {
      const holder = await holderOf(socialRpcSettled, name)
      if (!holder) return {holder: null, profile: null}
      const profiles = await readProfiles(socialRpcSettled, [holder])
      return {holder, profile: profiles[holder]}
    },
    {enabled: profilesEnabled && Boolean(name), staleTime: 60 * 1000}
  )
  return {
    recipient,
    resolved: query.data ?? null,
    isLoading: query.isLoading && Boolean(name),
    isError: query.isError,
    address: recipientAddress(recipient, query.data),
  }
}

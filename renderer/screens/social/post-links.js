// The website's page of a post, reply or comment, as its own "Copy link" and the phone app's Share write it
// (SocialShare.kt): idena.social/post/<id>. An older contract's id comes after its number: the website numbers those
// contracts from 1, the oldest ("v6:12" is post 12 of the contract named v12 here).

import {idKey} from './feed'
import {isTestContract} from './contract'
import {SOCIAL_VERSIONS} from './versions'

const SITE = 'https://idena.social'

/** The older contracts, oldest first: the website's number is the place, from 1. */
const OLDER = SOCIAL_VERSIONS.slice(1).reverse()

const LINK =
  /^https?:\/\/(?:www\.)?idena\.social\/post\/(?:v(\d+)(?::|%3a))?(\d{1,15})\/?(?:[?#].*)?$/i

/** The link to the post `id` (as the feed holds it); null for what is no post of the website (a test network's). */
export function postLink(id) {
  const parts = /^([A-Za-z0-9]+:)?(\d+)$/.exec(idKey(id))
  if (!parts || isTestContract) return null
  const [, prefix, number] = parts
  if (!prefix) return `${SITE}/post/${number}`
  const place = OLDER.findIndex((version) => version.prefix === prefix)
  return place < 0 ? null : `${SITE}/post/v${place + 1}:${number}`
}

/** The id (idKey) of the post whose link `url` is; null for another address. */
export function linkedPost(url) {
  const parts = LINK.exec(String(url))
  if (!parts) return null
  const [, place, number] = parts
  if (place === undefined) return idKey(number)
  const version = OLDER[Number(place) - 1]
  return version ? idKey(`${version.prefix}${number}`) : null
}

/** Where the post, reply or comment `id` (idKey) is in the feed: {threadId, node}; null when it is not read yet. */
export function findPost(feed, id) {
  const holds = (node) => {
    if (idKey(node.id) === id) return node
    for (const reply of node.replies) {
      const found = holds(reply)
      if (found) return found
    }
    return null
  }
  for (const node of feed) {
    const found = holds(node)
    if (found) return {threadId: node.id, node: found}
  }
  return null
}

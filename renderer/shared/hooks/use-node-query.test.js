import React from 'react'
import {renderToString} from 'react-dom/server'
import {useQuery} from 'react-query'
import {HASH_IN_MEMPOOL} from '../utils/utils'
import {useTrackTx} from './use-node-query'

jest.mock('react-query', () => ({
  ...jest.requireActual('react-query'),
  useQuery: jest.fn(() => ({})),
}))
jest.mock('../providers/identity-context', () => ({
  useIdentityState: jest.fn(),
}))

// What the tracker does with each answer of the node about the transaction.
function track(hash, onMined) {
  function Probe() {
    useTrackTx(hash, {onMined})
    return null
  }
  renderToString(<Probe />)
  const [, , {onSuccess}] = useQuery.mock.calls.find(
    ([[method]]) => method === 'bcn_transaction'
  )
  return onSuccess
}

it('tells once that a transaction is in a block, whatever the number of answers', () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const onMined = jest.fn()
  const answer = track('0x1', onMined)

  answer({blockHash: HASH_IN_MEMPOOL})
  expect(onMined).not.toHaveBeenCalled()

  // Two questions, one for each of two blocks, can be on their way together.
  answer({blockHash: '0xblock'})
  answer({blockHash: '0xblock'})
  expect(onMined).toHaveBeenCalledTimes(1)
})

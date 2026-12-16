import {prepareSocialAction} from './execute'

// An action kept in To approve names a post by its number; contract v7 numbers its posts from 1 again (B-342).
describe('a Social action from To approve', () => {
  const feed = [
    {
      id: 12,
      call: {author: '0xyyyy'},
      replies: [{id: 13, call: {author: '0xzzzz'}, replies: []}],
    },
  ]
  const call = async () => {
    throw new Error('no node call expected')
  }

  it('is refused when the post with its number is now another author’s', async () => {
    // eslint-disable-next-line no-await-in-loop
    for (const action of ['like', 'tip', 'reply'])
      await expect(
        prepareSocialAction(
          {
            action,
            amount: 5,
            body: 'hi',
            target: {postId: 12, author: '0xxxxx', postTarget: {replyTo: 12}},
          },
          {feed},
          {call}
        )
      ).rejects.toThrow('the post is no longer the one proposed')
  })

  it('is refused on a post deleted since, and left to the contract when the feed does not hold it', async () => {
    const deleted = [
      {id: 12, call: {author: '0xyyyy', deleted: true}, replies: []},
    ]
    await expect(
      prepareSocialAction(
        {action: 'tip', amount: 1, target: {postId: 12, author: '0xyyyy'}},
        {feed: deleted},
        {call}
      )
    ).rejects.toThrow('the post was deleted')
    // An empty feed (loading, scan off): no refusal of its own, the call goes on.
    await expect(
      prepareSocialAction(
        {action: 'like', target: {postId: 12, author: '0xxxxx'}},
        {feed: []},
        {call}
      )
    ).rejects.toThrow('no node call expected')
  })

  it('goes on when the author matches, also for a reply', async () => {
    await expect(
      prepareSocialAction(
        {action: 'like', target: {postId: 13, author: '0xzzzz'}},
        {feed},
        {call}
      )
    ).rejects.toThrow('no node call expected')
  })
})

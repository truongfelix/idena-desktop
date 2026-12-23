import {interpret} from 'xstate'
import {flipMasterMachine} from './flip-master-machine'

const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

// A flip waiting for its block could be sent again: "Not now", "Previous step", "Next step", "Submit".
describe('submitting a flip', () => {
  let service
  afterEach(() => {
    service.stop()
  })

  const start = (submitFlip) => {
    service = interpret(
      flipMasterMachine.withConfig({
        services: {
          prepareFlip: async () => ({
            keywordPairId: 0,
            availableKeywords: [],
          }),
          loadKeywords: () => new Promise(() => {}),
          submitFlip,
        },
        actions: {persistFlip: () => {}, onError: () => {}},
      })
    )
    service.start()
    service.send({type: 'SET_EPOCH_NUMBER', epochNumber: 1})
  }
  const at = (step) => service.state.matches({editing: step})

  it('sends it once, and does not go back until it is in a block', async () => {
    const submitFlip = jest.fn(async () => ({txHash: '0x1', hash: 'cid'}))
    start(submitFlip)
    await settle()
    service.send('PICK_SUBMIT')
    service.send('SUBMIT')
    service.send('SUBMIT')
    service.send('PREV')
    expect(at('submit.submitting')).toBe(true)

    await settle()
    expect(at('submit.mining')).toBe(true)
    service.send('PREV')
    service.send('SUBMIT')
    await settle()
    expect(at('submit.mining')).toBe(true)
    expect(submitFlip).toHaveBeenCalledTimes(1)
  })

  it('goes back before it is sent, and after a refusal, which can be asked again', async () => {
    const submitFlip = jest.fn(async () => {
      throw new Error('refused')
    })
    start(submitFlip)
    await settle()
    service.send('PICK_SUBMIT')
    service.send('PREV')
    expect(at('shuffle')).toBe(true)

    service.send('NEXT')
    service.send('SUBMIT')
    await settle()
    expect(at('submit.failure')).toBe(true)
    service.send('SUBMIT')
    await settle()
    expect(submitFlip).toHaveBeenCalledTimes(2)
    service.send('PREV')
    expect(at('shuffle')).toBe(true)
  })
})

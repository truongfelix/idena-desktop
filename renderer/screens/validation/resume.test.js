import {interpret, State} from 'xstate'
import {encode} from 'rlp'
import {
  fetchFlipHashes,
  submitShortAnswers,
  submitLongAnswers,
} from '../../shared/api/validation'
import {fetchFlip} from '../../shared/api/dna'
import apiClient from '../../shared/api/api-client'
import {FlipGrade} from '../../shared/types'
import {createValidationMachine} from './machine'
import {resumeValidation} from './resume'

// The app closed in the middle of a validation, then opened again: what was running when the state was saved (the
// flips on their way, the submit at the end of the short session) must run again.

jest.mock('../../shared/api/validation', () => ({
  fetchFlipHashes: jest.fn(),
  submitShortAnswers: jest.fn(),
  submitLongAnswers: jest.fn(),
}))
jest.mock('../../shared/api/dna', () => ({fetchFlip: jest.fn()}))
jest.mock('../../shared/api/api-client', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('../flips/keyword-translations', () => ({
  fetchConfirmedKeywordTranslations: jest.fn(() => Promise.resolve([])),
}))
jest.mock('../../shared/utils/utils', () => ({
  loadKeyword: jest.fn(() => Promise.resolve({name: 'word', desc: ''})),
}))

const START = new Date('2026-01-01T13:30:00Z').getTime()

async function advance(ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 250) {
    jest.advanceTimersByTime(250)
    for (let i = 0; i < 30; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await Promise.resolve()
    }
  }
}

const createMachine = () =>
  createValidationMachine({
    epoch: 229,
    validationStart: START,
    shortSessionDuration: 120,
    longSessionDuration: 1800,
    locale: 'en',
  }).withConfig({
    actions: {onExceededReports: jest.fn(), onValidationSucceeded: jest.fn()},
  })

const start = (state) =>
  interpret(createMachine(), {logger: () => {}}).start(state)

/** Closes the app on this validation and opens it again, `closedFor` ms later. */
async function reopen(service, closedFor = 1000) {
  const saved = JSON.parse(
    JSON.stringify({
      ...service.state.toJSON(),
      context: {
        ...service.state.context,
        reports: [...service.state.context.reports],
      },
    })
  )
  service.stop()
  jest.setSystemTime(Date.now() + closedFor)
  const state = State.create(saved)
  const context = {...state.context, reports: new Set(state.context.reports)}
  return start(
    State.create(resumeValidation(createMachine(), {...state, context}))
  )
}

const {createObjectURL, revokeObjectURL} = URL

beforeEach(() => {
  jest.useFakeTimers('modern')
  jest.setSystemTime(START)
  jest.clearAllMocks()
  global.env = {}
  global.logger = {debug: jest.fn(), error: jest.fn()}
  URL.createObjectURL = () => 'blob:picture'
  URL.revokeObjectURL = () => {}
  const flip = encode([
    ['a', 'b', 'c', 'd'],
    [
      [0, 1, 2, 3],
      [3, 2, 1, 0],
    ],
  ])
  fetchFlipHashes.mockImplementation((session) =>
    Promise.resolve(
      [0, 1, 2, 3].map((i) => ({hash: `${session}${i}`, ready: true}))
    )
  )
  fetchFlip.mockImplementation(() =>
    Promise.resolve({result: {hex: `0x${flip.toString('hex')}`}})
  )
  apiClient.mockImplementation(() => ({
    post: () => Promise.resolve({data: {result: {words: [1, 2]}}}),
  }))
  submitShortAnswers.mockImplementation(() => Promise.resolve({txHash: '0x1'}))
  submitLongAnswers.mockImplementation(() => Promise.resolve({txHash: '0x2'}))
})

afterEach(() => {
  jest.useRealTimers()
  Object.assign(URL, {createObjectURL, revokeObjectURL})
})

const answer = (service, session, from = 0, to = 4) => {
  for (let i = from; i < to; i += 1)
    service.send({type: 'ANSWER', hash: `${session}${i}`, option: 1 + (i % 2)})
}

async function toLongSession() {
  const service = start()
  await advance(3000)
  answer(service, 'short')
  service.send('SUBMIT')
  await advance(250)
  service.send('START_LONG_SESSION')
  return service
}

describe('a validation opened again', () => {
  it('fetches the long flips that were still on their way', async () => {
    const service = await toLongSession()
    await advance(1000)
    const got = ({context}) => context.longFlips.filter((x) => x.decoded).length
    expect(got(service.state)).toBeLessThan(4)

    const reopened = await reopen(service)
    await advance(6000)
    expect(got(reopened.state)).toBe(4)
    reopened.stop()
  })

  it('fetches all of them again when their pictures are gone meanwhile', async () => {
    const service = await toLongSession()
    await advance(1000)
    answer(service, 'long', 0, 1)

    const reopened = await reopen(service)
    await advance(500)
    // Each lost picture asks for it (screen.js onImageFail).
    for (let i = 0; i < 4; i += 1) reopened.send('REFETCH_FLIPS')
    await advance(8000)
    const {longFlips} = reopened.state.context
    expect(longFlips.map((x) => x.decoded)).toEqual([true, true, true, true])
    expect(longFlips[0].option).toBe(1)
    reopened.stop()
  })

  it('still submits the short answers by itself, once, at the end of the short session', async () => {
    const service = start()
    await advance(3000)
    answer(service, 'short', 0, 3)

    const reopened = await reopen(service, 60 * 1000)
    await advance(45 * 1000)
    expect(submitShortAnswers).not.toHaveBeenCalled()
    await advance(5 * 1000)
    expect(submitShortAnswers).toHaveBeenCalledTimes(1)
    expect(submitShortAnswers.mock.calls[0][0].map((x) => x.answer)).toEqual([
      1, 2, 1, 0,
    ])
    expect(reopened.state.matches('longSession')).toBe(true)
    reopened.stop()
  })

  it('ends when the short session ended meanwhile with too few answers', async () => {
    const service = start()
    await advance(3000)
    answer(service, 'short', 0, 1)

    const reopened = await reopen(service, 5 * 60 * 1000)
    await advance(1000)
    expect(submitShortAnswers).not.toHaveBeenCalled()
    expect(reopened.state.matches('validationFailed')).toBe(true)
  })

  it('sends again the answers whose submit was running, after a later change too', async () => {
    submitShortAnswers.mockImplementation(() => new Promise(() => {}))
    const service = start()
    await advance(3000)
    answer(service, 'short')
    service.send('SUBMIT')
    // Another change is saved after the submit started.
    service.send({type: 'PICK', index: 1})
    expect(submitShortAnswers).toHaveBeenCalledTimes(1)

    submitShortAnswers.mockImplementation(() =>
      Promise.resolve({txHash: '0x1'})
    )
    const reopened = await reopen(service)
    await advance(500)
    expect(submitShortAnswers).toHaveBeenCalledTimes(2)
    expect(reopened.state.matches('longSession')).toBe(true)
    reopened.stop()
  })

  it('keeps the approvals, the reports and the best flip', async () => {
    const service = await toLongSession()
    await advance(8000)
    answer(service, 'long')
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    service.send({type: 'APPROVE_WORDS', hash: 'long0'})
    service.send({type: 'FAVORITE', hash: 'long0'})
    service.send({type: 'REPORT_WORDS', hash: 'long1'})
    service.send({type: 'APPROVE_WORDS', hash: 'long2'})

    const reopened = await reopen(service)
    reopened.send('REFETCH_FLIPS')
    await advance(8000)
    reopened.send('SUBMIT')
    reopened.send('SUBMIT')
    await advance(250)
    expect(submitLongAnswers).toHaveBeenCalledTimes(1)
    expect(submitLongAnswers.mock.calls[0][0]).toEqual([
      {hash: 'long0', answer: 1, grade: FlipGrade.GradeA},
      {hash: 'long1', answer: 2, grade: FlipGrade.Reported},
      {hash: 'long2', answer: 1, grade: FlipGrade.GradeD},
      {hash: 'long3', answer: 2, grade: FlipGrade.None},
    ])
  })

  it('leaves a new and an ended validation as they are', () => {
    expect(resumeValidation(createMachine(), undefined)).toBeUndefined()
    const ended = {done: true, value: 'validationSucceeded', actions: []}
    expect(resumeValidation(createMachine(), ended)).toBe(ended)
  })
})

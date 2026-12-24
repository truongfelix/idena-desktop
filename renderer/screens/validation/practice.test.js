import fs from 'fs'
import path from 'path'
import {interpret, State} from 'xstate'
import {
  fetchFlipHashes,
  submitShortAnswers,
  submitLongAnswers,
} from '../../shared/api/validation'
import {fetchFlip} from '../../shared/api/dna'
import apiClient from '../../shared/api/api-client'
import {AnswerType, FlipGrade, RelevanceType} from '../../shared/types'
import {createValidationMachine} from './machine'
import {
  PRACTICE_LONG_SESSION_DURATION_PER_FLIP,
  PRACTICE_SHORT_SESSION_DURATION,
  createPractice,
  practiceNodeCalls,
  practiceResults,
  practiceServices,
} from './practice'
import {fetchConfirmedKeywordTranslations} from '../flips/keyword-translations'

jest.mock('../../shared/api/validation', () => ({
  fetchFlipHashes: jest.fn(),
  submitShortAnswers: jest.fn(() => Promise.resolve()),
  submitLongAnswers: jest.fn(() => Promise.resolve('0x1')),
}))
jest.mock('../../shared/api/dna', () => ({fetchFlip: jest.fn()}))
jest.mock('../../shared/api/api-client', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('../flips/keyword-translations', () => ({
  fetchConfirmedKeywordTranslations: jest.fn(),
}))
jest.mock('../../shared/utils/utils', () => ({loadKeyword: jest.fn()}))

const sample = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', '..', 'public', 'static', 'practice-flips.json'),
    'utf8'
  )
)

// Lets the promises behind the machine's services settle between timer steps.
async function settle() {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve()
  }
}

async function advance(ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 1000) {
    jest.advanceTimersByTime(1000)

    await settle()
  }
}

function startPractice(practice, nodeCalls = practiceNodeCalls(practice)) {
  const machine = createValidationMachine({
    epoch: 0,
    validationStart: Date.now(),
    shortSessionDuration: PRACTICE_SHORT_SESSION_DURATION,
    longSessionDuration:
      practice.long.length * PRACTICE_LONG_SESSION_DURATION_PER_FLIP,
    locale: 'en',
    nodeCalls,
  }).withConfig({
    services: practiceServices(practice),
    actions: {onExceededReports: jest.fn(), onValidationSucceeded: jest.fn()},
  })
  return interpret(machine, {logger: () => {}}).start()
}

beforeEach(() => {
  jest.useFakeTimers()
  global.env = {}
  jest.clearAllMocks()
  submitShortAnswers.mockImplementation(() => Promise.resolve())
})

afterEach(() => {
  jest.useRealTimers()
})

describe('the sample flips', () => {
  it('hold 6 short and 9 long flips with their answers', () => {
    expect(sample.short).toHaveLength(6)
    expect(sample.long).toHaveLength(9)
    for (const flip of [...sample.short, ...sample.long]) {
      expect(flip.images).toHaveLength(4)
      expect(flip.orders).toHaveLength(2)
      for (const order of flip.orders)
        expect([...order].sort()).toEqual([0, 1, 2, 3])
      expect([AnswerType.Left, AnswerType.Right]).toContain(flip.answer)
      expect(flip.reportReason).toBeGreaterThanOrEqual(0)
      expect(flip.reportReason).toBeLessThanOrEqual(9)
      expect(flip.keywords).toHaveLength(2)
    }
    expect(sample.short.every(({reportReason}) => !reportReason)).toBe(true)
  })
})

describe('createPractice', () => {
  it('keeps the right story on the side its answer names', () => {
    for (const swap of [true, false]) {
      const practice = createPractice(sample, () => (swap ? 0.1 : 0.9))
      for (const flip of [...practice.short, ...practice.long]) {
        const original = [...sample.short, ...sample.long].find(
          (x) => x.hash === flip.hash
        )
        expect(flip.orders[flip.answer - 1]).toEqual(
          original.orders[original.answer - 1]
        )
        expect(flip.answer).toBe(
          swap
            ? AnswerType.Left + AnswerType.Right - original.answer
            : original.answer
        )
      }
    }
  })
})

describe('a practice through the validation machine', () => {
  it("the agent's best flip is set, never toggled, and only while none is marked (B-260)", async () => {
    const practice = createPractice(sample)
    const service = startPractice(practice)
    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    await advance(12000)
    service.send('START_LONG_SESSION')
    const [one, two] = practice.long.filter(({reportReason}) => !reportReason)
    const best = () => Object.keys(service.state.context.bestFlipHashes)
    service.send({type: 'MARK_BEST', hash: one.hash})
    expect(best()).toEqual([one.hash])
    // Sent again (a stale pass), or for another flip: nothing changes; the toggle is the person's only.
    service.send({type: 'MARK_BEST', hash: one.hash})
    service.send({type: 'MARK_BEST', hash: two.hash})
    expect(best()).toEqual([one.hash])
    service.send({type: 'FAVORITE', hash: one.hash})
    expect(best()).toEqual([])
  })

  it('ends with the results and sends nothing to the node', async () => {
    const practice = createPractice(sample)
    const service = startPractice(practice)

    await advance(3000)
    const {shortFlips} = service.state.context
    expect(shortFlips.filter(({decoded}) => decoded)).toHaveLength(6)
    expect(shortFlips[0].images[0]).toMatch(/^blob:/)

    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    expect(service.state.matches('longSession')).toBe(true)

    await advance(12000)
    const {longFlips} = service.state.context
    expect(longFlips.filter(({decoded}) => decoded)).toHaveLength(9)
    expect(longFlips.every(({words}) => words?.length === 2)).toBe(true)

    service.send('START_LONG_SESSION')
    for (const {hash, answer} of practice.long)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    // The sample holds 4 flips to report and allows 3 reports: the 4th stays unchecked.
    for (const {hash, reportReason} of practice.long)
      service.send({
        type: reportReason ? 'REPORT_WORDS' : 'APPROVE_WORDS',
        hash,
      })
    const best = practice.long.find(({reportReason}) => !reportReason)
    service.send({type: 'FAVORITE', hash: best.hash})
    service.send('SUBMIT')
    service.send('SUBMIT')
    await settle()

    expect(service.state.matches('validationSucceeded')).toBe(true)

    expect(fetchFlipHashes).not.toHaveBeenCalled()
    expect(fetchFlip).not.toHaveBeenCalled()
    expect(apiClient).not.toHaveBeenCalled()
    expect(fetchConfirmedKeywordTranslations).not.toHaveBeenCalled()
    expect(submitShortAnswers).not.toHaveBeenCalled()
    expect(submitLongAnswers).not.toHaveBeenCalled()

    const results = practiceResults(practice, service.state.context)
    expect(results.short).toEqual({right: 6, total: 6})
    expect(results.long).toEqual({right: 5, total: 5})
    expect(results.reports).toEqual({reported: 3, total: 4, allowed: 3})
    expect(results.longFlips.map(({check}) => check).sort()).toEqual(
      [
        ...Array(5).fill('approved'),
        ...Array(3).fill('reported'),
        'shouldReport',
      ].sort()
    )
    expect(results.longFlips.filter(({isBest}) => isBest)).toEqual([
      expect.objectContaining({hash: best.hash, story: 'right'}),
    ])
  })

  it('keeps both answers transactions and when they went to the node', async () => {
    const practice = createPractice(sample)
    const service = startPractice(practice, {
      ...practiceNodeCalls(practice),
      submitShortAnswers: () => Promise.resolve('0xshort'),
      submitLongAnswers: () => Promise.resolve('0xlong'),
    })

    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    const shortSentAt = Date.now()
    service.send('SUBMIT')
    await settle()
    expect(service.state.context.submitShortAnswersHash).toBe('0xshort')
    expect(service.state.context.submitShortAnswersAt).toBe(shortSentAt)

    await advance(12000)
    service.send('START_LONG_SESSION')
    for (const {hash, answer} of practice.long)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    for (const {hash} of practice.long)
      service.send({type: 'APPROVE_WORDS', hash})
    const longSentAt = Date.now()
    service.send('SUBMIT')
    service.send('SUBMIT')
    await settle()

    expect(service.state.matches('validationSucceeded')).toBe(true)
    expect(service.state.context.submitLongAnswersHash).toBe('0xlong')
    expect(service.state.context.submitLongAnswersAt).toBe(longSentAt)
    expect(service.state.context.submitShortAnswersHash).toBe('0xshort')
  })

  it('moves on when the node already holds the same answers', async () => {
    // A retried submit: the node calls throw an Error with the node's message (renderer/shared/api/validation.js).
    const duplicate = () =>
      Promise.reject(new Error('tx with same hash already exists'))
    const practice = createPractice(sample)
    const service = startPractice(practice, {
      ...practiceNodeCalls(practice),
      submitShortAnswers: duplicate,
      submitLongAnswers: duplicate,
    })

    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    expect(service.state.matches('longSession')).toBe(true)

    await advance(12000)
    service.send('START_LONG_SESSION')
    for (const {hash, answer} of practice.long)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    for (const {hash} of practice.long)
      service.send({type: 'APPROVE_WORDS', hash})
    service.send('SUBMIT')
    service.send('SUBMIT')
    await settle()
    expect(service.state.matches('validationSucceeded')).toBe(true)
  })

  it('moves on and says so when the node refuses the answers as already sent', async () => {
    // Answers of this identity sent first by another app: waiting for a block, then in one (idena-go's mempool
    // and validateCeremonyTx).
    const practice = createPractice(sample)
    const submitLong = jest.fn(() => Promise.reject(new Error('duplicated tx')))
    const service = startPractice(practice, {
      ...practiceNodeCalls(practice),
      submitShortAnswers: () =>
        Promise.reject(
          new Error('multiple ceremony transaction [type=5] in pending queue')
        ),
      submitLongAnswers: submitLong,
    })

    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    expect(service.state.matches('longSession')).toBe(true)
    expect(service.state.context.shortAnswersAlreadySent).toBe(true)
    expect(service.state.context.longAnswersAlreadySent).toBe(false)

    await advance(12000)
    service.send('START_LONG_SESSION')
    for (const {hash, answer} of practice.long)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    for (const {hash} of practice.long)
      service.send({type: 'APPROVE_WORDS', hash})
    service.send('SUBMIT')
    service.send('SUBMIT')
    await settle()
    expect(service.state.matches('validationSucceeded')).toBe(true)
    expect(service.state.context.longAnswersAlreadySent).toBe(true)
    expect(submitLong).toHaveBeenCalledTimes(1)
  })

  it('stops retrying a failed submit at the end of the validation, saying nothing of the answers', async () => {
    const practice = createPractice(sample)
    const submitLong = jest.fn(() =>
      Promise.reject(new Error('cannot reach the node'))
    )
    const service = startPractice(practice, {
      ...practiceNodeCalls(practice),
      submitLongAnswers: submitLong,
    })

    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    await advance(12000)
    service.send('START_LONG_SESSION')
    for (const {hash, answer} of practice.long)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    for (const {hash} of practice.long)
      service.send({type: 'APPROVE_WORDS', hash})
    service.send('SUBMIT')
    service.send('SUBMIT')
    await settle()
    expect(
      service.state.matches('longSession.solve.answer.submitLongSession.fail')
    ).toBe(true)

    // The screen's Retry, as its dialog presses it every 5 s, until the end of the validation.
    const longSessionDuration =
      practice.long.length * PRACTICE_LONG_SESSION_DURATION_PER_FLIP
    for (
      let elapsed = 0;
      elapsed < (PRACTICE_SHORT_SESSION_DURATION + longSessionDuration) * 1000;
      elapsed += 5000
    ) {
      service.send('RETRY_SUBMIT')

      await advance(5000)
    }

    // A final state: My Idena then shows the results (shouldExpectValidationResults reads `done`).
    expect(service.state.matches('submitStopped')).toBe(true)
    expect(service.state.done).toBe(true)
    const calls = submitLong.mock.calls.length
    service.send('RETRY_SUBMIT')
    await advance(10000)
    expect(submitLong).toHaveBeenCalledTimes(calls)
  })

  it('stops a submit whose node call never returns at the end of the validation', async () => {
    const practice = createPractice(sample)
    const service = startPractice(practice, {
      ...practiceNodeCalls(practice),
      submitShortAnswers: () => new Promise(() => {}),
    })

    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    expect(
      service.state.matches(
        'shortSession.solve.answer.submitShortSession.submitting'
      )
    ).toBe(true)

    await advance(
      (PRACTICE_SHORT_SESSION_DURATION +
        practice.long.length * PRACTICE_LONG_SESSION_DURATION_PER_FLIP) *
        1000
    )
    expect(service.state.matches('submitStopped')).toBe(true)
  })

  it('fails when the short session ends with too few answers', async () => {
    const practice = createPractice(sample)
    const service = startPractice(practice)

    await advance(3000)
    service.send({
      type: 'ANSWER',
      hash: practice.short[0].hash,
      option: practice.short[0].answer,
    })
    await advance(PRACTICE_SHORT_SESSION_DURATION * 1000)

    expect(service.state.matches('validationFailed')).toBe(true)
    expect(submitShortAnswers).not.toHaveBeenCalled()
  })
})

describe('practiceResults', () => {
  it('counts the stories and the checks', () => {
    const practice = createPractice(sample, () => 0.9)
    const [good, other] = practice.long.filter(
      ({reportReason}) => !reportReason
    )
    const [bad] = practice.long.filter(({reportReason}) => reportReason)
    const wrong = (answer) =>
      answer === AnswerType.Left ? AnswerType.Right : AnswerType.Left

    const results = practiceResults(practice, {
      shortFlips: [
        {hash: practice.short[0].hash, option: practice.short[0].answer},
        {hash: practice.short[1].hash, option: wrong(practice.short[1].answer)},
      ],
      longFlips: [
        {
          hash: good.hash,
          option: good.answer,
          relevance: RelevanceType.Relevant,
        },
        {
          hash: other.hash,
          option: wrong(other.answer),
          relevance: RelevanceType.Irrelevant,
        },
        {hash: bad.hash, option: bad.answer, relevance: RelevanceType.Relevant},
      ],
      bestFlipHashes: {[good.hash]: true},
    })

    expect(results.short).toEqual({right: 1, total: 6})
    expect(results.long).toEqual({right: 1, total: 5})
    expect(results.reports).toEqual({reported: 0, total: 4, allowed: 3})
    const byHash = (hash) => results.longFlips.find((x) => x.hash === hash)
    expect(byHash(good.hash)).toMatchObject({
      story: 'right',
      check: 'approved',
      isBest: true,
    })
    expect(byHash(other.hash)).toMatchObject({
      story: 'wrong',
      check: 'shouldApprove',
    })
    expect(byHash(bad.hash)).toMatchObject({
      story: null,
      check: 'shouldReport',
      reportReason: bad.reportReason,
    })
    const unanswered = practice.long.find(
      ({hash, reportReason}) =>
        !reportReason && ![good.hash, other.hash].includes(hash)
    )
    expect(byHash(unanswered.hash)).toMatchObject({
      story: 'none',
      check: 'notChecked',
    })
  })
})

describe('the validation machine with its own node calls', () => {
  function startValidation(practice) {
    const machine = createValidationMachine({
      epoch: 229,
      validationStart: Date.now(),
      shortSessionDuration: PRACTICE_SHORT_SESSION_DURATION,
      longSessionDuration: 1800,
      locale: 'en',
    }).withConfig({
      services: practiceServices(practice),
      actions: {onExceededReports: jest.fn(), onValidationSucceeded: jest.fn()},
    })
    return interpret(machine, {logger: () => {}})
  }

  async function submitShortSession(service, practice) {
    await advance(3000)
    for (const {hash, answer} of practice.short)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
  }

  it('submits the answers and grades to the node', async () => {
    const practice = createPractice(sample)
    const service = startValidation(practice).start()

    await submitShortSession(service, practice)
    expect(submitShortAnswers).toHaveBeenCalledWith(
      practice.short.map(({hash, answer}) => ({answer, hash})),
      0,
      229
    )

    await advance(12000)
    service.send('START_LONG_SESSION')
    for (const {hash, answer} of practice.long)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('FINISH_FLIPS')
    service.send('START_KEYWORDS_QUALIFICATION')
    for (const {hash, reportReason} of practice.long)
      service.send({
        type: reportReason ? 'REPORT_WORDS' : 'APPROVE_WORDS',
        hash,
      })
    const best = practice.long.find(({reportReason}) => !reportReason)
    service.send({type: 'FAVORITE', hash: best.hash})
    service.send('SUBMIT')
    service.send('SUBMIT')
    await settle()

    expect(service.state.matches('validationSucceeded')).toBe(true)
    // The 4th flip to report finds no report left: it goes without a grade.
    const reported = practice.long
      .filter(({reportReason}) => reportReason)
      .slice(0, 3)
      .map(({hash}) => hash)
    expect(submitLongAnswers).toHaveBeenCalledWith(
      practice.long.map(({hash, answer, reportReason}) => {
        let grade = FlipGrade.GradeD
        if (hash === best.hash) grade = FlipGrade.GradeA
        else if (reported.includes(hash)) grade = FlipGrade.Reported
        else if (reportReason) grade = FlipGrade.None
        return {answer, grade, hash}
      }),
      0,
      229
    )
    service.stop()
  })

  // The "Submit the answers" question, open because a flip has no answer.
  const CONFIRM = 'shortSession.solve.answer.submitShortSession.confirm'

  async function askToSubmit(service, flips) {
    await advance(3000)
    for (const {hash, answer} of flips)
      service.send({type: 'ANSWER', hash, option: answer})
    service.send('SUBMIT')
    await settle()
    expect(service.state.matches(CONFIRM)).toBe(true)
  }

  it('submits at the end of the short session with the question open', async () => {
    const practice = createPractice(sample)
    const service = startValidation(practice).start()
    await askToSubmit(service, practice.short.slice(1))

    // Not before its time: 10 s before the end.
    await advance((PRACTICE_SHORT_SESSION_DURATION - 15) * 1000)
    expect(service.state.matches(CONFIRM)).toBe(true)
    expect(submitShortAnswers).not.toHaveBeenCalled()

    await advance(5000)
    expect(submitShortAnswers).toHaveBeenCalledTimes(1)
    const [answers] = submitShortAnswers.mock.calls[0]
    expect(answers.filter(({answer}) => answer > 0)).toHaveLength(
      practice.short.length - 1
    )
    expect(service.state.matches('longSession')).toBe(true)
    service.stop()
  })

  it('fails at the end of the short session with the question open and too few answers', async () => {
    const practice = createPractice(sample)
    const service = startValidation(practice).start()
    await askToSubmit(service, practice.short.slice(0, 1))
    await advance(PRACTICE_SHORT_SESSION_DURATION * 1000)
    expect(service.state.matches('validationFailed')).toBe(true)
    expect(submitShortAnswers).not.toHaveBeenCalled()
  })

  it('resumes a submit from the saved validation', async () => {
    submitShortAnswers.mockImplementation(() => new Promise(() => {}))
    const practice = createPractice(sample)
    const service = startValidation(practice).start()
    await submitShortSession(service, practice)
    expect(submitShortAnswers).toHaveBeenCalledTimes(1)

    // As persistValidationState saves it: the submit is named by its place in the machine, as before the
    // practice, so another version of the app resumes it too.
    const saved = JSON.parse(JSON.stringify(service.state))
    service.stop()
    expect(
      saved.actions
        .filter(({type}) => type === 'xstate.start')
        .map(({activity}) => activity.src.type)
    ).toEqual([
      'validation.shortSession.solve.answer.submitShortSession.submitting:invocation[0]',
    ])

    const restored = startValidation(practice).start(State.create(saved))
    expect(
      restored.state.matches(
        'shortSession.solve.answer.submitShortSession.submitting'
      )
    ).toBe(true)
    expect(submitShortAnswers).toHaveBeenCalledTimes(2)
    restored.stop()
  })
})

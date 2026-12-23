import {keyAction} from './screen'
import {showsSubmitFailed} from './session-state'

const stateIn = (value) => ({matches: (path) => path === value})

describe('showsSubmitFailed', () => {
  it('shows a failed submit of either session', () => {
    for (const value of [
      'shortSession.solve.answer.submitShortSession.fail',
      'longSession.solve.answer.submitLongSession.fail',
    ])
      expect(showsSubmitFailed(stateIn(value), false)).toBe(true)
    expect(
      showsSubmitFailed(
        stateIn('longSession.solve.answer.submitLongSession.submitting'),
        false
      )
    ).toBe(false)
  })

  it('hides it while the quit question shows, so it neither retries over it nor takes its focus', () => {
    expect(
      showsSubmitFailed(
        stateIn('longSession.solve.answer.submitLongSession.fail'),
        true
      )
    ).toBe(false)
  })
})

describe('keyAction', () => {
  const press = (key, more) => keyAction({key, ...more})
  const inField = {closest: (selector) => /input/.test(selector)}

  beforeEach(() => {
    global.document = {querySelector: jest.fn(() => null)}
  })
  afterEach(() => {
    delete global.document
  })

  it('goes to a story with the arrows and to a flip with the page keys', () => {
    expect(press('ArrowLeft')).toEqual({story: 1})
    expect(press('ArrowRight')).toEqual({story: 2})
    expect(press('PageUp')).toEqual({move: 'PREV'})
    expect(press('PageDown')).toEqual({move: 'NEXT'})
    expect(press('Tab')).toBe('tab')
    expect(press('a')).toBeNull()
  })

  it('leaves the keys to a dialog, a text field and the shortcuts', () => {
    expect(press('ArrowLeft', {altKey: true})).toBeNull()
    expect(press('PageDown', {ctrlKey: true})).toBeNull()
    expect(press('ArrowLeft', {target: inField})).toBeNull()
    document.querySelector.mockReturnValue({})
    expect(press('PageDown')).toBeNull()
  })
})

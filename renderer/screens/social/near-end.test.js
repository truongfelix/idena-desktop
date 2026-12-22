import {NEAR_END, watchNearEnd} from './near-end'

describe('the end of a list', () => {
  const observers = []
  class Observer {
    constructor(callback, options) {
      Object.assign(this, {callback, options, watched: [], isOn: true})
      observers.push(this)
    }

    observe(element) {
      this.watched.push(element)
    }

    disconnect() {
      this.isOn = false
    }
  }
  const area = {}
  const end = {}
  const watch = (onNear, options) =>
    watchNearEnd(end, onNear, {Observer, areaOf: () => area, ...options})

  beforeEach(() => {
    observers.length = 0
  })

  it('is watched in what scrolls it, well before it shows', () => {
    watch(() => {})
    expect(observers[0].watched).toEqual([end])
    expect(observers[0].options.root).toBe(area)
    expect(observers[0].options.rootMargin).toBe(`0px 0px ${NEAR_END}px 0px`)
  })

  it('asks for the next posts once', () => {
    const onNear = jest.fn()
    watch(onNear)
    observers[0].callback([{isIntersecting: false}])
    expect(onNear).not.toHaveBeenCalled()
    observers[0].callback([{isIntersecting: true}])
    observers[0].callback([{isIntersecting: true}])
    expect(onNear).toHaveBeenCalledTimes(1)
    expect(observers[0].isOn).toBe(false)
  })

  it('asks for nothing once stopped', () => {
    const onNear = jest.fn()
    watch(onNear)()
    observers[0].callback([{isIntersecting: true}])
    expect(onNear).not.toHaveBeenCalled()
    expect(observers[0].isOn).toBe(false)
  })

  it('leaves the button alone without an observer or a scrolling page', () => {
    const onNear = jest.fn()
    watch(onNear, {Observer: undefined})()
    watch(onNear, {areaOf: () => null})()
    expect(observers).toEqual([])
    expect(onNear).not.toHaveBeenCalled()
  })
})

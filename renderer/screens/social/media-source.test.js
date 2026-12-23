import {fittedWidth, openedFile, savedName, shownKind} from './media-source'

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
const encoded = (text) => new TextEncoder().encode(text)

describe('the file of a private message', () => {
  it('is its bytes, or those it writes as base64', () => {
    const base64 = btoa(String.fromCharCode(...png))
    expect(openedFile(png)).toEqual(png)
    expect(openedFile(encoded(base64))).toEqual(png)
    expect(openedFile(encoded(`data:image/png;base64,${base64}`))).toEqual(png)
  })
  it('is left as it is when it is neither, and null when it did not open', () => {
    expect(openedFile(encoded('hello'))).toEqual(encoded('hello'))
    expect(openedFile(null)).toBeNull()
  })
})

describe('what is shown of a media', () => {
  const kind = (mediaType, media = 'x') => shownKind({media, mediaType})
  it('is a picture, a video or a sound, never an SVG or another file', () => {
    expect(kind('IMAGE/PNG')).toBe('picture')
    expect(kind('image/gif')).toBe('animation')
    expect(kind('video/mp4')).toBe('video')
    expect(kind('image/svg+xml')).toBe('svg')
    expect(kind('text/html')).toBeNull()
    expect(kind('image/png', '')).toBeNull()
  })
})

describe("a picture's place", () => {
  it('fits the height, a small one at most twice its size', () => {
    expect(fittedWidth({width: 1000, height: 2000}, 400)).toBe(200)
    expect(fittedWidth({width: 100, height: 50}, 400)).toBe(200)
    expect(fittedWidth({width: 300, height: 300}, 400)).toBe(400)
  })
})

it('names a saved file from its content', () => {
  expect(savedName(png)).toBe('idena-social.png')
  expect(savedName(Uint8Array.from([0xff, 0xd8, 0xff]))).toBe(
    'idena-social.jpg'
  )
})

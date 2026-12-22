import {textParts} from './links'

const urls = (text) =>
  textParts(text)
    .filter(({url}) => url)
    .map(({url}) => url)

describe('textParts', () => {
  it('keeps the whole text, the links apart', () => {
    const text = 'See https://idena.io/a and http://b.org.\nBye'
    expect(textParts(text)).toEqual([
      {text: 'See '},
      {text: 'https://idena.io/a', url: 'https://idena.io/a'},
      {text: ' and '},
      {text: 'http://b.org', url: 'http://b.org'},
      {text: '.\nBye'},
    ])
  })

  it('leaves a text without a link in one part, and nothing for none', () => {
    expect(textParts('gm')).toEqual([{text: 'gm'}])
    expect(textParts('')).toEqual([])
    expect(textParts(undefined)).toEqual([])
  })

  it('leaves out the punctuation around a link, not its own brackets', () => {
    expect(urls('(see https://a.io/x).')).toEqual(['https://a.io/x'])
    expect(urls('https://en.wikipedia.org/wiki/Flip_(form)!')).toEqual([
      'https://en.wikipedia.org/wiki/Flip_(form)',
    ])
    expect(urls('"https://a.io/x?y=1&z=2#t"')).toEqual([
      'https://a.io/x?y=1&z=2#t',
    ])
  })

  it('links only plain web addresses', () => {
    expect(
      urls(
        // eslint-disable-next-line no-script-url
        'javascript:alert(1) file:///etc/passwd dna://send/v1 ftp://a.io https:// '
      )
    ).toEqual([])
    expect(urls('https://bank.com@evil.site/login')).toEqual([])
  })

  it('ends a link before a mark that would reorder it', () => {
    expect(urls('https://a.io/\u202Egnp.exe')).toEqual(['https://a.io/'])
  })
})

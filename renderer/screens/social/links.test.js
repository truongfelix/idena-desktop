import {linkLabel, textParts} from './links'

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

  it('links a site written without https://', () => {
    expect(textParts('On www.idena.io, or idena.io/guide.')).toEqual([
      {text: 'On '},
      {text: 'www.idena.io', url: 'https://www.idena.io'},
      {text: ', or '},
      {text: 'idena.io/guide', url: 'https://idena.io/guide'},
      {text: '.'},
    ])
    expect(
      urls('(github.com/idena-network) Idena.Social a.co.uk:8080/x')
    ).toEqual([
      'https://github.com/idena-network',
      'https://Idena.Social',
      'https://a.co.uk:8080/x',
    ])
    expect(urls('t.me/idena youtu.be/abc?t=1')).toEqual([
      'https://t.me/idena',
      'https://youtu.be/abc?t=1',
    ])
  })

  it('leaves alone what only looks like a site', () => {
    expect(
      urls(
        'thanks.it works, casa.es grande, fin.de l, node.js, README.md, v1.1.2, e.g. 3.5, bob@idena.io, bank.com@evil.site a.common ../x.com/y idena.io.exe @idena.io'
      )
    ).toEqual([])
    // Cyrillic letters before Latin ones: not the site of its end.
    expect(urls('\u0440\u0430ypal.com')).toEqual([])
  })

  it('reads a long text without a link at once', () => {
    const started = Date.now()
    expect(urls('a-'.repeat(20000))).toEqual([])
    expect(urls('a.'.repeat(20000))).toEqual([])
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('reads a link with an endless end at once', () => {
    const started = Date.now()
    expect(urls(`https://a.b/${')'.repeat(300000)}`)).toEqual(['https://a.b/'])
    expect(urls(`https://a.b/${'('.repeat(9)}${')'.repeat(10)}`)).toEqual([
      `https://a.b/${'('.repeat(9)}${')'.repeat(9)}`,
    ])
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('ends a link before a mark that would reorder it', () => {
    expect(urls('https://a.io/\u202Egnp.exe')).toEqual(['https://a.io/'])
  })
})

describe('linkLabel', () => {
  const label = (text) => linkLabel(...Object.values(textParts(text)[0]))
  it('leaves out https:// and a lone /, not http://', () => {
    expect(label('https://idena.io/').label).toBe('idena.io')
    expect(label('www.idena.io/a?b=1').label).toBe('www.idena.io/a?b=1')
    expect(label('http://idena.io/a').label).toBe('http://idena.io/a')
  })

  it('shows the site that opens, and never cuts a long one', () => {
    expect(label('https://p\u0430ypal.com/x').label).toMatch(/^xn--.*\/x$/)
    expect(label('https://idena.io/a').canCut).toBe(true)
    expect(
      label('https://idena.io.a-very-long-name.of-another.site/a').canCut
    ).toBe(false)
  })
})

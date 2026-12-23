import i18n, {AVAILABLE_LANGS, languageFiles} from './i18n'

jest.mock('../locales/de/translation.json', () => {
  throw new Error('the file is damaged')
})
jest.mock('../locales/de/error.json', () => {
  throw new Error('the file is damaged')
})

const read = languageFiles.read.bind(languageFiles)

/** Holds the files of a language back until the function it returns is called. */
function holdBack(slow) {
  let release
  const released = new Promise((resolve) => {
    release = resolve
  })
  jest
    .spyOn(languageFiles, 'read')
    .mockImplementation((lng, ns) =>
      lng === slow ? released.then(() => read(lng, ns)) : read(lng, ns)
    )
  return release
}

describe('the languages', () => {
  afterEach(async () => {
    jest.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('start in English at once, without the others', () => {
    expect(i18n.isInitialized).toBe(true)
    expect(i18n.t('Settings')).toBe('Settings')
    expect(Object.keys(i18n.store.data)).toEqual(['en'])
  })

  it('are loaded when chosen, with the texts of errors', async () => {
    await i18n.changeLanguage('fr')
    expect(i18n.t('Settings')).toBe('Paramètres')
    expect(i18n.t('Can not submit flip', {ns: 'error'})).toBe(
      'Impossible de soumettre le flip'
    )
    expect(i18n.resolvedLanguage).toBe('fr')
  })

  it('all have their two files', async () => {
    const others = AVAILABLE_LANGS.filter((lng) => !['en', 'de'].includes(lng))
    for (const lng of others) {
      const files = await Promise.all([
        read(lng, 'translation'),
        read(lng, 'error'),
      ])
      files.forEach((file) =>
        expect(Object.keys(file).length).toBeGreaterThan(0)
      )
    }
  })

  it('show English when the files of one cannot be read', async () => {
    await i18n.changeLanguage('de')
    // A key that is not its own English text.
    expect(i18n.t('View_menu')).toBe('View')
    expect(i18n.resolvedLanguage).toBe('en')
  })

  it('keep the last choice, even when an earlier one loads after it', async () => {
    const release = holdBack('es')
    const first = i18n.changeLanguage('es')
    await i18n.changeLanguage('it')
    release()
    await first
    await new Promise((resolve) => {
      setTimeout(resolve, 20)
    })
    expect(i18n.hasResourceBundle('es', 'translation')).toBe(true)
    expect(i18n.language).toBe('it')
    expect(i18n.t('Settings')).toBe('Impostazioni')
  })
})

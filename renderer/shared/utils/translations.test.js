import fs from 'fs'
import path from 'path'

// Every language keeps the placeholders and tags of the English text: a lost {{amount}} hides the amount, a lost tag
// breaks the link inside the text. A text a language lacks is shown in English, so a new one may be translated later.

const locales = path.join(__dirname, '..', '..', '..', 'locales')
const read = (lang) =>
  JSON.parse(fs.readFileSync(path.join(locales, lang, 'translation.json')))
const en = read('en')

const marks = (text) =>
  [...text.matchAll(/\{\{[^}]+\}\}|<\/?\d+>|<\/?[a-z]+>/g)]
    .map((m) => m[0].replace(/\s/g, ''))
    .sort()

/** The English text of a key; a plural form English lacks (few, many) goes by the one for "other". */
const english = (key) =>
  en[key] ?? en[key.replace(/_(zero|one|two|few|many)$/, '_other')]

// The forms for one or two may say the number in words ("un voto").
const saysNumber = (key) => /\{\{count\}\}.*_(zero|one|two)$/.test(key)

describe.each(fs.readdirSync(locales).filter((lang) => lang !== 'en'))(
  'the texts in %s',
  (lang) => {
    it('keep the placeholders and tags of the English ones', () => {
      const wrong = []
      for (const [key, text] of Object.entries(read(lang))) {
        const source = english(key)
        if (source !== undefined) {
          const counted = (mark) => !(saysNumber(key) && mark === '{{count}}')
          const now = marks(text).filter(counted).join()
          if (now !== marks(source).filter(counted).join())
            wrong.push(`${key}: ${text}`)
        }
      }
      expect(wrong).toEqual([])
    })
  }
)

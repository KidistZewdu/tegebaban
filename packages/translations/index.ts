import type { Lang } from '../simulation-engine'
import { extra } from './extra'
import { builder } from './builder'
import { strings } from './strings'
export const names = { en: 'English', am: 'አማርኛ', om: 'Afaan Oromoo', ti: 'ትግርኛ' }
export const langs = Object.keys(names) as Lang[]
const catalogue = new Map(
  [strings, extra, builder]
    .map((s) => s.trim())
    .join('\n')
    .split('\n')
    .map((line) => {
      const [key, ...values] = line.trim().split('|')
      return [key, values]
    }),
)
export const dictionary = (lang: Lang) => (key: string) =>
  catalogue.get(key)?.[langs.indexOf(lang)] || catalogue.get(key)?.[0] || key

import { ko, type Strings } from './ko'

// Only Korean for now. Add more languages here with the same shape as `ko`.
const languages: Record<string, Strings> = { ko }

export const s: Strings = languages.ko

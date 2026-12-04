import type { Condition, Row } from '../model/types'

const TOKEN = /\{([^{}]+)\}/g

/** "{소속} {직함}" + row -> "기획팀 팀장" */
export function fillTemplate(text: string, row: Row | null): string {
  return text.replace(TOKEN, (_, key: string) => (row ? (row[key.trim()] ?? '') : `{${key}}`))
}

export function usedColumns(text: string): string[] {
  return [...text.matchAll(TOKEN)].map((m) => m[1].trim())
}

export const hasTokens = (text: string) => /\{[^{}]+\}/.test(text)

export function renameColumn(text: string, from: string, to: string): string {
  return text.replace(TOKEN, (all, key: string) => (key.trim() === from ? `{${to}}` : all))
}

export function evalCondition(c: Condition | null, row: Row | null): boolean {
  if (!c || !c.column) return true
  if (!row) return true
  const v = (row[c.column] ?? '').trim()
  const target = c.value.trim()
  switch (c.op) {
    case 'eq':
      return v === target
    case 'neq':
      return v !== target
    case 'contains':
      return target !== '' && v.includes(target)
    case 'empty':
      return v === ''
    case 'notEmpty':
      return v !== ''
  }
}

/** photo file names are matched without extension, case and Unicode form (macOS uses NFD) */
export function normalizeFileKey(name: string): string {
  return name
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/^.*[\/]/, '')
    .replace(/\.(jpe?g|png|webp|gif|bmp|heic)$/i, '')
}

import { describe, expect, it } from 'vitest'
import { guessFields } from './fieldMatch'

const rows = (cols: string[], data: string[][]) => data.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i] ?? ''])))

describe('guessFields', () => {
  it('reads common Korean headers', () => {
    const cols = ['소속', '이름', '직함']
    expect(guessFields(cols, rows(cols, [['기획팀', '홍길동', '팀장']]), null)).toEqual({ name: '이름', org: '소속', title: '직함', email: null })
  })

  it('reads other wordings: 성명 / 부서명 / 직위', () => {
    const cols = ['번호', '부서명', '성명', '직위', '연락처']
    const r = rows(cols, [
      ['1', '인사팀', '홍길동', '과장', '010-1234-5678'],
      ['2', '인사팀', '김철수', '대리', '010-2222-3333'],
    ])
    expect(guessFields(cols, r, null)).toEqual({ name: '성명', org: '부서명', title: '직위', email: null })
  })

  it('works out columns from the cells when the headers say nothing', () => {
    const cols = ['A', 'B', 'C', 'D']
    const r = rows(cols, [
      ['hong@example.com', '대리', '홍길동', '마케팅팀'],
      ['kim@example.com', '과장', '김철수', '마케팅팀'],
      ['lee@example.com', '대리', '이영희', '영업본부'],
      ['park@example.com', '팀장', '박민수', '영업본부'],
    ])
    expect(guessFields(cols, r, null)).toEqual({ name: 'C', org: 'D', title: 'B', email: 'A' })
  })

  it('handles English lists', () => {
    const cols = ['Full name', 'Company', 'Job title', 'Email']
    const r = rows(cols, [
      ['Jane Doe', 'Acme Inc.', 'Product Manager', 'jane@example.com'],
      ['John Roe', 'Globex Corp', 'Engineer', 'john@example.com'],
    ])
    expect(guessFields(cols, r, null)).toEqual({ name: 'Full name', org: 'Company', title: 'Job title', email: 'Email' })
  })

  it('leaves a line out rather than guessing a wrong column', () => {
    const cols = ['참가자', '메모']
    const r = rows(cols, [
      ['홍길동', '채식'],
      ['김철수', ''],
    ])
    expect(guessFields(cols, r, null)).toEqual({ name: '참가자', org: null, title: null, email: null })
  })
})

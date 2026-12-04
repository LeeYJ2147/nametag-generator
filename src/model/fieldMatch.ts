// Works out which list column holds the name, the organisation, the job title and the email.
// Lists come with all kinds of headers ("성명", "참가자", "부서명", "Company", "직위" …)
// or none that help, so both the header and the cells are looked at.
import { s } from '../i18n'
import type { Row } from './types'

export type Role = 'name' | 'org' | 'title' | 'email'
export const ROLES: Role[] = ['name', 'org', 'title', 'email']

/** list columns for each line of a template; null = that line is left out */
export type Fields = Record<Role, string | null>

const HEAD: Record<Role, RegExp> = {
  name: /이름|성명|성함|참가자|참석자|수강생|name|attendee|participant|guest|氏名|名前|姓名|nombre|nome|\bnom\b|имя|фио|الاسم|ad soyad|isim/i,
  org: /^팀$|소속|부서|기관|회사|학교|학과|단체|기업|직장|조직|그룹|센터|팀명|org|company|department|dept|affiliation|institution|employer|school|division|team|所属|部署|会社|单位|單位|部门|部門|公司|área|setor|empresa|abteilung|firma|unternehmen|service|société|reparto|azienda|отдел|организац|компани|القسم|الجهة|departman|kurum|şirket/i,
  title: /직함|직위|직급|직책|역할|담당|직무|호칭|title|position|role|job|rank|designation|役職|肩書|职务|職稱|职位|職位|cargo|puesto|titel|funktion|fonction|poste|ruolo|должност|المسمى|unvan|görev/i,
  email: /메일|이메일|e-?mail|mail|メール|邮箱|郵箱|電子郵件|correo|courriel|почта|البريد|e-?posta/i,
}

/** columns that are never a name tag line */
const SKIP_HEAD = /mail|메일|전화|휴대|핸드폰|phone|mobile|\btel\b|연락처|번호|^no\.?$|^#$|\bid\b|사진|photo|image|비고|메모|note|날짜|일자|date|주소|address|url|link|qr|생년|birth/i

const PERSON = [
  /^[가-힣]{2,4}$/, // 홍길동
  /^[A-ZÀ-Þ][a-zà-ÿ'’.-]+(?: [A-ZÀ-Þ][a-zà-ÿ'’.-]+){1,3}$/, // Jane Doe
  /^[一-鿿぀-ヿ]{2,5}$/, // 山田花子, 张三
  /^[А-ЯЁ][а-яё-]+(?: [А-ЯЁ][а-яё.-]+){1,2}$/, // Иван Иванов
  /^[؀-ۿ]+(?: [؀-ۿ]+){1,3}$/, // فلان الفلاني
]
const ORG_LIKE =
  /(팀|부|과|실|국|처|센터|본부|연구소|연구원|대학교|대학|학교|학과|회사|재단|협회|위원회|사업단|그룹|공사|공단|청|병원|㈜|\(주\)|주식회사|inc\.?|ltd\.?|corp\.?|co\.|llc|gmbh|s\.a\.|university|college|school|institute|department|dept\.?|team|division|center|centre|group|部|課|室|会社|公司|大学|中心|局)$|^(㈜|\(주\)|주식회사)/i
const TITLE_WORD =
  /^(팀장|과장|부장|차장|대리|사원|주임|선임|책임|수석|이사|상무|전무|부사장|사장|대표|대표이사|회장|부회장|원장|소장|센터장|본부장|실장|국장|처장|단장|위원|위원장|교수|부교수|조교수|강사|연구원|선임연구원|책임연구원|수석연구원|연구위원|선임연구위원|주무관|사무관|서기관|담당|매니저|인턴|학생|교사|선생님|간사|총무|회원|참가자|스태프|발표자|연사|사회자|게스트|팀원|파트장|그룹장|리더|PM|PD|CEO|CTO|CFO|COO|VP|Staff|Intern|Student|Speaker|Guest|Member|Volunteer)$/i
const TITLE_EN = /\b(manager|director|engineer|lead|leader|officer|president|head|chief|analyst|designer|developer|professor|lecturer|teacher|specialist|coordinator|consultant|associate|assistant|researcher|scientist|executive|partner|founder|secretary|chair|editor|accountant)\b/i
const TITLE_CJK = /^(组长|組長|经理|經理|主任|部长|部長|課長|係長|社長|取締役|教授|研究员|研究員|チームリーダー|マネージャー)$/
const NOT_TEXT = /@|^https?:|^[\d\s()+\-./:]+$|\.(jpe?g|png|webp|gif|heic)$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function features(values: string[]) {
  const v = values.map((x) => x.trim()).filter(Boolean).slice(0, 60)
  if (!v.length) return null
  const frac = (fn: (x: string) => boolean) => v.filter(fn).length / v.length
  const titleWord = (x: string) => TITLE_WORD.test(x) || TITLE_CJK.test(x)
  const titleLike = (x: string) => titleWord(x) || TITLE_EN.test(x) || (/^[가-힣]{2,6}$/.test(x) && /(장|관|원|위원|매니저)$/.test(x) && !ORG_LIKE.test(x))
  const orgLike = (x: string) => ORG_LIKE.test(x) && !titleWord(x)
  return {
    uniq: new Set(v).size / v.length,
    notText: frac((x) => NOT_TEXT.test(x)),
    person: frac((x) => PERSON.some((re) => re.test(x)) && !titleLike(x) && !orgLike(x)),
    org: frac(orgLike),
    title: frac(titleLike),
    email: frac((x) => EMAIL.test(x)),
  }
}

/** how much each column looks like each role; higher is more likely */
export function scoreColumns(columns: string[], rows: Row[], photoColumn: string | null) {
  const [hOrg, hName, hTitle, , hEmail] = s.data.sampleRows[0]
  const own: Record<Role, string> = { name: hName, org: hOrg, title: hTitle, email: hEmail ?? '' }
  return columns.map((col) => {
    const head = col.trim()
    const f = features(rows.map((r) => r[col] ?? ''))
    const skip = col === photoColumn || SKIP_HEAD.test(head) || (!!f && f.notText > 0.5)
    // an email column is skipped as a text line but is exactly what the email role wants
    const emailOk = col !== photoColumn && (HEAD.email.test(head) || (!!f && f.email > 0.5))
    const score = {} as Record<Role, number>
    for (const role of ROLES) {
      let sc = head === own[role] ? 4 : HEAD[role].test(head) ? 3 : 0
      if (f) {
        if (role === 'name') sc += 2.5 * f.person * (0.4 + 0.6 * f.uniq)
        if (role === 'org') sc += 2.5 * f.org + (f.uniq < 0.8 ? 0.2 : 0)
        if (role === 'title') sc += 2.5 * f.title + (f.uniq < 0.8 ? 0.2 : 0)
        if (role === 'email') sc += 3 * f.email
      }
      score[role] = role === 'email' ? (emailOk ? sc : -1) : skip ? -1 : sc
    }
    return { col, skip, score }
  })
}

/**
 * Best guess for each role, each column used once. A role with no sign in the
 * header or the cells is left out rather than filled with a wrong column,
 * except the name, which falls back to the most name-like text column.
 */
export function guessFields(columns: string[], rows: Row[], photoColumn: string | null): Fields {
  const [hOrg, hName, hTitle, , hEmail] = s.data.sampleRows[0]
  if (!columns.length) return { name: hName, org: hOrg, title: hTitle, email: hEmail ?? null }
  const scored = scoreColumns(columns, rows, photoColumn)
  const pairs = scored.flatMap((c) => ROLES.map((role) => ({ role, col: c.col, sc: c.score[role] }))).filter((p) => p.sc >= 0.8)
  // stronger matches first; on a tie the column further left wins
  pairs.sort((a, b) => b.sc - a.sc || columns.indexOf(a.col) - columns.indexOf(b.col))
  const out: Fields = { name: null, org: null, title: null, email: null }
  const used = new Set<string>()
  for (const p of pairs) {
    if (out[p.role] || used.has(p.col)) continue
    out[p.role] = p.col
    used.add(p.col)
  }
  if (!out.name) {
    const rest = scored.filter((c) => !c.skip && !used.has(c.col)).sort((a, b) => b.score.name - a.score.name)
    out.name = rest[0]?.col ?? null
  }
  return out
}

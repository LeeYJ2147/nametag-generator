// Redraws public/og.png, the 1200×630 picture shown when the site's link is shared (KakaoTalk, Slack …).
// Only needed when the picture should change; the site uses the saved og.png. To run it:
//   npm install --no-save @resvg/resvg-js@2
//   node scripts/make-og.mjs .        (Korean: public/og.png)
//   node scripts/make-og.mjs . en     (English, used by every other language page: public/og-en.png)
import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'

const root = process.argv[2]
const en = process.argv[3] === 'en'
const T = en
  ? {
      brand: ['Name', 'Fill'],
      lines: ['One spreadsheet.', 'A hundred name tags.'],
      size: 58,
      sub: 'Upload your list and print your name tags.',
      pills: ['Free', 'No sign-up', 'Print-ready PDF'],
      people: [
        ['Planning', 'Jane Doe', 'Team Lead'],
        ['Planning', 'John Doe', 'Officer'],
        ['Communications', 'Alex Sample', 'Manager'],
        ['Communications', 'Sam Example', 'Coordinator'],
      ],
      file: 'og-en.png',
    }
  : {
      brand: ['네임', '필'],
      lines: ['엑셀 한 장이면,', '명찰 백 장.'],
      size: 64,
      sub: '명단만 올리면 인쇄까지 끝나는 명찰 제작 서비스',
      pills: ['무료', '가입 없이', '인쇄용 PDF'],
      people: [
        ['기획팀', '홍길동', '팀장'],
        ['기획팀', '김철수', '주무관'],
        ['홍보팀', '이영희', '과장'],
        ['홍보팀', '박민수', '사무관'],
      ],
      file: 'og.png',
    }
const fonts = [400, 500, 600, 700, 800].map((w) => `${root}/public/fonts/Pretendard-${w}.ttf`)

const BLUE = '#3182F6'
const logo = (x, y, size) => `
<g transform="translate(${x} ${y}) scale(${size / 512})">
  <path fill-rule="evenodd" fill="${BLUE}" d="M 124 88 H 388 A 56 56 0 0 1 444 144 V 400 A 56 56 0 0 1 388 456 H 124 A 56 56 0 0 1 68 400 V 144 A 56 56 0 0 1 124 88 Z M 212 122 H 300 A 11 11 0 0 1 311 133 A 11 11 0 0 1 300 144 H 212 A 11 11 0 0 1 201 133 A 11 11 0 0 1 212 122 Z"/>
  <rect x="234" y="42" width="44" height="96" rx="22" fill="#1B64DA"/>
  <line x1="174" y1="210" x2="338" y2="352" stroke="#93C5FD" stroke-width="52" stroke-linecap="round"/>
  <rect x="148" y="184" width="52" height="194" rx="26" fill="#FFFFFF"/>
  <rect x="312" y="184" width="52" height="194" rx="26" fill="#FFFFFF"/>
</g>`

// the A4 page of fold-over tags, in mm, drawn at scale k
const people = T.people
function page(x, y, k, withPeople) {
  const COLS = [13, 107]
  const ROWS = [26.5, 150.5]
  let s = `<g transform="translate(${x} ${y})">
  <rect width="${210 * k}" height="${297 * k}" fill="#fff"/>`
  if (withPeople)
    people.forEach(([org, name, title], i) => {
      const cx = COLS[i % 2] * k
      const cy = ROWS[Math.floor(i / 2)] * k
      const w = 90 * k
      const h = 60 * k
      s += `
  <rect x="${cx}" y="${cy + h}" width="${w}" height="${h}" fill="#EEF4FF"/>
  <rect x="${cx}" y="${cy}" width="${3}" height="${h}" fill="${BLUE}"/>
  ${logo(cx + 9, cy + 8, 15)}
  <text x="${cx + 26}" y="${cy + 19}" font-size="8.5" font-weight="800" fill="#191F28">${T.brand[0]}<tspan fill="${BLUE}">${T.brand[1]}</tspan></text>
  <text x="${cx + w / 2}" y="${cy + h * 0.38}" font-size="9.5" fill="#8B95A1" text-anchor="middle">${org}</text>
  <text x="${cx + w / 2}" y="${cy + h * 0.66}" font-size="${en ? 19 : 25}" font-weight="700" fill="#191F28" text-anchor="middle" letter-spacing="-0.5">${name}</text>
  <text x="${cx + w / 2}" y="${cy + h * 0.84}" font-size="9.5" fill="#4E5968" text-anchor="middle">${title}</text>
  <g transform="rotate(180 ${cx + w / 2} ${cy + h * 1.5})">
    ${logo(cx + w / 2 - 12, cy + h + h * 0.18, 24)}
    <text x="${cx + w / 2}" y="${cy + h + h * 0.72}" font-size="${en ? 13 : 17}" font-weight="700" fill="#191F28" text-anchor="middle">${name}</text>
  </g>
  <line x1="${cx}" y1="${cy + h}" x2="${cx + w}" y2="${cy + h}" stroke="${BLUE}" stroke-opacity="0.6" stroke-dasharray="4 3"/>
  <rect x="${cx}" y="${cy}" width="${w}" height="${h * 2}" fill="none" stroke="#D1D6DB" stroke-width="0.8"/>`
    })
  // trim marks in the margins, dashed where the tags fold
  const ex = [13, 103, 107, 197]
  const ey = [26.5, 146.5, 150.5, 270.5]
  for (const e of ex)
    s += `<line x1="${e * k}" y1="${17.5 * k}" x2="${e * k}" y2="${23.5 * k}" stroke="#8B95A1" stroke-width="0.8"/><line x1="${e * k}" y1="${273.5 * k}" x2="${e * k}" y2="${279.5 * k}" stroke="#8B95A1" stroke-width="0.8"/>`
  for (const e of ey)
    s += `<line x1="${4 * k}" y1="${e * k}" x2="${10 * k}" y2="${e * k}" stroke="#8B95A1" stroke-width="0.8"/><line x1="${200 * k}" y1="${e * k}" x2="${206 * k}" y2="${e * k}" stroke="#8B95A1" stroke-width="0.8"/>`
  for (const e of [86.5, 210.5])
    s += `<line x1="${4 * k}" y1="${e * k}" x2="${10 * k}" y2="${e * k}" stroke="${BLUE}" stroke-width="0.8" stroke-dasharray="3 2"/><line x1="${200 * k}" y1="${e * k}" x2="${206 * k}" y2="${e * k}" stroke="${BLUE}" stroke-width="0.8" stroke-dasharray="3 2"/>`
  return s + '</g>'
}

// rounded labels in a row, each as wide as its words
function pills(words) {
  let x = 80
  return words
    .map((w) => {
      const width = 44 + [...w].reduce((n, c) => n + (c.charCodeAt(0) > 0x2fff ? 19 : 10.5), 0)
      const s = `<rect x="${x}" y="486" width="${width}" height="42" rx="21" fill="#E8F3FF"/><text x="${x + width / 2}" y="514" text-anchor="middle" font-size="19" font-weight="600" fill="${BLUE}">${w}</text>`
      x += width + 12
      return s
    })
    .join('')
}

const k = 1.72
const pw = 210 * k
const ph = 297 * k
const px = 745
const py = (630 - ph) / 2

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Pretendard">
  <defs>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity="0.13"/></filter>
  </defs>
  <rect width="1200" height="630" fill="#FFFFFF"/>
  <rect x="690" y="0" width="510" height="630" fill="#F2F4F6"/>
  <g filter="url(#sh)" transform="rotate(5 ${px + pw / 2} ${py + ph})">${page(px + 16, py, k, false)}</g>
  <g filter="url(#sh)">${page(px, py, k, true)}</g>

  ${logo(80, 84, 58)}
  <text x="148" y="126" font-size="34" font-weight="800" fill="#191F28" letter-spacing="-0.7">${T.brand[0]}<tspan fill="${BLUE}">${T.brand[1]}</tspan></text>
  <text x="80" y="268" font-size="${T.size}" font-weight="700" fill="#191F28" letter-spacing="-1.8">${T.lines[0]}</text>
  <text x="80" y="350" font-size="${T.size}" font-weight="700" fill="#191F28" letter-spacing="-1.8">${T.lines[1]}</text>
  <text x="80" y="428" font-size="25" font-weight="500" fill="#4E5968" letter-spacing="-0.4">${T.sub}</text>
  ${pills(T.pills)}
</svg>`

const png = new Resvg(svg, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Pretendard' }, fitTo: { mode: 'width', value: 1200 } }).render().asPng()
writeFileSync(`${root}/public/${T.file}`, png)
console.log(T.file, png.length, 'bytes')

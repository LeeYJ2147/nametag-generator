// Copies the bundled OFL fonts from node_modules into public/fonts.
// Runs automatically before `npm run dev` and `npm run build`.
import { mkdirSync, copyFileSync, existsSync, cpSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const nm = join(root, 'node_modules')
const out = join(root, 'public', 'fonts')
mkdirSync(join(out, 'licenses'), { recursive: true })

const pret = 'pretendard/dist/public/static/alternative'
const expo = (pkg, dir, file) => `@expo-google-fonts/${pkg}/${dir}/${file}`

// [source in node_modules, target file name]
const files = [
  [`${pret}/Pretendard-Light.ttf`, 'Pretendard-300.ttf'],
  [`${pret}/Pretendard-Regular.ttf`, 'Pretendard-400.ttf'],
  [`${pret}/Pretendard-Medium.ttf`, 'Pretendard-500.ttf'],
  [`${pret}/Pretendard-SemiBold.ttf`, 'Pretendard-600.ttf'],
  [`${pret}/Pretendard-Bold.ttf`, 'Pretendard-700.ttf'],
  [`${pret}/Pretendard-ExtraBold.ttf`, 'Pretendard-800.ttf'],
  [`${pret}/Pretendard-Black.ttf`, 'Pretendard-900.ttf'],
  [expo('noto-sans-kr', '400Regular', 'NotoSansKR_400Regular.ttf'), 'NotoSansKR-400.ttf'],
  [expo('noto-sans-kr', '700Bold', 'NotoSansKR_700Bold.ttf'), 'NotoSansKR-700.ttf'],
  [expo('noto-sans-kr', '900Black', 'NotoSansKR_900Black.ttf'), 'NotoSansKR-900.ttf'],
  [expo('nanum-gothic', '400Regular', 'NanumGothic_400Regular.ttf'), 'NanumGothic-400.ttf'],
  [expo('nanum-gothic', '700Bold', 'NanumGothic_700Bold.ttf'), 'NanumGothic-700.ttf'],
  [expo('nanum-gothic', '800ExtraBold', 'NanumGothic_800ExtraBold.ttf'), 'NanumGothic-800.ttf'],
  [expo('nanum-myeongjo', '400Regular', 'NanumMyeongjo_400Regular.ttf'), 'NanumMyeongjo-400.ttf'],
  [expo('nanum-myeongjo', '700Bold', 'NanumMyeongjo_700Bold.ttf'), 'NanumMyeongjo-700.ttf'],
  [expo('nanum-myeongjo', '800ExtraBold', 'NanumMyeongjo_800ExtraBold.ttf'), 'NanumMyeongjo-800.ttf'],
  [expo('black-han-sans', '400Regular', 'BlackHanSans_400Regular.ttf'), 'BlackHanSans-400.ttf'],
  [expo('do-hyeon', '400Regular', 'DoHyeon_400Regular.ttf'), 'DoHyeon-400.ttf'],
  [expo('gowun-dodum', '400Regular', 'GowunDodum_400Regular.ttf'), 'GowunDodum-400.ttf'],
  [expo('nanum-pen-script', '400Regular', 'NanumPenScript_400Regular.ttf'), 'NanumPenScript-400.ttf'],
]
const licenses = [
  ['pretendard/dist/LICENSE.txt', 'Pretendard-OFL.txt'],
  ['@expo-google-fonts/noto-sans-kr/LICENSE_FONT', 'NotoSansKR-OFL.txt'],
  ['@expo-google-fonts/nanum-gothic/LICENSE_FONT', 'NanumGothic-OFL.txt'],
  ['@expo-google-fonts/nanum-myeongjo/LICENSE_FONT', 'NanumMyeongjo-OFL.txt'],
  ['@expo-google-fonts/black-han-sans/LICENSE_FONT', 'BlackHanSans-OFL.txt'],
  ['@expo-google-fonts/do-hyeon/LICENSE_FONT', 'DoHyeon-OFL.txt'],
  ['@expo-google-fonts/gowun-dodum/LICENSE_FONT', 'GowunDodum-OFL.txt'],
  ['@expo-google-fonts/nanum-pen-script/LICENSE_FONT', 'NanumPenScript-OFL.txt'],
]

let copied = 0
for (const [src, dst] of files) {
  const target = join(out, dst)
  if (existsSync(target)) continue
  copyFileSync(join(nm, src), target)
  copied++
}
for (const [src, dst] of licenses) {
  const s = join(nm, src)
  if (existsSync(s)) copyFileSync(s, join(out, 'licenses', dst))
}
// web font for the interface itself (split into small files the browser loads on demand)
const ui = join(out, 'ui')
if (!existsSync(join(ui, 'pretendardvariable-dynamic-subset.css'))) {
  const web = join(nm, 'pretendard/dist/web/variable')
  cpSync(join(web, 'woff2-dynamic-subset'), join(ui, 'woff2-dynamic-subset'), { recursive: true })
  copyFileSync(join(web, 'pretendardvariable-dynamic-subset.css'), join(ui, 'pretendardvariable-dynamic-subset.css'))
}
console.log(`[fonts] ${copied} copied, ${files.length - copied} already present`)

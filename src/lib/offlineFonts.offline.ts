// Offline single-file build: the default font is inlined so the HTML works without a server.
import regular from '../../node_modules/pretendard/dist/public/static/alternative/Pretendard-Regular.ttf?inline'
import bold from '../../node_modules/pretendard/dist/public/static/alternative/Pretendard-Bold.ttf?inline'

const fonts: Record<string, string> = {
  'Pretendard-400': regular,
  'Pretendard-700': bold,
}
export default fonts

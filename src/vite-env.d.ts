/// <reference types="vite/client" />
declare const __OFFLINE__: boolean
declare module '@offline-fonts' {
  const fonts: Record<string, string>
  export default fonts
}

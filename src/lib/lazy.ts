// Parts of the app that load only when needed (the PDF maker, the Excel reader).
// Each new version replaces these files on the server, so a page opened before an update
// can no longer fetch the old ones: say "refresh" instead of showing the browser's error.

/** true when a part of the app could not be fetched because the site was updated meanwhile */
export function isStalePart(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload/i.test(m)
}

let pdf: Promise<typeof import('./pdfExport')> | null = null
/** the PDF maker, fetched once and kept (fetching it early, on the output step, avoids the update problem) */
export function loadPdfMaker() {
  pdf ??= import('./pdfExport').catch((e) => {
    pdf = null
    throw e
  })
  return pdf
}

// A list file dropped on the intro page, waiting for the list step to open it.
let waiting: File | null = null

export function handOff(file: File) {
  waiting = file
}

/** the waiting file, once (the next call gets nothing) */
export function takeHandoff(): File | null {
  const f = waiting
  waiting = null
  return f
}

// Small unique-id helper. Pure; safe in Node (tests) and the browser.
export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

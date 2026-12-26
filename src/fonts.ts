export const fonts = ['Manrope', 'Inter', 'Poppins', 'Roboto', 'DM Sans', 'Montserrat'] as const
export type Font = (typeof fonts)[number]

export function loadFont(font: Font) {
  const id = `font-${font.replace(' ', '-')}`
  if (font === 'Manrope' || document.getElementById(id)) return
  const href = `https://fonts.googleapis.com/css2?family=${font.replace(' ', '+')}:wght@400;500;600;700;800&display=swap`
  document.head.appendChild(Object.assign(document.createElement('link'), { id, rel: 'stylesheet', href }))
}

export function readFont(): Font {
  try { return fonts.find((font) => font === localStorage.getItem('eh-font')) ?? 'Manrope' } catch { return 'Manrope' }
}

export function applyFont(font: Font) {
  loadFont(font)
  document.documentElement.style.setProperty('--app-font', `"${font}"`)
}

export function saveFont(font: Font) {
  applyFont(font)
  try { localStorage.setItem('eh-font', font) } catch { /* storage blocked: keep for this visit */ }
}

import { useEffect, useState } from 'react'
import { fonts, loadFont, readFont, saveFont } from './fonts'
import { tr } from './i18n'

export function FontPicker() {
  const [selected, setSelected] = useState(readFont)
  useEffect(() => fonts.forEach(loadFont), [])
  return <section className="settings-card">
    <h3>{tr('Shrift', 'Font', 'Шрифт')}</h3>
    <div className="font-grid">{fonts.map((font) => <button type="button" key={font} className={selected === font ? 'primary compact' : 'secondary compact'} aria-pressed={selected === font} style={{ fontFamily: `"${font}", Manrope, sans-serif` }} onClick={() => { saveFont(font); setSelected(font) }}>{font} · 1 250 000</button>)}</div>
  </section>
}

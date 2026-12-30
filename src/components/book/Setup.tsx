import { m } from 'framer-motion'
import { useId } from 'react'
import { SPRING_TACTILE } from '../../lib/motion'
import type { Language } from '../../lib/types'

const LANGUAGES: [Language, string][] = [['spa', 'Español'], ['eng', 'Inglés'], ['eng+spa', 'Ambos']]

export function LanguagePicker({ value, disabled, onChange }: { value: Language; disabled: boolean; onChange(value: Language): void }) {
  const id = useId()
  return (
    <fieldset className="languages" disabled={disabled}>
      <legend>¿En qué idioma está el libro?</legend>
      <div className="tabs">
        {LANGUAGES.map(([language, label]) => (
          <button type="button" key={language} aria-pressed={value === language} onClick={() => onChange(language)}>
            {value === language && <m.span className="tab-pill" layoutId={id} transition={SPRING_TACTILE} />}
            <span>{label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Switch({ checked, disabled, label, hint, onChange }: { checked: boolean; disabled?: boolean; label: string; hint: string; onChange(value: boolean): void }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
      <span>{label}<small>{hint}</small></span>
      <i />
    </button>
  )
}

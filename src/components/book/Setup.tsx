import { m } from 'framer-motion'
import { useId } from 'react'
import { SPRING_TACTILE } from '../../lib/motion'
import type { Language } from '../../lib/types'
import { t } from '../../lib/i18n'

const languages = (): [Language, string][] => [['spa', t('Español', 'Spanish')], ['eng', t('Inglés', 'English')], ['eng+spa', t('Ambos', 'Both')]]

export function LanguagePicker({ value, disabled, onChange }: { value: Language; disabled: boolean; onChange(value: Language): void }) {
  const id = useId()
  return (
    <fieldset className="languages" disabled={disabled}>
      <legend>{t('¿En qué idioma está el libro?', 'What language is the book in?')}</legend>
      <div className="tabs">
        {languages().map(([language, label]) => (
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

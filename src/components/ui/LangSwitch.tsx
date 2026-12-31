import { m } from 'framer-motion'
import { useId } from 'react'
import { setLang, t, useLang, type Lang } from '../../lib/i18n'
import { SPRING_TACTILE } from '../../lib/motion'

const OPTIONS: [Lang, string][] = [['es', 'Español'], ['en', 'English']]

/** Idioma de la web; el del libro se elige aparte. */
export default function LangSwitch({ compact = false }: { compact?: boolean }) {
  const lang = useLang()
  const id = useId()
  return (
    <div className={`tabs lang-switch ${compact ? 'compact' : ''}`} role="group" aria-label={t('Idioma de la web', 'Website language')}>
      {OPTIONS.map(([option, label]) => (
        <button type="button" key={option} aria-label={label} lang={option} aria-pressed={lang === option} onClick={() => setLang(option)}>
          {lang === option && <m.span className="tab-pill" layoutId={id} transition={SPRING_TACTILE} />}
          <span>{compact ? option.toUpperCase() : label}</span>
        </button>
      ))}
    </div>
  )
}

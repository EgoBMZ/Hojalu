import { m, useMotionValueEvent, useScroll } from 'framer-motion'
import { useState } from 'react'
import { formatStars, starLabel, useStars } from '../../lib/stars'
import { SITE } from '../../site'
import Icon from '../ui/Icon'
import LangSwitch from '../ui/LangSwitch'
import Press from '../ui/Press'
import ThemeButton from '../ui/ThemeButton'
import { t } from '../../lib/i18n'

export default function Header({ onPick }: { onPick(): void }) {
  const stars = useStars()
  const { scrollY } = useScroll()
  const [solid, setSolid] = useState(false)
  const [past, setPast] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => {
    setSolid(y > 40)
    setPast(y > 520)
  })
  return (
    <header className={`top ${solid ? 'solid' : ''} ${past ? 'past' : ''}`}>
      <a className="brand" href="#inicio">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <rect x="4" y="2" width="20" height="24" rx="6" />
          <path d="M9 10h10M9 15h10" />
        </svg>
        {SITE.name}
      </a>
      <nav>
        <a className="wide" href="#como">{t('Cómo funciona', 'How it works')}</a>
        <a className="wide" href="#preguntas">{t('Preguntas', 'FAQ')}</a>
        {/* En el móvil, estos ceden su sitio a «Elegir PDF» al bajar. */}
        <div className="top-tools">
          {SITE.repo && (
            <a className="star-link" href={SITE.repo} target="_blank" rel="noopener" aria-label={starLabel(stars)}>
              <Icon name="star" /> <span className="wide">{t('Estrella en GitHub', 'Star on GitHub')}</span>
              {/* Ocupa su sitio desde el principio para que la cabecera no salte. */}
              <b className={`star-count ${stars === null ? '' : 'known'}`}>{stars === null ? '0' : formatStars(stars)}</b>
            </a>
          )}
          <LangSwitch compact />
        </div>
        {/* Aparece cuando el botón grande ya no está a la vista. */}
        <m.div
          className="top-pick"
          initial={false}
          animate={past ? { opacity: 1, y: 0 } : { opacity: 0, y: -12 }}
          style={{ visibility: past ? 'visible' : 'hidden' }}
        >
          <Press className="small" onClick={onPick}>{t('Elegir PDF', 'Choose PDF')}</Press>
        </m.div>
        <ThemeButton />
      </nav>
    </header>
  )
}

import { m, useMotionValueEvent, useScroll } from 'framer-motion'
import { useState } from 'react'
import { SITE } from '../../site'
import Press from '../ui/Press'

export default function Header({ onPick }: { onPick(): void }) {
  const { scrollY } = useScroll()
  const [solid, setSolid] = useState(false)
  const [past, setPast] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => {
    setSolid(y > 40)
    setPast(y > 520)
  })
  return (
    <header className={`top ${solid ? 'solid' : ''}`}>
      <a className="brand" href="#inicio">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <rect x="4" y="2" width="20" height="24" rx="6" />
          <path d="M9 10h10M9 15h10" />
        </svg>
        {SITE.name}
      </a>
      <nav>
        <a className="wide" href="#como">Cómo funciona</a>
        <a className="wide" href="#preguntas">Preguntas</a>
        {/* Aparece cuando el botón grande ya no está a la vista. */}
        <m.div
          initial={false}
          animate={past ? { opacity: 1, y: 0 } : { opacity: 0, y: -12 }}
          style={{ visibility: past ? 'visible' : 'hidden' }}
        >
          <Press className="small" onClick={onPick}>Elegir PDF</Press>
        </m.div>
      </nav>
    </header>
  )
}

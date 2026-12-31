import { AnimatePresence, m } from 'framer-motion'
import { useEffect, useState } from 'react'
import { SPRING_TACTILE } from '../../lib/motion'
import Icon from './Icon'
import Press from './Press'
import { t } from '../../lib/i18n'

/** El icono de copiar se convierte en una marca durante un momento. */
export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(false), 1800)
    return () => clearTimeout(timer)
  }, [done])
  return (
    <Press look="round" aria-label={done ? t('Copiado', 'Copied') : label} onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true), () => {})}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={String(done)}
          className="swap"
          initial={{ scale: 0.4, opacity: 0, rotate: -40 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ scale: 0.4, opacity: 0, rotate: 40 }}
          transition={SPRING_TACTILE}
        >
          <Icon name={done ? 'check' : 'copy'} />
        </m.span>
      </AnimatePresence>
    </Press>
  )
}

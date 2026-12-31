import { m } from 'framer-motion'
import { rise, SPRING_TACTILE, VIEWPORT_ONCE } from '../../lib/motion'
import { formatStars, starLabel, useStars } from '../../lib/stars'
import { SITE } from '../../site'
import CopyButton from '../ui/CopyButton'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import { t } from '../../lib/i18n'

export default function OpenSource() {
  const stars = useStars()
  const { repo, author, profile, license } = SITE
  if (!repo && !import.meta.env.DEV) return null
  const clone = `git clone ${repo || '<tu-repositorio>'}`
  return (
    <m.section className="open" id="codigo" variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
      <div className="open-face" aria-hidden="true"><Face /></div>
      <p className="pill">{t('Código abierto', 'Open source')}{license && ` · ${t('Licencia', 'License')} ${license}`}</p>
      <h2>{t('Hecho en abierto. Si te sirve, ayúdanos a mejorarlo.', 'Built in the open. If it helps you, help us improve it.')}</h2>
      {!repo && <p className="dev-note">Solo tú ves este bloque. Escribe la dirección de tu repositorio en src/site.ts para publicarlo.</p>}
      <div className="clone">
        <code>{clone}</code>
        <CopyButton text={clone} label={t('Copiar el comando', 'Copy the command')} />
      </div>
      {repo && (
        <div className="open-links">
          <m.a className="press marker big" aria-label={starLabel(stars)} href={repo} target="_blank" rel="noopener" whileTap={{ scale: 0.95 }} transition={SPRING_TACTILE}>
            <span>{t('Dar una estrella', 'Give it a star')}</span>
            <span className="dot star-dot"><Icon name="star" />{stars !== null && <b>{formatStars(stars)}</b>}</span>
          </m.a>
          <a href={repo}>{t('Ver el código', 'View the code')}</a>
          <a href={`${repo}/issues`}>{t('Avisar de un fallo', 'Report a bug')}</a>
          <a href={`${repo}/pulls`}>{t('Proponer un cambio', 'Suggest a change')}</a>
          {profile && <a href={profile}>{author || t('Autor', 'Author')}</a>}
        </div>
      )}
    </m.section>
  )
}

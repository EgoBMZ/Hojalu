import { m } from 'framer-motion'
import { rise, SPRING_TACTILE, VIEWPORT_ONCE } from '../../lib/motion'
import { SITE } from '../../site'
import CopyButton from '../ui/CopyButton'
import Face from '../ui/Face'
import Icon from '../ui/Icon'

export default function OpenSource() {
  const { repo, author, profile, license } = SITE
  if (!repo && !import.meta.env.DEV) return null
  const clone = `git clone ${repo || '<tu-repositorio>'}`
  return (
    <m.section className="open" id="codigo" variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
      <div className="open-face" aria-hidden="true"><Face /></div>
      <p className="pill">Código abierto{license && ` · Licencia ${license}`}</p>
      <h2>Hecho en abierto. Si te sirve, ayúdanos a mejorarlo.</h2>
      {!repo && <p className="dev-note">Solo tú ves este bloque. Escribe la dirección de tu repositorio en src/site.ts para publicarlo.</p>}
      <div className="clone">
        <code>{clone}</code>
        <CopyButton text={clone} label="Copiar el comando" />
      </div>
      {repo && (
        <div className="open-links">
          <m.a className="press marker big" href={repo} whileTap={{ scale: 0.95 }} transition={SPRING_TACTILE}>
            <span>Ver código en GitHub</span>
            <span className="dot"><Icon name="arrow" /></span>
          </m.a>
          <a href={`${repo}/issues`}>Avisar de un fallo</a>
          <a href={`${repo}/pulls`}>Proponer un cambio</a>
          {profile && <a href={profile}>{author || 'Autor'}</a>}
        </div>
      )}
    </m.section>
  )
}

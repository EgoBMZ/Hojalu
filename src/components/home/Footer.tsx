import { SITE } from '../../site'
import Icon from '../ui/Icon'
import LangSwitch from '../ui/LangSwitch'
import { t } from '../../lib/i18n'

export default function Footer() {
  const { name, repo, author, profile, license } = SITE
  return (
    <footer className="foot">
      <p>
        <strong>{t('Del papel al texto, sin salir de tu equipo.', 'From paper to text, without leaving your device.')}</strong>
        {author && <>{name}{t(' es un proyecto abierto de ', ' is an open project by ')}{profile ? <a href={profile} target="_blank" rel="noopener">{author}</a> : author}.</>}
      </p>
      {repo && (
        <nav aria-label={t('Proyecto', 'Project')}>
          {license && <a href={`${repo}/blob/main/LICENSE`} target="_blank" rel="noopener">{t('Licencia', 'License')} {license}</a>}
          <a className="star-link" href={repo} target="_blank" rel="noopener"><Icon name="star" /> {t('Estrella en GitHub', 'Star on GitHub')}</a>
        </nav>
      )}
      <LangSwitch />
    </footer>
  )
}

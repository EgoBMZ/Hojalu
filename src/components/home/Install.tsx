import { AnimatePresence, m } from 'framer-motion'
import { useState, useSyncExternalStore } from 'react'
import { rise, SPRING_SOFT, VIEWPORT_ONCE } from '../../lib/motion'
import { applyUpdate, download, getOffline, install, isApple, standalone, subscribeOffline, supported } from '../../lib/offline'
import BottomSheet from '../ui/BottomSheet'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import Press from '../ui/Press'
import { t } from '../../lib/i18n'

/** Instalar la app y descargar lo necesario para leer sin conexión. */
export default function Install() {
  const { pack, progress, size, canPrompt, update } = useSyncExternalStore(subscribeOffline, getOffline)
  const [steps, setSteps] = useState(false)
  if (!supported) return null
  const installable = !standalone && (canPrompt || isApple)
  const percent = Math.floor(progress * 100)

  return (
    <>
      <m.section className="install" aria-labelledby="install-title" variants={rise} initial="hidden" whileInView="shown" viewport={VIEWPORT_ONCE}>
        <div className="install-card">
          <div className={`phone ${pack}`} aria-hidden="true">
            <span className="phone-fill" style={{ transform: `scaleY(${pack === 'ready' ? 1 : pack === 'downloading' ? progress : 0})` }} />
            <Face mood={pack === 'downloading' ? 'busy' : 'happy'} />
          </div>
          <div className="install-text">
            <h2 id="install-title">{pack === 'ready' ? t('Lista para leer sin conexión', 'Ready to read offline') : t('Lee también sin conexión', 'Read offline too')}</h2>
            <p>
              {pack === 'ready'
                ? t('Abre un PDF y léelo en el avión, en el metro o donde no haya señal.', 'Open a PDF and read it on a plane, on the subway or anywhere without signal.')
                : installable
                  ? t('Instálala y ábrela como cualquier otra app, aunque no haya internet.', 'Install it and open it like any other app, even with no internet.')
                  : t('Descarga el lector una vez y úsalo aunque no haya internet.', 'Download the reader once and use it even with no internet.')}
            </p>
            <div className="install-actions">
              {installable && (
                <Press look="marker" className="big" onClick={() => (canPrompt ? void install() : setSteps(true))}>
                  <span>{t('Instalar la app', 'Install the app')}</span>
                  <span className="dot"><Icon name="save" /></span>
                </Press>
              )}
              <p className="install-status" role="status">
                {pack === 'downloading' ? t(`Descargando el lector: ${percent} %`, `Downloading the reader: ${percent}%`) : pack === 'ready' ? <><Icon name="check" size={20} /> {t('Lector descargado', 'Reader downloaded')}</> : pack === 'failed' ? t('La descarga se cortó. Lo ya descargado se conserva.', 'The download was interrupted. What was already downloaded is kept.') : ''}
              </p>
              {(pack === 'idle' || pack === 'failed') && (
                <Press look="round" className="install-pack" onClick={() => void download()}>
                  {pack === 'failed' ? t('Seguir descargando', 'Resume download') : t(`Descargar el lector (${Math.ceil(size)} MB)`, `Download the reader (${Math.ceil(size)} MB)`)}
                </Press>
              )}
            </div>
          </div>
        </div>
      </m.section>

      <BottomSheet open={steps} title={t('Instalar en tu iPhone o iPad', 'Install on your iPhone or iPad')} onClose={() => setSteps(false)}>
        <ol className="steps">
          <li><b><Icon name="share" /></b><span>{t('Toca Compartir', 'Tap Share')}<small>{t('Si no lo ves, está en el menú de los tres puntos', 'If you do not see it, it is in the three-dot menu')}</small></span></li>
          <li><b><Icon name="plus" /></b><span>{t('Elige «Añadir a pantalla de inicio»', 'Choose “Add to Home Screen”')}<small>{t('Puede que tengas que bajar en la lista', 'You may need to scroll down the list')}</small></span></li>
          <li><b><Face /></b><span>{t('Ábrela una vez con internet', 'Open it once with internet')}<small>{t('Espera a que diga «Lista para leer sin conexión»', 'Wait until it says “Ready to read offline”')}</small></span></li>
        </ol>
        <p className="sheet-note">{t('La app guarda sus libros aparte. Los que ya leíste aquí se quedan en este navegador.', 'The app keeps its books separately. The ones you already read here stay in this browser.')}</p>
        <div className="sheet-actions"><Press onClick={() => setSteps(false)}>{t('Entendido', 'Got it')}</Press></div>
      </BottomSheet>

      <AnimatePresence>
        {update && (
          <m.div className="update" role="status" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={SPRING_SOFT}>
            <span>{t('Hay una versión nueva', 'A new version is available')}</span>
            <Press look="marker" className="small" onClick={applyUpdate}>{t('Actualizar', 'Update')}</Press>
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
}

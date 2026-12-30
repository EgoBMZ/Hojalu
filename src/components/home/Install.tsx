import { AnimatePresence, m } from 'framer-motion'
import { useState, useSyncExternalStore } from 'react'
import { rise, SPRING_SOFT, VIEWPORT_ONCE } from '../../lib/motion'
import { applyUpdate, download, getOffline, install, isApple, standalone, subscribeOffline, supported } from '../../lib/offline'
import BottomSheet from '../ui/BottomSheet'
import Face from '../ui/Face'
import Icon from '../ui/Icon'
import Press from '../ui/Press'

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
            <h2 id="install-title">{pack === 'ready' ? 'Lista para leer sin conexión' : 'Lee también sin conexión'}</h2>
            <p>
              {pack === 'ready'
                ? 'Abre un PDF y léelo en el avión, en el metro o donde no haya señal.'
                : installable
                  ? 'Instálala y ábrela como cualquier otra app, aunque no haya internet.'
                  : 'Descarga el lector una vez y úsalo aunque no haya internet.'}
            </p>
            <div className="install-actions">
              {installable && (
                <Press look="marker" className="big" onClick={() => (canPrompt ? void install() : setSteps(true))}>
                  <span>Instalar la app</span>
                  <span className="dot"><Icon name="save" /></span>
                </Press>
              )}
              <p className="install-status" role="status">
                {pack === 'downloading' ? `Descargando el lector: ${percent} %` : pack === 'ready' ? <><Icon name="check" size={20} /> Lector descargado</> : pack === 'failed' ? 'La descarga se cortó. Lo ya descargado se conserva.' : ''}
              </p>
              {(pack === 'idle' || pack === 'failed') && (
                <Press look="round" className="install-pack" onClick={() => void download()}>
                  {pack === 'failed' ? 'Seguir descargando' : `Descargar el lector (${Math.ceil(size)} MB)`}
                </Press>
              )}
            </div>
          </div>
        </div>
      </m.section>

      <BottomSheet open={steps} title="Instalar en tu iPhone o iPad" onClose={() => setSteps(false)}>
        <ol className="steps">
          <li><b><Icon name="share" /></b><span>Toca Compartir<small>Si no lo ves, está en el menú de los tres puntos</small></span></li>
          <li><b><Icon name="plus" /></b><span>Elige «Añadir a pantalla de inicio»<small>Puede que tengas que bajar en la lista</small></span></li>
          <li><b><Face /></b><span>Ábrela una vez con internet<small>Espera a que diga «Lista para leer sin conexión»</small></span></li>
        </ol>
        <p className="sheet-note">La app guarda sus libros aparte. Los que ya leíste aquí se quedan en este navegador.</p>
        <div className="sheet-actions"><Press onClick={() => setSteps(false)}>Entendido</Press></div>
      </BottomSheet>

      <AnimatePresence>
        {update && (
          <m.div className="update" role="status" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={SPRING_SOFT}>
            <span>Hay una versión nueva</span>
            <Press look="marker" className="small" onClick={applyUpdate}>Actualizar</Press>
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
}

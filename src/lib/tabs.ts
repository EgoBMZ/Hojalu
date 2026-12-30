/** Mantiene de acuerdo a las pestañas abiertas: avisos entre ellas y un solo lector por libro. */

export interface News {
  id: string
  /** `page`: página leída o corregida. `reading`: empezó o paró la lectura. `doc`: libro abierto. */
  kind: 'page' | 'reading' | 'doc' | 'deleted'
  page?: number
}

const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('hojalu') : null

/** Avisa a las demás pestañas (no a esta). */
export const tell = (news: News) => channel?.postMessage(news)

export function listen(listener: (news: News) => void) {
  const handle = ({ data }: MessageEvent<News>) => listener(data)
  channel?.addEventListener('message', handle)
  return () => channel?.removeEventListener('message', handle)
}

const PREFIX = 'leyendo:'

/**
 * Reserva el libro para leerlo en esta pestaña. Devuelve cómo soltarlo, o null si ya lo
 * lee otra. El navegador suelta la reserva solo si la pestaña se cierra o se bloquea.
 */
export function reserve(id: string): Promise<(() => Promise<void>) | null> {
  const free = async () => {}
  if (!navigator.locks) return Promise.resolve(free)
  return new Promise((resolve) => {
    const held: Promise<void> = navigator.locks
      .request(PREFIX + id, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null)
        return new Promise<void>((release) =>
          resolve(() => {
            release()
            return held
          }),
        )
      })
      .catch(() => resolve(free))
  })
}

/** Libros que se están leyendo ahora mismo en cualquier pestaña. */
export async function beingRead(): Promise<Set<string>> {
  const locks = await navigator.locks?.query().catch(() => null)
  return new Set((locks?.held ?? []).flatMap(({ name }) => (name?.startsWith(PREFIX) ? [name.slice(PREFIX.length)] : [])))
}

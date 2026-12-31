import { useEffect, useState } from 'react'
import { t } from './i18n'

/** Lo escribe vite.config.ts al compilar: así el visitante nunca consulta a GitHub. */
let request: Promise<number | null> | undefined
const load = () =>
  (request ??= fetch(new URL('stars.json', document.baseURI), { cache: 'no-cache' })
    .then((response) => response.json())
    .then(({ stars }) => (Number.isInteger(stars) ? (stars as number) : null))
    .catch(() => null))

/** Estrellas del repositorio, o null si no se conocen (por ejemplo, sin conexión). */
export function useStars() {
  const [stars, setStars] = useState<number | null>(null)
  useEffect(() => {
    let mounted = true
    void load().then((value) => mounted && setStars(value))
    return () => {
      mounted = false
    }
  }, [])
  return stars
}

export const formatStars = (stars: number) =>
  new Intl.NumberFormat(t('es', 'en'), { notation: 'compact', maximumFractionDigits: 1 }).format(stars)
export const starLabel = (stars: number | null) =>
  t('Dar una estrella en GitHub', 'Star on GitHub') + (stars === null ? '' : t(`. Tiene ${stars}`, `. It has ${stars}`))

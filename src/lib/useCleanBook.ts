import { useEffect, useRef, useState } from 'react'
import type { CleanRequest, CleanResult } from './clean.worker'
import type { BookSession } from './session'

const EMPTY = { pages: new Map<number, string>(), book: '' }

/**
 * Texto limpio del libro. Limpiar compara todas las páginas entre sí, así que se hace
 * en un worker: en un móvil, hacerlo en el hilo principal cortaría las animaciones.
 */
export function useCleanBook(session: BookSession, dropRunning: boolean) {
  const [result, setResult] = useState<Pick<CleanResult, 'pages' | 'book'>>(EMPTY)
  const request = useRef<(drop: boolean) => void>(() => {})
  const { dataVersion } = session

  useEffect(() => {
    const worker = new Worker(new URL('./clean.worker.ts', import.meta.url), { type: 'module' })
    let id = 0
    let busy = false
    let again = false
    let drop = true
    const send = () => {
      if (busy) {
        again = true
        return
      }
      busy = true
      again = false
      const message: CleanRequest = { id: ++id, raw: new Map(), edited: new Map(), dropRunning: drop }
      for (const [page, record] of session.pages) {
        message.raw.set(page, record.lines)
        if (record.edited !== null) message.edited.set(page, record.edited)
      }
      worker.postMessage(message)
    }
    worker.onmessage = ({ data }: MessageEvent<CleanResult>) => {
      busy = false
      setResult({ pages: data.pages, book: data.book })
      if (again) send()
    }
    request.current = (value) => {
      drop = value
      send()
    }
    return () => worker.terminate()
  }, [session])

  useEffect(() => {
    request.current(dropRunning)
  }, [session, dataVersion, dropRunning])

  return result
}

import { useEffect, useRef, useState } from 'react'
import type { CleanRequest, CleanResult } from './clean.worker'
import type { BookSession } from './session'

type Cleaned = Omit<CleanResult, 'id'>

const EMPTY: Cleaned = { pages: new Map(), book: '', words: new Map(), pictures: new Map() }

/**
 * Texto limpio del libro. Limpiar compara todas las páginas entre sí, así que se hace
 * en un worker: en un móvil, hacerlo en el hilo principal cortaría las animaciones.
 */
export function useCleanBook(session: BookSession, dropRunning: boolean) {
  const [result, setResult] = useState(EMPTY)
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
      const message: CleanRequest = { id: ++id, raw: new Map(), edited: new Map(), doubts: new Map(), boxes: new Map(), dropRunning: drop }
      for (const [page, record] of session.pages) {
        message.raw.set(page, record.lines)
        if (record.edited !== null) message.edited.set(page, record.edited)
        if (record.pictures?.length) message.boxes.set(page, record.pictures)
        if (record.doubts?.length && !record.reviewed) message.doubts.set(page, record.doubts)
      }
      worker.postMessage(message)
    }
    worker.onmessage = ({ data }: MessageEvent<CleanResult>) => {
      busy = false
      setResult(data)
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

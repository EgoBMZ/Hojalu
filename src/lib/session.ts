import { getPage, getPages, saveDoc, savePage } from './db'
import { hasUsableText } from './clean'
import { laneCount, MISSING_LIMIT, OcrLane, PageFilter } from './ocr'
import { canReadOffline } from './offline'
import { PICTURE_SIDE } from './pictures'
import { closePdf, inspectScan, openPdf, readNativeLines, renderForOcr, type Pdf } from './pdf'
import { beingRead, listen, reserve, tell, type News } from './tabs'
import type { Box, DocRecord, Language, Line, PageRecord } from './types'
import { t } from './i18n'

export type PageState = 'pending' | 'queued' | 'working' | 'native' | 'ocr' | 'error'

/** Se sube cuando mejora la lectura: las páginas de versiones anteriores se rehacen solas. */
const READER_VERSION = 5

export interface RunOptions {
  from: number
  to: number
  /** Repite también las páginas que ya tienen resultado. */
  redo: boolean
  /** Hace OCR aunque la página tenga capa de texto. */
  forceOcr: boolean
  /** Solo rehace páginas leídas por una versión anterior. */
  outdatedOnly?: boolean
}

export interface Progress {
  phase: 'inspect' | 'ocr'
  total: number
  done: number
  ocrTotal: number
  ocrDone: number
  /** Milisegundos de trabajo, sin contar el tiempo que el equipo estuvo en reposo. */
  ocrElapsed: number
}

/** Evita que el equipo entre en reposo; devuelve la función que lo vuelve a permitir. */
function keepAwake() {
  let lock: WakeLockSentinel | undefined
  let active = true
  const request = async () => {
    // El navegador suelta el bloqueo al ocultar la pestaña: se pide otra vez al volver.
    if (!active || document.visibilityState !== 'visible') return
    try {
      lock = await navigator.wakeLock?.request('screen')
      if (!active) void lock?.release()
    } catch {
      // Sin permiso o con batería baja: se sigue igual.
    }
  }
  document.addEventListener('visibilitychange', request)
  void request()
  return () => {
    active = false
    document.removeEventListener('visibilitychange', request)
    void lock?.release().catch(() => {})
  }
}

class Cancelled extends Error {}

/** Un libro abierto: ejecuta la extracción, guarda cada página y avisa a la interfaz. */
export class BookSession {
  readonly pdf: Pdf
  doc: DocRecord
  pages = new Map<number, PageRecord>()
  progress: Progress | null = null
  notice: string | null = null
  /** Otra pestaña está leyendo este libro: aquí solo se ve cómo avanza. */
  elsewhere = false
  /** Cambia solo cuando cambia el texto de alguna página, no con cada estado. */
  dataVersion = 0
  #transient = new Map<number, 'queued' | 'working' | 'error'>()
  #cancel: (() => void) | null = null
  #listeners = new Set<() => void>()
  #version = 0
  #starting = false
  #looking = false
  #closed = false
  #stopListening = () => {}
  #watch: ReturnType<typeof setInterval> | undefined

  private constructor(pdf: Pdf, doc: DocRecord) {
    this.pdf = pdf
    this.doc = doc
  }

  static async open(file: Blob, name: string, language: Language) {
    const pdf = await openPdf(file)
    const id = `${pdf.fingerprints[0]}-${file.size}`
    const session = new BookSession(pdf, { id, name, numPages: pdf.numPages, language, updatedAt: Date.now(), file })
    try {
      for (const page of await getPages(id)) session.pages.set(page.page, page)
      await saveDoc(session.doc)
      void navigator.storage?.persist?.()
    } catch {
      session.#warnStorage()
    }
    session.#stopListening = listen((news) => void session.#hear(news))
    await session.#checkElsewhere()
    tell({ id, kind: 'doc' })
    return session
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }
  getVersion = () => this.#version

  /** Recoge lo que otra pestaña leyó o corrigió en este libro. */
  async #hear({ id, kind, page }: News) {
    if (id !== this.doc.id) return
    if (kind === 'reading') return this.#checkElsewhere()
    if (kind !== 'page' || page === undefined) return
    const record = await getPage(id, page).catch(() => undefined)
    if (!record || this.#closed) return
    this.pages.set(page, record)
    this.dataVersion++
    this.#emit()
  }

  async #checkElsewhere() {
    const elsewhere = !this.progress && !this.#starting && (await beingRead()).has(this.doc.id)
    clearInterval(this.#watch)
    // Si la otra pestaña se cierra de golpe no llega ningún aviso: se comprueba cada poco.
    if (elsewhere && !this.#closed) this.#watch = setInterval(() => void this.#checkElsewhere(), 2000)
    if (elsewhere === this.elsewhere) return
    this.elsewhere = elsewhere
    this.#emit()
  }

  #emit() {
    this.#version++
    this.#listeners.forEach((listener) => listener())
  }

  #warnStorage() {
    this.notice =
      t('El navegador no deja guardar el progreso. Puedes seguir, pero exporta el texto antes de cerrar la pestaña.', 'The browser will not let us save your progress. You can continue, but export the text before closing the tab.')
  }

  stateOf(page: number): PageState {
    return this.#transient.get(page) ?? this.pages.get(page)?.source ?? 'pending'
  }

  /** Pone al día, sin que haya que pedirlo, lo que leyó una versión anterior. */
  refreshOutdated() {
    if ([...this.pages.keys()].some((page) => this.needsWork(page)))
      void this.run({ from: 1, to: this.doc.numPages, redo: false, forceOcr: false, outdatedOnly: true })
    else void this.#lookForPictures()
  }

  /** Sin leer, o leída por una versión anterior y sin correcciones manuales. */
  needsWork(page: number) {
    const record = this.pages.get(page)
    return !record || (record.reader !== READER_VERSION && record.edited === null)
  }

  setLanguage(language: Language) {
    this.doc = { ...this.doc, language }
    saveDoc(this.doc).catch(() => this.#warnStorage())
    this.#emit()
  }

  edit(page: number, text: string | null) {
    const record = this.pages.get(page)
    // Al deshacer vuelve el texto leído, y con él sus dudas.
    if (record) void this.#store({ ...record, edited: text, reviewed: text !== null && record.reviewed })
  }

  /**
   * Busca las fotos de las páginas leídas por versiones que aún no lo hacían. No repite
   * la lectura, así que conserva las correcciones y lo ya revisado.
   */
  async #lookForPictures() {
    if (this.#looking) return
    this.#looking = true
    const filter = new PageFilter()
    try {
      for (const page of [...this.pages.keys()].sort((a, b) => a - b)) {
        if (this.#closed || this.progress || this.elsewhere) break
        if (this.pages.get(page)!.pictures) continue
        const pictures = await this.#pictures(filter, page)
        const record = this.pages.get(page)!
        if (this.#closed || record.pictures) continue
        if (pictures.length) await this.#store({ ...record, pictures })
        else {
          this.pages.set(page, { ...record, pictures })
          await savePage({ ...record, pictures }).catch(() => {})
        }
      }
    } finally {
      filter.dispose()
      this.#looking = false
    }
  }

  async #pictures(filter: PageFilter, page: number) {
    try {
      return await filter.ask<Box[]>({ kind: 'pictures', bitmap: await renderForOcr(this.pdf, page, PICTURE_SIDE) })
    } catch {
      return []
    }
  }

  /** El usuario comparó la página con la foto y la da por buena. */
  approve(page: number) {
    const record = this.pages.get(page)
    if (record && !record.reviewed) void this.#store({ ...record, reviewed: true })
  }

  async #store(record: PageRecord) {
    this.pages.set(record.page, record)
    this.dataVersion++
    this.#transient.delete(record.page)
    this.#emit()
    try {
      await savePage(record)
      tell({ id: this.doc.id, kind: 'page', page: record.page })
    } catch {
      this.#warnStorage()
      this.#emit()
    }
  }

  /**
   * En una foto, la capa de texto es el OCR del escáner, a menudo con errores: se
   * ignora. En las demás páginas se acepta si cubre lo que se ve.
   */
  async #nativeMissing(filter: PageFilter, page: number, lines: Line[]) {
    try {
      if ((await inspectScan(this.pdf, page)).scan) return 1
      return await filter.missing(await renderForOcr(this.pdf, page, 1200), lines)
    } catch {
      return 0
    }
  }

  pause() {
    this.#cancel?.()
  }

  close() {
    this.#closed = true
    this.#stopListening()
    clearInterval(this.#watch)
    this.pause()
    this.#listeners.clear()
    void closePdf(this.pdf)
  }

  async run({ from, to, redo, forceOcr, outdatedOnly }: RunOptions) {
    if (this.progress || this.#starting) return
    this.#starting = true
    const release = await reserve(this.doc.id)
    this.#starting = false
    if (!release) return this.#checkElsewhere()
    if (this.#closed) return void release()
    let active = true
    const cancelled = new Promise<never>((_, reject) => {
      this.#cancel = () => {
        active = false
        reject(new Cancelled())
      }
    })
    cancelled.catch(() => {})
    const lanes = new Set<OcrLane>()
    const filter = new PageFilter()
    const allowSleep = keepAwake()
    const targets: number[] = []
    for (let page = from; page <= to; page++) {
      const known = this.pages.get(page)
      if (outdatedOnly && !known) continue
      if (this.needsWork(page) || redo || (forceOcr && known?.source === 'native')) targets.push(page)
    }
    this.notice = null
    const progress: Progress = {
      phase: 'inspect', total: targets.length, done: 0, ocrTotal: 0, ocrDone: 0, ocrElapsed: 0,
    }
    this.progress = progress
    tell({ id: this.doc.id, kind: 'reading' })
    targets.forEach((page) => this.#transient.set(page, 'queued'))
    this.#emit()

    try {
      // Primera pasada: rescata el texto incrustado y averigua cuánto OCR hará falta.
      const queue: number[] = []
      for (const page of targets) {
        if (!forceOcr) {
          const lines = await Promise.race([readNativeLines(this.pdf, page).catch(() => []), cancelled])
          const missing = hasUsableText(lines)
            ? await Promise.race([this.#nativeMissing(filter, page, lines), cancelled])
            : 1
          if (missing <= MISSING_LIMIT) {
            const pictures = await Promise.race([this.#pictures(filter, page), cancelled])
            progress.done++
            await this.#store({ docId: this.doc.id, page, source: 'native', lines, confidence: null, reader: READER_VERSION, pictures, edited: null })
            if (!active) throw new Cancelled()
            continue
          }
        }
        queue.push(page)
      }

      if (queue.length && !navigator.onLine && !(await canReadOffline(this.doc.language))) {
        this.notice = t('Falta descargar el lector. Conéctate a internet una vez y después podrás leer sin conexión.', 'The reader still needs to be downloaded. Connect to the internet once and then you can read offline.')
        return
      }

      Object.assign(progress, { phase: 'ocr', ocrTotal: queue.length })
      let lastDone = Date.now()
      const pageDone = () => {
        progress.ocrElapsed += Math.min(60_000, Date.now() - lastDone)
        lastDone = Date.now()
        progress.done++
        progress.ocrDone++
      }
      this.#emit()
      const { language } = this.doc
      let failuresInARow = 0

      const work = async () => {
        let lane = new OcrLane(language)
        lanes.add(lane)
        for (let page = queue.shift(); page !== undefined; page = queue.shift()) {
          this.#transient.set(page, 'working')
          this.#emit()
          try {
            const bitmap = await Promise.race([renderForOcr(this.pdf, page), cancelled])
            const result = await Promise.race([lane.recognize(bitmap), cancelled])
            const pictures = await Promise.race([lane.pictures(await renderForOcr(this.pdf, page, PICTURE_SIDE)), cancelled])
            failuresInARow = 0
            pageDone()
            await this.#store({ docId: this.doc.id, page, source: 'ocr', reader: READER_VERSION, edited: null, pictures, ...result })
          } catch (error) {
            if (error instanceof Cancelled) throw error
            console.error(`Página ${page}:`, error)
            this.#transient.set(page, 'error')
            pageDone()
            if (++failuresInARow >= 4) throw new Error(t('El motor de OCR falló en varias páginas seguidas.', 'The OCR engine failed on several pages in a row.'), { cause: error })
            // El worker pudo quedar inutilizado: se sustituye por uno nuevo.
            lane.dispose()
            lanes.delete(lane)
            lane = new OcrLane(language)
            lanes.add(lane)
            this.#emit()
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(laneCount(), queue.length) }, work))
    } catch (error) {
      active = false
      this.#cancel?.()
      if (!(error instanceof Cancelled))
        this.notice = `${error instanceof Error ? error.message : error} ${t('Recarga la página e inténtalo de nuevo.', 'Reload the page and try again.')}`
    } finally {
      allowSleep()
      filter.dispose()
      lanes.forEach((lane) => lane.dispose())
      for (const [page, state] of this.#transient) if (state !== 'error') this.#transient.delete(page)
      await release()
      tell({ id: this.doc.id, kind: 'reading' })
      this.progress = null
      this.#cancel = null
      this.#emit()
      if (!this.#closed) void this.#lookForPictures()
    }
  }
}

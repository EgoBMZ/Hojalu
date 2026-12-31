import type { DocRecord, PageRecord } from './types'

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

let connection: Promise<IDBDatabase> | undefined

function open() {
  connection ??= new Promise((resolve, reject) => {
    // Conserva el nombre inicial del proyecto: cambiarlo haría desaparecer los libros guardados.
    const request = indexedDB.open('extractor-libros', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('docs', { keyPath: 'id' })
      request.result.createObjectStore('pages', { keyPath: ['docId', 'page'] })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return connection
}

const pagesOf = (docId: string) => IDBKeyRange.bound([docId, 0], [docId, Infinity])

/** Escribe y espera a que la transacción quede confirmada en disco. */
async function write(stores: string[], action: (tx: IDBTransaction) => void) {
  const tx = (await open()).transaction(stores, 'readwrite')
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () => reject(tx.error)
  })
  action(tx)
  return finished
}

export async function listDocs(): Promise<(DocRecord & { donePages: number })[]> {
  const tx = (await open()).transaction(['docs', 'pages'])
  const docs = await done<DocRecord[]>(tx.objectStore('docs').getAll())
  const counts = await Promise.all(docs.map((doc) => done(tx.objectStore('pages').count(pagesOf(doc.id)))))
  return docs.map((doc, i) => ({ ...doc, donePages: counts[i] })).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getDoc(id: string): Promise<DocRecord | undefined> {
  let doc: DocRecord | undefined
  // Safari puede dar un archivo que aún no se deja leer si la página se recargó mientras
  // se guardaba: se trae entero a la memoria y, si falla, se vuelve a pedir.
  for (const wait of [0, 100, 300, 800, 1500]) {
    await new Promise((resolve) => setTimeout(resolve, wait))
    doc = await done<DocRecord | undefined>((await open()).transaction('docs').objectStore('docs').get(id))
    if (!doc?.file) return doc
    try {
      return { ...doc, file: new Blob([await doc.file.arrayBuffer()], { type: doc.file.type }) }
    } catch {
      // Se intenta otra vez.
    }
  }
  // El texto sí está: basta con volver a elegir el PDF.
  return doc && { ...doc, file: undefined }
}

export async function getPages(docId: string): Promise<PageRecord[]> {
  return done((await open()).transaction('pages').objectStore('pages').getAll(pagesOf(docId)))
}

export async function getPage(docId: string, page: number): Promise<PageRecord | undefined> {
  return done((await open()).transaction('pages').objectStore('pages').get([docId, page]))
}

export async function saveDoc(doc: DocRecord) {
  try {
    await write(['docs'], (tx) => tx.objectStore('docs').put(doc))
  } catch (error) {
    if (!doc.file) throw error
    // El PDF no cabe: se guarda solo el progreso.
    const { file: _file, ...rest } = doc
    await write(['docs'], (tx) => tx.objectStore('docs').put(rest))
  }
}

export const savePage = (page: PageRecord) => write(['pages'], (tx) => tx.objectStore('pages').put(page))

export const deleteDoc = (id: string) =>
  write(['docs', 'pages'], (tx) => {
    tx.objectStore('docs').delete(id)
    tx.objectStore('pages').delete(pagesOf(id))
  })

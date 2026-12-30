import Face from './Face'

const LINES = [88, 97, 94, 98, 91, 60, 90, 96, 93, 97, 52]

/** La hoja: el marcador recorre sus líneas y luego pasa el haz del escáner. */
export default function Paper({ lines = 11, read = 6 }: { lines?: number; read?: number }) {
  return (
    <div className="paper" aria-hidden="true">
      <Face />
      {LINES.slice(0, lines).map((width, i) => (
        <i key={i} className={i < read ? 'read' : ''} style={{ width: `${width}%`, '--i': i } as React.CSSProperties} />
      ))}
      <span className="beam" />
    </div>
  )
}

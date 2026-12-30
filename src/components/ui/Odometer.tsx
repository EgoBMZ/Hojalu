/** Número cuyas cifras ruedan como un cuentakilómetros. Solo mueve `transform`. */
export default function Odometer({ value, digits = 1 }: { value: number; digits?: number }) {
  const text = String(value).padStart(digits, '0')
  return (
    <span className="odometer" role="img" aria-label={String(value)}>
      {[...text].map((digit, i) => (
        // La clave cuenta desde la derecha: las unidades siguen siendo la misma columna al crecer.
        <span key={text.length - i} aria-hidden="true">
          <span style={{ transform: `translateY(${-Number(digit) * 10}%)` }}>
            {'0123456789'.split('').map((n) => (
              <b key={n}>{n}</b>
            ))}
          </span>
        </span>
      ))}
    </span>
  )
}

/** La cara de los personajes: parpadea y mira hacia donde se le diga. */
export default function Face({ mood = 'happy' }: { mood?: 'happy' | 'busy' | 'sleep' }) {
  return (
    <svg className={`face ${mood}`} viewBox="0 0 60 34" aria-hidden="true">
      {mood === 'sleep' ? (
        <path d="M6 12q6 6 12 0M42 12q6 6 12 0" />
      ) : (
        <g className="eyes">
          <circle cx="12" cy="11" r="4.5" />
          <circle cx="48" cy="11" r="4.5" />
        </g>
      )}
      <path d={mood === 'busy' ? 'M26 25h8' : 'M21 21q9 10 18 0'} />
    </svg>
  )
}

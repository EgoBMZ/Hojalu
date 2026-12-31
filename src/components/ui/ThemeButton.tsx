import { t } from '../../lib/i18n'
import { setTheme, useTheme } from '../../lib/theme'
import Press from './Press'

/** El sol se convierte en luna: el disco crece y otro lo muerde. */
export default function ThemeButton({ className = '' }: { className?: string }) {
  const dark = useTheme() === 'dark'
  return (
    <Press
      look="clear"
      className={`theme-button ${className}`}
      aria-label={dark ? t('Usar modo claro', 'Use light mode') : t('Usar modo oscuro', 'Use dark mode')}
      onClick={(e) => setTheme(dark ? 'light' : 'dark', e.currentTarget.getBoundingClientRect())}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <mask id="moon-bite">
          <rect width="24" height="24" fill="#fff" />
          <circle className="bite" cx="16.5" cy="8.5" r="7" fill="#000" />
        </mask>
        <circle className="disc" cx="12" cy="12" r="9" mask="url(#moon-bite)" />
        <g className="sunrays">
          {Array.from({ length: 8 }, (_, i) => <path key={i} d="M12 1.6v2.6" transform={`rotate(${i * 45} 12 12)`} />)}
        </g>
      </svg>
    </Press>
  )
}

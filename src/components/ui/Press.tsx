import { m, type HTMLMotionProps } from 'framer-motion'
import { SPRING_TACTILE } from '../../lib/motion'

type Props = HTMLMotionProps<'button'> & { look?: 'ink' | 'marker' | 'soft' | 'clear' | 'round' }

/** Botón que cede al tocarlo, con el mismo muelle en toda la web. */
export default function Press({ look = 'ink', className = '', type = 'button', ...props }: Props) {
  return (
    <m.button
      type={type}
      className={`press ${look} ${className}`}
      whileTap={{ scale: look === 'round' ? 0.88 : 0.95 }}
      transition={SPRING_TACTILE}
      {...props}
    />
  )
}

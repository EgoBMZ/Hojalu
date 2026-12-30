export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const

export const SPRING_TACTILE = { type: 'spring' as const, stiffness: 380, damping: 26, mass: 0.8 }
export const SPRING_SOFT = { type: 'spring' as const, stiffness: 180, damping: 22 }
/** Para hojas que suben desde abajo: rápida y sin rebote que enseñe el borde. */
export const SPRING_SHEET = { type: 'spring' as const, stiffness: 420, damping: 42 }

export const VIEWPORT_ONCE = { once: true, amount: 0.25 as const }

/** Entrada escalonada de un grupo. */
export const group = { hidden: {}, shown: { transition: { staggerChildren: 0.08 } } }
export const rise = {
  hidden: { opacity: 0, y: 20 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_EDITORIAL } },
}

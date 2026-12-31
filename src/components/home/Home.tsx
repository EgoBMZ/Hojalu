import { useEffect, useState } from 'react'
import { listDocs } from '../../lib/db'
import type { Language } from '../../lib/types'
import BackToTop from '../ui/BackToTop'
import Faq from './Faq'
import Footer from './Footer'
import Header from './Header'
import Hero from './Hero'
import HowItWorks from './HowItWorks'
import Install from './Install'
import OpenSource from './OpenSource'
import SavedBooks, { type SavedDoc } from './SavedBooks'

interface Props {
  onPick(): void
  onOpen(file: Blob, name: string, language: Language): void
  onProblem(message: string): void
  opening: string | null
  problem: string | null
  dragging: boolean
}

export default function Home({ onPick, onOpen, onProblem, opening, problem, dragging }: Props) {
  // La lista va arriba del todo, así que se espera a conocerla para que nada salte.
  const [docs, setDocs] = useState<SavedDoc[] | null>(null)
  useEffect(() => {
    const giveUp = setTimeout(() => setDocs((known) => known ?? []), 1000)
    listDocs().then(setDocs, () => setDocs([]))
    return () => clearTimeout(giveUp)
  }, [])
  if (!docs) return null
  return (
    <>
      <Header onPick={onPick} />
      <main>
        <SavedBooks docs={docs} busy={!!opening} onOpen={onOpen} onProblem={onProblem} />
        <Hero onPick={onPick} opening={opening} problem={problem} dragging={dragging} />
        <Install />
        <HowItWorks />
        <Faq />
        <OpenSource />
      </main>
      <Footer />
      <BackToTop />
    </>
  )
}

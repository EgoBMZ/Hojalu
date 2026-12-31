import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/outfit/index.css'
import '@fontsource-variable/literata/index.css'
import './styles/base.css'
import './styles/home.css'
import './styles/book.css'
import App from './App.tsx'
import { describePage } from './lib/i18n'
import { startOffline } from './lib/offline'

describePage()
void startOffline()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

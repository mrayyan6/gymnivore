import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@/ui/theme.css'
import App from '@/App'
import { AccountProvider } from '@/lib/account'

document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AccountProvider><App /></AccountProvider></BrowserRouter></StrictMode>,
)

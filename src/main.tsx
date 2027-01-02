import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import { SessionProvider } from './lib/session'
import { LangProvider, applyLang, readLang } from './i18n'
import './styles/tokens.css'
import './styles/global.css'
import './styles/brand.css'
import './styles/admin.css'
import './styles/studio.css'
import './styles/theme.css'

// Published under /Idea/ on GitHub Pages: BASE_URL is '/' in dev and '/Idea/' in the build,
// so the router gets no basename in dev and /Idea in production.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

// The session sits above the router's pages but inside the router, because the
// dashboard guard navigates and reads the current location.
// اللغة والاتجاه قبل أول رسم: مفيش وميض بالاتجاه الغلط عند التحميل.
applyLang(readLang())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}><SessionProvider><LangProvider><App /></LangProvider></SessionProvider></BrowserRouter>
  </React.StrictMode>,
)

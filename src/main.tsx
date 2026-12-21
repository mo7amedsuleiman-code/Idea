import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import './styles/tokens.css'
import './styles/global.css'
import './styles/brand.css'

// Published under /Idea/ on GitHub Pages: BASE_URL is '/' in dev and '/Idea/' in the build,
// so the router gets no basename in dev and /Idea in production.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}><App /></BrowserRouter>
  </React.StrictMode>,
)

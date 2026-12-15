import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect, isBar } from './state'
import './base.css'
import './focus.css'
import './pages.css'

if (isBar) document.body.className = 'bar'
connect()
createRoot(document.getElementById('root')!).render(<App />)

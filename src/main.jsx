import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import './styles.css'
import App from './App.jsx'
import { sheetUrl } from './config.js'

// The background worker keeps a copy of the app, so it opens with no signal. It's the same one that shows notifications.
if ('serviceWorker' in navigator && sheetUrl && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js?api=' + encodeURIComponent(sheetUrl)).catch(() => {})

createRoot(document.getElementById('root')).render(<App />)

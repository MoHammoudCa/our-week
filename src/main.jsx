import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import './styles.css'
import { sheetUrl } from './config.js'
import { bringBack } from './lib/safe.js'

// The background worker keeps a copy of the app, so it opens with no signal. It's the same one that shows notifications.
if ('serviceWorker' in navigator && sheetUrl && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js?api=' + encodeURIComponent(sheetUrl)).catch(() => {})

// the app reads what is kept as soon as it loads, so that has to be back first
bringBack().then(() => import('./App.jsx')).then(({ default: App }) => createRoot(document.getElementById('root')).render(<App />))

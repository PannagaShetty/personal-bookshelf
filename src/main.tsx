import '@fontsource-variable/familjen-grotesk'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import './styles.css'

// A new version loads the next time the app is put away on the shelf, never in the middle of a form.
registerSW({
  immediate: true,
  onNeedReload() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && !location.hash) location.reload()
    })
  },
})
createRoot(document.getElementById('root')!).render(<App />)

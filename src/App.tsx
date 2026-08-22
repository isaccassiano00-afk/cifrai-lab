import { useEffect, useState } from 'react'
import { AppHeader } from './components/AppHeader'
import { usePwaInstall } from './hooks/usePwaInstall'
import { HomePage } from './pages/HomePage'
import { LabPage } from './pages/LabPage'
import { MelodiesPage } from './pages/MelodiesPage'

export type Route = '/' | '/lab' | '/melodies'

function currentRoute(): Route {
  if (window.location.pathname === '/lab') return '/lab'
  if (window.location.pathname === '/melodies') return '/melodies'
  return '/'
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute)
  const pwa = usePwaInstall()

  useEffect(() => {
    const onPopState = () => setRoute(currentRoute())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = (path: Route) => {
    if (path !== route) window.history.pushState({}, '', path)
    setRoute(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="app-shell">
      <AppHeader route={route} onNavigate={navigate} onInstall={() => void pwa.install()} showInstall={pwa.canInstall} />
      {route === '/lab' ? <LabPage /> : route === '/melodies' ? <MelodiesPage /> : <HomePage />}
      <footer>
        <span>CifrAI Lab · codinome de desenvolvimento</span>
        <span>Fases 1–2 · processamento local</span>
      </footer>
      {pwa.showIosHelp && (
        <div className="modal-backdrop" role="presentation" onClick={() => pwa.setShowIosHelp(false)}>
          <section className="install-modal" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" aria-label="Fechar" onClick={() => pwa.setShowIosHelp(false)}>×</button>
            <p className="eyebrow">Instalação</p>
            <h2 id="install-title">Adicionar à tela inicial</h2>
            <p>No iPhone ou iPad: abra o menu Compartilhar e escolha “Adicionar à Tela de Início”. No Chrome para Android, abra o menu e escolha “Instalar app”.</p>
            <p className="install-warning">O microfone requer que a aplicação seja servida por HTTPS, inclusive quando acessada pelo celular na rede local.</p>
          </section>
        </div>
      )}
    </div>
  )
}

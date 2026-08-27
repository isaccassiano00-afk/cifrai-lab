import { useEffect, useState } from 'react'
import { AppHeader } from './components/AppHeader'
import { usePwaInstall } from './hooks/usePwaInstall'
import { HomePage } from './pages/HomePage'
import { LabPage } from './pages/LabPage'
import { MelodiesPage } from './pages/MelodiesPage'
import { ProductHomePage } from './pages/ProductHomePage'
import { ListenPage } from './pages/ListenPage'
import { LibraryPage } from './pages/LibraryPage'
import { AdminLibraryPage } from './pages/AdminLibraryPage'
import { LivePage } from './pages/LivePage'
import { ReharmonizePage } from './pages/ReharmonizePage'
import { DecipherPage } from './pages/DecipherPage'
import { appConfig } from './config/appConfig'

export type Route = '/' | '/decipher' | '/listen' | '/library' | '/admin/library' | '/live' | '/reharmonize' | '/analysis' | '/lab' | '/melodies'

function currentRoute(): Route {
  const known: Route[] = ['/', '/decipher', '/listen', '/library', '/admin/library', '/live', '/reharmonize', '/analysis', '/lab', '/melodies']
  if (known.includes(window.location.pathname as Route)) return window.location.pathname as Route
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

  useEffect(() => { document.title = `${appConfig.name} — assistente musical experimental` }, [])

  const navigate = (path: string) => {
    const destination = new URL(path, window.location.origin)
    if (`${destination.pathname}${destination.search}` !== `${window.location.pathname}${window.location.search}`) window.history.pushState({}, '', `${destination.pathname}${destination.search}`)
    setRoute(currentRoute())
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const page = route === '/' ? <ProductHomePage onNavigate={navigate} />
    : route === '/decipher' ? <DecipherPage />
      : route === '/listen' ? <ListenPage onNavigate={navigate} />
      : route === '/library' ? <LibraryPage onNavigate={navigate} />
        : route === '/admin/library' ? <AdminLibraryPage onNavigate={navigate} />
          : route === '/live' ? <LivePage onNavigate={navigate} />
            : route === '/reharmonize' ? <ReharmonizePage />
              : route === '/analysis' ? <HomePage />
                : route === '/lab' ? <LabPage />
                  : <MelodiesPage />

  return (
    <div className="app-shell">
      <AppHeader route={route} onNavigate={navigate} onInstall={() => void pwa.install()} showInstall={pwa.canInstall} />
      {page}
      <footer>
        <span>{appConfig.name} · nome interno configurável</span>
        <span>Produto experimental · áudio local</span>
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

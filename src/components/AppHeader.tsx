import type { Route } from '../App'

interface AppHeaderProps {
  route: Route
  onNavigate: (path: Route) => void
  onInstall: () => void
  showInstall: boolean
}

export function AppHeader({ route, onNavigate, onInstall, showInstall }: AppHeaderProps) {
  return (
    <header className="app-header">
      <button className="wordmark" onClick={() => onNavigate('/')} aria-label="Ir para análise ao vivo">
        <span className="wordmark-mark" aria-hidden="true"><i /><i /><i /></span>
        <span><strong>CifrAI</strong> Lab <small>codinome</small></span>
      </button>
      <nav aria-label="Navegação principal">
        <button className={route === '/' ? 'nav-active' : ''} onClick={() => onNavigate('/')}>Fase 1 — Análise</button>
        <button className={route === '/lab' ? 'nav-active' : ''} onClick={() => onNavigate('/lab')}>Laboratório</button>
        <button className={route === '/melodies' ? 'nav-active' : ''} onClick={() => onNavigate('/melodies')}>Fase 2 — Melodias</button>
        {showInstall && <button className="install-link" onClick={onInstall}>Instalar</button>}
      </nav>
    </header>
  )
}

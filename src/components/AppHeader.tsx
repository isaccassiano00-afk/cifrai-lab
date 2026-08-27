import type { Route } from '../App'
import { appConfig } from '../config/appConfig'

interface AppHeaderProps {
  route: Route
  onNavigate: (path: string) => void
  onInstall: () => void
  showInstall: boolean
}

export function AppHeader({ route, onNavigate, onInstall, showInstall }: AppHeaderProps) {
  return (
    <header className="app-header">
      <button className="wordmark" onClick={() => onNavigate('/')} aria-label="Ir para análise ao vivo">
        <span className="wordmark-mark" aria-hidden="true"><i /><i /><i /></span>
        <span><strong>{appConfig.name}</strong> <small>experimental</small></span>
      </button>
      <nav aria-label="Navegação principal">
        <button className={route === '/' ? 'nav-active' : ''} onClick={() => onNavigate('/')}>Início</button>
        <button className={route === '/decipher' ? 'nav-active' : ''} onClick={() => onNavigate('/decipher')}>Decifrar</button>
        <button className={route === '/listen' ? 'nav-active' : ''} onClick={() => onNavigate('/listen')}>Ouvir</button>
        <button className={route === '/library' ? 'nav-active' : ''} onClick={() => onNavigate('/library')}>Biblioteca</button>
        <button className={route === '/admin/library' ? 'nav-active' : ''} onClick={() => onNavigate('/admin/library')}>Admin</button>
        <button className={route === '/lab' || route === '/analysis' || route === '/melodies' ? 'nav-active' : ''} onClick={() => onNavigate('/lab')}>Laboratório</button>
        {showInstall && <button className="install-link" onClick={onInstall}>Instalar</button>}
      </nav>
    </header>
  )
}

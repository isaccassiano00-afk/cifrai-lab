import { appConfig } from '../config/appConfig'

export function ProductHomePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <main>
      <section className="product-hero">
        <span className="phase-badge">Produto experimental · processamento local</span>
        <h1>{appConfig.name}<br /><em>ouça, reconheça, acompanhe.</em></h1>
        <p>Cadastre música própria, cante em outro tom e teste reconhecimento, cifra transposta, acompanhamento ao vivo e rearmonização simbólica.</p>
        <button className="primary-cta" onClick={() => onNavigate('/listen')}>OUVIR</button>
        <p className="reliability-note">O sistema prefere declarar incerteza a inventar uma música ou acorde.</p>
      </section>
      <section className="product-actions" aria-label="Áreas do produto">
        <button className="product-action" onClick={() => onNavigate('/listen')}><span>01</span><strong>Ouvir</strong><small>Reconhecimento progressivo e tom executado</small></button>
        <button className="product-action" onClick={() => onNavigate('/library')}><span>02</span><strong>Biblioteca</strong><small>Músicas, versões, cifra e conteúdo offline</small></button>
        <button className="product-action" onClick={() => onNavigate('/reharmonize')}><span>03</span><strong>Rearmonizar</strong><small>Alternativas validadas pela melodia</small></button>
        <button className="product-action" onClick={() => onNavigate('/lab')}><span>04</span><strong>Laboratório</strong><small>Pitch, eventos, matching e diagnósticos</small></button>
      </section>
      <section className="architecture-strip panel">
        <p className="eyebrow">Pipeline ativo</p>
        <div><span>Áudio local</span><i>→</i><span>Eventos</span><i>→</i><span>Fingerprint</span><i>→</i><span>Matching</span><i>→</i><span>Live</span><i>→</i><span>Harmonia</span></div>
      </section>
    </main>
  )
}

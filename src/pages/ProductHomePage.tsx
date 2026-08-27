import { appConfig } from '../config/appConfig'

export function ProductHomePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <main>
      <section className="product-hero">
        <span className="phase-badge">Produto experimental · processamento local</span>
        <h1>{appConfig.name}<br /><em>ouça, reconheça, acompanhe.</em></h1>
        <p>Ouça uma música completa e transforme o áudio em tonalidade, pulso, progressão e mapa harmônico editável — com processamento local.</p>
        <button className="primary-cta" onClick={() => onNavigate('/decipher')}>DECIFRAR MÚSICA</button>
        <p className="reliability-note">O sistema prefere declarar incerteza a inventar uma música ou acorde.</p>
      </section>
      <section className="product-actions" aria-label="Áreas do produto">
        <button className="product-action" onClick={() => onNavigate('/decipher')}><span>01</span><strong>Decifrar</strong><small>Acordes polifônicos, tonalidade, BPM e estrutura</small></button>
        <button className="product-action" onClick={() => onNavigate('/listen')}><span>02</span><strong>Ouvir/cantar</strong><small>Modo monofônico YIN preservado</small></button>
        <button className="product-action" onClick={() => onNavigate('/library')}><span>03</span><strong>Biblioteca</strong><small>Músicas, versões, cifra e conteúdo offline</small></button>
        <button className="product-action" onClick={() => onNavigate('/lab')}><span>04</span><strong>Laboratório</strong><small>Pitch, harmonia e diagnósticos técnicos</small></button>
      </section>
      <section className="architecture-strip panel">
        <p className="eyebrow">Pipeline ativo</p>
        <div><span>Áudio local</span><i>→</i><span>STFT</span><i>→</i><span>Chroma / HPCP</span><i>→</i><span>Acordes</span><i>→</i><span>Contexto tonal</span><i>→</i><span>Mapa editável</span></div>
      </section>
    </main>
  )
}

# Limitações de áudio móvel

Documento verificado em 21 de agosto de 2026. A compatibilidade deve ser confirmada nos aparelhos-alvo; esta lista não substitui testes físicos.

## Contexto seguro e permissão

`navigator.mediaDevices.getUserMedia` é definido como API de contexto seguro. HTTPS é obrigatório em um IP da rede; a exceção de desenvolvimento é `localhost` no próprio aparelho. A permissão pertence ao navegador/sistema e pode ser negada, revogada ou não responder imediatamente. Fonte: [W3C — Media Capture and Streams, `getUserMedia`](https://w3c.github.io/mediacapture-main/#dom-mediadevices-getusermedia).

O protótipo verifica `window.isSecureContext`, solicita apenas áudio e apresenta erros de permissão, ausência e dispositivo ocupado sem simular sucesso.

## Gesto e sessão de áudio no iOS

A Apple documenta que Web Audio no iOS deve começar a partir de ação explícita. O botão do protótipo cria e retoma o `AudioContext` antes de conectar o microfone. Fonte: [Apple — Playing Sounds with the Web Audio API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/PlayingandSynthesizingSounds/PlayingandSynthesizingSounds.html).

Chamadas, Siri, outra captura, bloqueio de tela, background e troca de rota podem suspender ou interromper a sessão. O comportamento varia por versão e precisa entrar no protocolo. A página expõe o estado real do `AudioContext`, mas a Fase 1 ainda não implementa recuperação automática de todas as interrupções.

## AudioWorklet

O WebKit anunciou AudioWorklet não prefixado no Safari 14.1. Dispositivos muito antigos não são alvo confiável desta implementação; não existe fallback por `ScriptProcessorNode`, que é obsoleto e mascararia a matriz real. Fonte: [WebKit — Safari 14.1, Web Audio API](https://webkit.org/blog/11648/new-webkit-features-in-safari-14-1/).

O quantum padrão observado pelo modelo do Web Audio é 128 samples, mas a janela analítica é maior. O navegador pode escolher sample rate e buffers internos; constraints são pedidos ideais, não garantias.

## Processamento do microfone

O app pede `echoCancellation`, `noiseSuppression` e `autoGainControl` desativados. Navegadores e hardware podem ignorar ou adaptar essas constraints. AGC, beamforming e redução de ruído podem alterar amplitude, harmônicos e cents. Por isso o JSON registra ambiente e o diagnóstico registra os valores que a plataforma expõe, sem afirmar áudio “raw”.

Bluetooth, fones e seleção de entrada exigem teste separado. Há relatos/bugs WebKit sobre a rota selecionada não coincidir sempre com a esperada; a aplicação não oferece seleção manual nesta fase. Referência para acompanhamento: [WebKit Bug 282939](https://bugs.webkit.org/show_bug.cgi?id=282939).

## Instalação no iPhone/iPad

No iOS/iPadOS, a instalação ocorre pelo menu Compartilhar → Adicionar à Tela de Início; não há o mesmo prompt de instalação do Chrome. Manifesto com `display: standalone` cria a experiência de Home Screen app, e `apple-touch-icon` tem precedência sobre o ícone do manifesto quando ambos existem. Fontes: [WebKit — Web Apps no iOS/iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) e [WebKit — Safari 15.4](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/).

Cada instalação pode ter armazenamento isolado. IndexedDB e o cache podem ser apagados pelo usuário ou pela política do sistema; exportar o JSON é necessário para resultados de pesquisa duráveis.

## PWA offline

O service worker guarda o shell, detector e worklet. “Offline” significa que a UI e o motor podem abrir sem servidor depois de cacheados; não garante que o sistema preserve uma permissão nem que mantenha processamento em background.

## Codec de laboratório

WAV PCM é o formato de referência. `decodeAudioData` aceita somente codecs suportados pelo navegador instalado. MP3 é amplamente suportado em Safari, mas um arquivo malformado, variante incomum ou falta de memória pode falhar. O laboratório informa falha real e não substitui dados.

## O que só um aparelho pode responder

- latência acústica ponta a ponta;
- comportamento da entrada real e do processamento automático;
- thermal throttling e bateria em sessões longas;
- suspensão/retorno no modo instalado;
- compatibilidade com Bluetooth e mudanças de rota;
- impacto de reverberação e mix polifônico.

Consequentemente, este repositório não declara iPhone/Android “validados”; declara apenas uma implementação pronta para o protocolo.

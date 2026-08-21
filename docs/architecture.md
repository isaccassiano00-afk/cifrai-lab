# Arquitetura da Fase 1

## Princípios

1. O áudio nunca sai do dispositivo.
2. Captura, detecção, estabilização, representação musical e UI são camadas separadas.
3. Resultados guardam MIDI e timing para permitir futuramente comparação transposition-invariant.
4. Métricas vêm do runtime; valores indisponíveis aparecem como “não exposta”.
5. Algoritmos devem ser substituíveis sem reescrever React.

## Fluxo ao vivo

```text
getUserMedia (gesto explícito)
  → MediaStreamAudioSourceNode
  → AudioWorklet (ring buffer / frames sobrepostos)
  → PitchDetector (YIN)
  → gate + confiança + mediana + histerese
  → MelodyTracker (eventos com duração)
  → pitch-class histogram + key profiles
  → snapshot limitado a ~30 Hz
  → React
```

O `AudioWorklet` não decide notas. Ele só mantém a captura fora da thread principal e entrega janelas ordenadas. Isso preserva a possibilidade de mover o detector para worklet ou WASM depois de medir gargalos.

## Diretórios

- `src/audio/`: interface do detector, YIN, estabilização, engine ao vivo, loader/worklet empacotado, análise offline e gate.
- `src/music/`: conversões musicais, eventos melódicos, pitch classes e tonalidade.
- `src/components/`: visualização sem conhecimento da captura.
- `src/hooks/`: integração controlada do engine com React e instalação PWA.
- `src/pages/`: experiência ao vivo e laboratório.
- `src/storage/`: persistência local de sessões em IndexedDB.
- `src/types/`: contratos compartilhados e formato exportado.
- `src/utils/`: funções de borda, como download JSON.
- `public/`: somente ícones temporários; o worklet pertence ao grafo de assets do Vite.

## Contratos substituíveis

`PitchDetector.detect(buffer, sampleRate, timestamp)` recebe PCM normalizado e retorna frequência, confiança, RMS, timestamp e tempo de processamento. Uma implementação MPM, autocorrelação otimizada ou WASM pode substituir YIN no construtor de `AudioAnalysisEngine` e em `analyzeSamples`.

`MelodyNote` preserva:

- timestamp inicial;
- MIDI absoluto e nome legível;
- oitava;
- frequência e cents médios;
- duração;
- confiança média.

As funções `intervalSequence` e `pitchContour` demonstram que os eventos preservam a informação necessária para uma Fase 2 transposition-invariant, sem implementar reconhecimento agora.

## Estado e persistência

O engine mantém apenas o estado da sessão em memória. Ao encerrar um teste, a página cria um `TestSession`, salva em IndexedDB e permite exportar o mesmo objeto em JSON. Nenhum PCM nem áudio comprimido é persistido.

## PWA

`vite-plugin-pwa` gera manifesto e service worker com precache do shell. O worklet é importado com `?url&no-inline`, incorporado ao grafo do Vite e emitido com nome versionado em produção. `no-inline` impede um `data:` URL e preserva uma resposta HTTP auditável; o service worker armazena esse asset junto com o shell. A análise ao vivo continua dependendo de uma permissão de microfone válida e de contexto seguro.

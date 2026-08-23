# Testes e benchmark v2

## Automação

- `npm test`: toda a suíte;
- `npm run test:audio`: Fase 1;
- `npm run test:melody`: representação/DTW;
- `npm run test:product`: biblioteca, fingerprint, transposição, Live, acordes e guard;
- `npm run benchmark`: áudio, matching e pipeline integrado.

O benchmark integrado separa buffer nominal, pitch, estabilização, segmentação, fingerprint, DTW, busca em 100 músicas e Live. Valores de CPU variam; regressões funcionais são gates rígidos, tempos são comparados no mesmo hardware.

As sessões de Ouvir e Live registram anonimamente no IndexedDB tempos e scores disponíveis. A biblioteca exporta essas métricas em JSON. `liveMeanError` permanece `null` até uma sessão possuir ground truth anotado; não se fabrica precisão sem referência.

## Protocolo real

Cadastre 5–10 músicas próprias e anote ground truth de música, tom, posição e acorde. Teste outro cantor/tom/andamento, nota sustentada, pausa, retomada, salto e repetição. Exporte métricas locais. Não promova Live ou rearmonização a estável sem distribuição de erro, falso positivo e avaliação musical independente.

## Latência

`audioBufferLatencyMs` é janela analítica, não latência acústica. Pitch mede CPU/frame. Estabilização é orçamento mínimo derivado dos frames de confirmação. Matcher e Live medem apenas CPU. UI e hardware precisam de instrumento/aparelho real.

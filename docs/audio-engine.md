# Motor de áudio

## Escolha inicial: YIN

| Abordagem | Precisão em voz monofônica | CPU/latência web | Risco inicial | Decisão |
|---|---:|---:|---:|---|
| Autocorrelação simples | média; erros de oitava comuns | baixa–média | baixo | boa baseline futura |
| YIN / CMNDF | boa; reduz erros de oitava | média | baixo | **selecionado** |
| McLeod Pitch Method | boa, especialmente com limiar bem calibrado | média | médio | candidato A/B |
| Essentia.js/WASM | amplo catálogo MIR | custo de bundle/startup e integração | médio–alto | adiado para chroma/MIR |

O objetivo atual é F0 vocal monofônico. YIN oferece um vale de diferença normalizada, confiança derivada de periodicidade e implementação auditável em TypeScript. Carregar Essentia apenas para F0 não produz ganho demonstrado nesta etapa. Essa decisão deve ser revisada com o corpus do protocolo, e não por preferência teórica.

## Carregamento do AudioWorklet

O processor é autocontido em `src/audio/worklets/pitchFrameProcessor.worklet.js` e não contém imports. `workletLoader.ts` importa esse arquivo com `?url&no-inline`: em desenvolvimento o Vite serve o módulo diretamente; no build ele emite um asset JavaScript com hash e reescreve a URL conforme o `base` configurado. O `no-inline` evita `data:` URL e permite validar status e MIME antes de `addModule`.

Antes de `addModule`, o loader faz uma requisição de diagnóstico e exige HTTP 2xx, MIME JavaScript e conteúdo que não pareça fallback HTML. Depois confirma três estágios independentes: `addModule`, mensagem `ready` do construtor registrado e primeiro frame. Falhas registram URL solicitada/final, status, MIME, mensagem, stack, nome do processor e estado do `AudioContext`.

## Parâmetros

- faixa: 75–1.100 Hz;
- janela: 4.096 samples;
- hop: 2.048 samples;
- threshold YIN: 0,14;
- gate: RMS 0,008 (aprox. −41,9 dBFS);
- confiança mínima: 0,72;
- mediana: últimos 5 frames válidos;
- mudança de nota: 3 frames concordantes;
- histerese: 0,58 semitom;
- fechamento após sinal ausente: 260 ms;
- duração musical mínima: 120 ms;
- afinação: A4 = 440 Hz, injetável nas funções.

São baselines instrumentadas, não valores universais. O corpus real deve gerar ajustes por dispositivo e tessitura.

## Fórmulas

MIDI fracionário:

```text
m = 69 + 12 × log2(f / A4)
```

Frequência teórica:

```text
f(m) = A4 × 2^((m − 69) / 12)
```

Desvio em cents:

```text
cents = 1200 × log2(f_observada / f_teórica)
```

## Tonalidade

O detector usa os eventos musicais recentes (30 s), ponderando pitch classes por duração e confiança. Para cada uma das 24 tonalidades, calcula correlação de Pearson com os perfis maior/menor de Krumhansl-Kessler. Nota final e nota mais longa recebem pequenos pesos de centro tonal.

Os scores passam por softmax para ordenação relativa. A UI sinaliza ambiguidade quando falta duração/quantidade, quando os primeiros candidatos têm separação pequena ou quando o relativo maior/menor tem correlação próxima. A porcentagem **não é probabilidade calibrada**.

## Métricas e orçamento

O diagnóstico separa:

- janela e hop;
- intervalo nominal do pitch;
- intervalo medido entre frames recebidos;
- processamento médio e máximo;
- taxa de emissão de UI;
- `baseLatency` e latência do track, somente quando expostas.

A 48 kHz, janela = 85,33 ms e hop = 42,67 ms. A atualização pode ocorrer a cada hop, mas uma decisão de nota nova exige confirmação e portanto adiciona atraso. O número relevante para otimização é `averageProcessingMs` em relação ao hop; se processamento se aproximar de 42,7 ms, frames podem acumular e a próxima experiência deve mover/diminuir o cálculo.

## Plano de comparação

Depois de capturar WAVs representativos, executar o mesmo harness offline com:

1. YIN atual;
2. autocorrelação com clareza normalizada;
3. MPM;
4. biblioteca/WASM somente se superar os três em erro de cents, voicing e CPU.

Métricas mínimas: erro absoluto mediano de cents, taxa de erro de oitava, precision/recall de voicing, atraso da troca de nota, tempo p95/frame e consumo de energia aproximado por sessão.

# Motor de decifração harmônica

## Escopo

`/decipher` é um fluxo polifônico separado do modo monofônico de canto. O YIN continua sendo autoridade apenas para pitch monofônico; ele não participa da classificação dos acordes.

```text
arquivo ou microfone → PCM mono canônico 44,1 kHz → janela Hann + FFT/STFT
→ chroma + HPCP + chroma de baixo + fluxo espectral
→ candidatos (raiz, qualidade e baixo separados)
→ estimativa tonal polifônica → re-ranking + suavização temporal
→ eventos consolidados → BPM/pulso + repetição A/B/C → mapa editável
```

O contrato `ChordRecognitionEngine` torna o backend substituível. A primeira implementação, `DeterministicChordRecognitionEngine`, é TypeScript determinístico e não baixa modelos. Isso reduz bundle, inicialização e variação entre WebAssembly/WebGPU em Safari/Chrome. Uma implementação futura pode usar Essentia.js ou ONNX Runtime Web sem alterar a página, depois de avaliar licença, modelo e custo no celular.

## Áudio e AudioWorklet

O arquivo autocontido `src/audio/worklets/pitchFrameProcessor.worklet.js` é compartilhado somente para transporte de frames. O Vite o empacota com `?url&no-inline`; não há `/src/...` em runtime. O carregador faz preflight HTTP/MIME, `addModule`, confere `registerProcessor('pitch-frame-processor')`, cria `AudioWorkletNode` com o mesmo nome e só declara sucesso depois de `ready` e do primeiro frame.

Na captura harmônica, o primeiro frame fornece 4.096 amostras e os seguintes acrescentam apenas o hop final de 2.048, evitando duplicar a sobreposição na gravação analisada.

## Vocabulário e incerteza

Vocabulário inicial: maior, menor, diminuto, aumentado, sus2, sus4, 7, maj7 e m7. A nota de baixo é avaliada separadamente e a barra só aparece com evidência forte. Eventos curtos ou abaixo de 62% são marcados para revisão. `N` representa ausência de acorde confiável.

As seções são nomes neutros baseados em similaridade de grupos de quatro eventos (heurística, não detecção de forma musical completa). O sistema não afirma verso ou refrão. O pulso segue picos observados de fluxo espectral, tolera deriva/um pulso ausente e não preenche lacunas com um relógio rígido. Não há detector de métrica validado: compasso permanece `unknown`. Cada barra na cifra separa eventos, não um compasso certificado.

## Edição, identificação e limites

O resultado permite corrigir símbolo, excluir, unir, dividir, transpor e renomear seção. A identificação de música é um contrato opcional em `src/music/identification`; não é dependência da decifração.

O motor inicial não é um modelo SOTA. Timbres densos, distorção, mudanças rápidas, afinações alternativas, modulação, acordes estendidos e baixo mascarado reduzem precisão. A confiança é heurística, não uma probabilidade calibrada.

## Decisão técnica revisada — 2026-09-05

| Abordagem | Decisão e evidência |
| --- | --- |
| DSP TypeScript local | Baseline escolhido: peso pequeno, sem download/modelo/servidor, rastreável por frame. Precisão medida separadamente no protocolo golden; não presumida por compilar. |
| Essentia.js/WASM | Alternativa viável de extração e análise; a biblioteca não é por si só um modelo de acordes mais preciso. Exige comparar algoritmos/modelos, licença e inicialização no mesmo corpus. Não foi implementada nem benchmarkada nesta entrega. |
| Modelo ONNX local/backend | Runtime não determina precisão: é necessário selecionar pesos legalmente utilizáveis e medir o modelo. WASM/WebGPU e tamanho dependem do modelo/dispositivo. Nenhum ganho de precisão/latência foi alegado sem experimento. |

Referências primárias consultadas: [Essentia.js](https://mtg.github.io/essentia.js/), [licenciamento Essentia](https://essentia.upf.edu/licensing_information.html), [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) e [assets do Vite](https://vite.dev/guide/assets.html).

O extrator usa FFT/Hann com redução espectral local simples, projeção ponderada de bins em classes de altura e região grave de 45–320 Hz. O campo `hpcp` é uma projeção simplificada; não equivale à implementação completa de HPCP da Essentia. Não implementa CQT, separação harmônica/percussiva ou separação de fontes. Essas alternativas precisam de experimento controlado, não adição nominal ao pipeline.

## Captura progressiva e recursos

- Janela 4096 / hop 2048 em 44,1 kHz; nenhuma classificação YIN no percurso harmônico. Arquivos são decodificados nessa taxa; PCM externo é normalizado por sinc com anti-alias. O microfone verifica a taxa efetiva do contexto e recusa incompatibilidade, sem mudar silenciosamente a grade FFT.
- Confirmação de mudança após 420 ms de evidência contínua (750 ms para ausência de acorde). A janela acrescenta aproximadamente 93 ms em 44,1 kHz. A interface recebe atualizações no máximo 4 Hz; são latências algorítmicas, não medições microfone→alto-falante.
- Tom/pulso usam até30 s de features recentes, atualizados a cada1 s. Histórico de eventos é preservado; contexto tonal ambíguo não força um modo maior.
- Startup só termina com processor correto e primeiro frame. Erros posteriores são reportados; cancelar/navegar encerra tracks, port e AudioContext, inclusive permissão resolvida tardiamente.
- Arquivos limitados a 50 MB e 5 minutos; captura limitada a 5 minutos. PCM de 5 min em 44,1 kHz mono custa 52,92 MB, com cópia temporária adicional ao finalizar. Conversão de PCM externo mantém também a entrada original e kernel de aproximadamente 0,79 MB. Decodificação e arrays JS podem consumir mais: estimativa exibida não mede pico de heap/RSS.
- Análise de arquivo cede execução a cada24 frames e aceita AbortSignal. Ainda roda no main thread; separar num Worker é próximo passo se medições em celular demonstrarem travamento.
- Medições de desktop e viewport estreito não certificam CPU, bateria, memória ou áudio de Android/iOS. Protocolo físico continua obrigatório para aprovação comercial.

## Correções auditadas

Qualidades `dim/aug` agora canônicas; sétimas exigem energia suficiente e suspensões verificam seus intervalos corretos. Tonalidade menor recebe contexto menor; acorde isolado não estabelece tom com certeza. Um limiar de sétima foi ajustado observando a progressão privada Salamander, portanto essa fixture é desenvolvimento/regressão, nunca avaliação independente. As gravações GuitarSet e o relatório de erros estão no protocolo de testes.

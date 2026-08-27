# Motor de decifração harmônica

## Escopo

`/decipher` é um fluxo polifônico separado do modo monofônico de canto. O YIN continua sendo autoridade apenas para pitch monofônico; ele não participa da classificação dos acordes.

```text
arquivo ou microfone → PCM mono → janela Hann + FFT/STFT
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

As seções são nomes neutros baseados em repetição harmônica. O sistema não afirma verso ou refrão sem evidência semântica. BPM e compasso são estimativas; confiança baixa produz estado `unknown`.

## Edição, identificação e limites

O resultado permite corrigir símbolo, excluir, unir, dividir, transpor e renomear seção. A identificação de música é um contrato opcional em `src/music/identification`; não é dependência da decifração.

O motor inicial não é um modelo SOTA. Timbres densos, distorção, mudanças rápidas, afinações alternativas, modulação, acordes estendidos e baixo mascarado reduzem precisão. A confiança é heurística, não uma probabilidade calibrada.

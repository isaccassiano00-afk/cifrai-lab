# Protocolo de teste harmônico

## Camadas

1. `npm run test:harmony`: features, ranking, smoothing, consolidação, edição e golden sintético.
2. `npm run benchmark:harmony`: orçamento por frame e resultado repetível.
3. `npm run test:harmony:private`: áudio real/licenciado local, nunca versionado.
4. `/lab`: espectrograma logarítmico, chroma, HPCP, baixo, tonalidade, candidatos e timeline.
5. `/decipher`: arquivo real e microfone, incluindo confirmação do AudioWorklet e frames.

## Diretório privado

`test-audio-private/` está no `.gitignore`. Cada `*.golden.json` aponta para WAV PCM 16-bit mono/stereo e contém tonalidade e eventos em milissegundos. O runner falha se chamado sem fixtures; o teste normal fica explicitamente ignorado.

O fixture local inicial foi renderizado com gravações reais do Salamander Grand Piano V3 (Yamaha C5, Alexander Holm, CC BY 3.0). Os MP3, render e anotações permanecem fora do Git.

Baseline observado neste ambiente para `C | F | G | C | Am | F | G | C`: tonalidade 1/1; símbolo/WCSR e raiz 86,17%; qualidade 94,50%; erro médio de fronteira 248,09 ms; 15 mudanças falsas/min; P95 1,84 ms/frame; fator de tempo real 0,0326×. Uma única progressão não permite inferir acurácia geral.

As métricas são: acerto exato de tonalidade; acurácia temporal de símbolo/WCSR, raiz e qualidade; erro médio de fronteira; mudanças falsas por minuto; tempo por frame e fator de tempo real. Uma amostra não mede acurácia geral: o conjunto deve crescer por gênero, instrumento, mix, ruído, inversões, sétimas, sus, modulações e gravações de celular.

Antes de aceitar mudança crítica, registre o baseline anterior, rode os três comandos e compare métricas. Compilar não é validação musical.

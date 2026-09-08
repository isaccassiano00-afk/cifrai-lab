# Protocolo de teste harmônico

## Camadas

1. `npm run test:harmony`: features, ranking, smoothing, consolidação, edição e golden sintético.
2. `npm run benchmark:harmony`: orçamento por frame e resultado repetível.
3. `npm run test:harmony:private`: áudio real/licenciado local, nunca versionado.
4. `/lab`: espectrograma logarítmico, chroma, HPCP, baixo, tonalidade, candidatos e timeline.
5. `/decipher`: arquivo real e microfone, incluindo confirmação do AudioWorklet e frames.

## Diretório privado

`test-audio-private/` está no `.gitignore`. Cada `*.golden.json` aponta para WAV PCM 16-bit mono/stereo e contém tonalidade, eventos e `timeUnit: "seconds" | "milliseconds"`. Fixtures antigos sem unidade são interpretados em milissegundos, com aviso. O runner falha se chamado sem fixtures; o teste normal fica explicitamente ignorado. Áudios, hashes, referências e relatórios JSON completos permanecem privados em `test-audio-private/reports/`.

O fixture local inicial foi renderizado com gravações reais do Salamander Grand Piano V3 (Yamaha C5, Alexander Holm, CC BY 3.0). Os MP3, render e anotações permanecem fora do Git.

## Evidência observada — 2026-09-05

Foram analisadas quatro performances de violão gravadas por microfone do [GuitarSet v1.1.0](https://zenodo.org/records/3371780), CC BY 4.0, de Qingyang Xi, Rachel M. Bittner, Johan Pauwels, Xuzhou Ye e Juan P. Bello. As anotações oficiais mantêm qualidades, inversões e extensões, incluindo símbolos fora do vocabulário do motor. Raízes/segmentação derivam da partitura; voicings foram verificados com transcrição por corda. O timing não constitui uma auditoria independente de onsets anotados manualmente.

Rock1, SS1 e BN1 foram usados para descobrir e corrigir regressões, portanto são **dados de ajuste**, não avaliação independente. Rock3, de outro performer, só foi analisado depois de congelar os parâmetros do classificador, mas depois também serviu ao diagnóstico de sample rate descrito abaixo. Não é mais um conjunto cego para alterações futuras. Uma única performance separada continua insuficiente para estimar precisão geral. Salamander é uma montagem com samples instrumentais gravados, não uma performance vocal nem uma banda em ambiente real.

Resultados do protocolo `exact-annotated-duration-v2`, relatório privado `2026-09-05T11-05-04.874Z-GzU1SX`:

| Gravação | Papel | WCSR / símbolo | Raiz | Qualidade | Tom correto | Mudanças falsas/min |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| GuitarSet `00_Rock1-130-A_comp` | Ajuste, violão real | 56,50% | 91,85% | 91,66% | 1/1 | 8,13 |
| GuitarSet `00_SS1-68-E_comp` | Ajuste, violão real | 26,65% | 58,34% | 58,34% | 1/1 | 26,92 |
| GuitarSet `00_BN1-129-Eb_comp` | Ajuste, violão real | 8,23% | 35,35% | 8,23% | 0/1 | 40,31 |
| GuitarSet `02_Rock3-148-C_comp` | Separado após congelamento, violão real | 32,17% | 63,16% | 56,19% | 1/1 | 25,44 |
| Salamander `C F G C Am F G C` | Regressão, montagem de piano | 85,53% | 85,53% | 94,31% | 1/1 | 15,00 |

| Gravação | Fronteiras: correspondentes / perdidas / extras | Erro médio das correspondentes | P95 por frame | Fator de tempo real |
| --- | --- | ---: | ---: | ---: |
| Rock1 | 4 / 1 / 3 | 154,96 ms | 1,47 ms | 0,02922× |
| SS1 | 1 / 4 / 19 | 185,59 ms | 1,33 ms | 0,02869× |
| BN1 | 2 / 3 / 15 | 133,58 ms | 1,52 ms | 0,03197× |
| Rock3 separado | 6 / 9 / 11 | 134,23 ms | 1,41 ms | 0,02953× |
| Salamander | 4 / 3 / 3 | 45,25 ms | 1,30 ms | 0,02802× |

O erro médio de fronteira considera apenas correspondências dentro da tolerância; deve sempre ser acompanhado de fronteiras perdidas/extras. Um erro médio baixo com muitas fronteiras perdidas não significa boa segmentação. São medições de desktop; não certificam latência, CPU, memória ou bateria em celular.

## Regressões e erros musicais encontrados

Com o mesmo avaliador exato, o baseline `2add61c` tinha WCSR de 49,38% em Rock1, 26,43% em SS1 e 8,02% em BN1. Uma primeira flexibilização das sétimas elevou o piano para 95,05%, mas reduziu Rock1 para 37,95% e SS1 para 16,78%: energia de sobretons/vazamento estava virando extensão e até mudando a raiz. Essa versão foi rejeitada.

A correção conservadora exige pico de sétima distinto, tríade suficientemente completa e bônus limitado; o contexto tonal avalia todas as notas do acorde. O ganho no piano foi abandonado para remover a regressão nas performances. Rock1 e SS1 melhoraram frente ao baseline; BN1 mantém desempenho muito baixo e tem uma mudança falsa adicional, aumentando de 37,63 para 40,31 mudanças/min. A estimativa de BN1 permanece G menor em vez de Eb maior. Inversões incorretas, extensões omitidas, antecipações de troca e fragmentação continuam erros relevantes.

O número antigo de 86,17% para Salamander e erro de 248,09 ms usava o avaliador anterior. Não comparar diretamente com o protocolo exato atual: recalculado no mesmo áudio, baseline e versão conservadora têm WCSR 85,53%. Relatórios anteriores são preservados para rastreabilidade, não selecionados pelo melhor resultado.

## Paridade de sample rate — 2026-09-08

A validação no navegador encontrou uma divergência real: `decodeAudioData` no AudioContext padrão convertia o WAV de 44,1 para 48 kHz. O extrator usa FFT de 4096 amostras e sua projeção de bins em chroma era sensível à grade de frequência. No Rock3, isso mudava 559 frames/18 eventos/WCSR 32,17% para 608 frames/20 eventos/WCSR 21,22%, com tonalidade errada. Reamostragem linear e sinc reproduziram a mesma falha; não era nome do arquivo, codec nem metadata.

A entrada harmônica agora é canônica em 44.100 Hz: Decipher e Harmony Lab decodificam via OfflineAudioContext nessa taxa; o microfone solicita AudioContext em 44.100 Hz e verifica o valor efetivo; o engine normaliza outras taxas PCM por sinc com anti-alias, cancelamento e yield. O decoder vocal padrão e o YIN não foram convertidos. Um navegador que não fornece o contexto harmônico solicitado recebe erro claro e pode usar análise de arquivo; ainda não há resampler incremental de microfone como fallback.

O diagnóstico opt-in `PRIVATE_AUDIO_GOLDEN=1 npx vitest run src/music/harmonic/privateCrossRateDiagnostic.test.ts` compara o original a conversões 48 kHz e roundtrip. Depois da correção, todos produziram os mesmos 559 frames, 18 eventos, símbolos, tempos e métricas no Rock3. Isso demonstra paridade nesta gravação, não precisão musical geral. Não houve ajuste de classificador durante a correção. Os cinco goldens foram repetidos sem alteração de WCSR no relatório privado `2026-09-08T11-41-29.475Z-hkKRuP`, cujo hash inclui o resampler.

## Definições e uso dos relatórios

As métricas são: acerto de tonalidade; acurácia temporal exata de símbolo/WCSR, raiz e qualidade nas regiões anotadas; erro de fronteiras correspondentes; quantidades de fronteiras perdidas/extras; mudanças falsas por minuto; tempo por frame e fator de tempo real. Lacunas não anotadas são ignoradas. Denominadores indisponíveis produzem `null`. Inversões/extensões da referência não devem ser descartadas para elevar artificialmente WCSR.

`measurement-only` significa que o runner mediu sem critérios musicais de aceitação definidos; não significa aprovado. `regression-gates-passed` apenas confirma limites explícitos daquele fixture. Nenhum desses estados certifica o produto em gêneros, mixagens ou ambientes não testados. O conjunto deve crescer por instrumento, mix, ruído, inversões, sétimas, sus, modulações e gravações de celular.

O cenário de cantor distante em igreja possui protocolo próprio em [church-vocal-testing.md](church-vocal-testing.md). Nenhuma gravação desta tabela valida voz a cappella, reconhecimento de cantor ou uso em igreja.

Antes de aceitar mudança crítica, registre o baseline anterior, rode os três comandos e compare métricas. Compilar não é validação musical.

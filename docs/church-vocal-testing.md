# Validação de cantor ao vivo em igreja

## Estado da evidência — 2026-09-05

O cenário prioritário é uma pessoa cantar espontaneamente, com o celular a 1, 2 ou mais metros, em ambiente reverberante e com interferências. O objetivo é formar eventos melódicos, reconhecer uma referência do catálogo, calcular a transposição pelo alinhamento e abrir sua cifra no tom executado.

| Classe de evidência | Estado nesta entrega |
| --- | --- |
| TESTADO SINTETICAMENTE | Há testes de regressão de pitch, eventos, matcher, DTW e transposição; não validam igreja. |
| TESTADO COM VOZ LIMPA | NÃO VALIDADO AINDA. Nenhuma gravação vocal real anotada disponível neste conjunto. |
| TESTADO COM VOZ REAL EM AMBIENTE | NÃO VALIDADO AINDA. |
| TESTADO EM IGREJA | NÃO VALIDADO AINDA. Todas as categorias A–O aguardam gravação autorizada e anotação. |

Gravações de violão GuitarSet e a progressão de piano Salamander avaliam o motor harmônico. Seus resultados não são evidência de robustez do modo cantor. Capturar frames pelo microfone confirma o transporte de áudio; não confirma reconhecimento vocal em igreja.

## Dois percursos de análise

- **Cantor/a cappella:** microfone → perfil de captura → pitch monofônico → eventos melódicos sustentados → fingerprint/DTW → referência reconhecida → transposição → tom executado → cifra de referência transposta.
- **Música completa:** áudio polifônico → espectro/chroma/HPCP → baixo, candidatos, contexto e suavização → acordes/tom/cifra harmônica.

A harmonia original não pode ser deduzida de forma inequívoca a partir de uma única melodia. No modo cantor, `performanceKey` depende da referência reconhecida e da transposição alinhada; um centro tonal genérico não substitui esse resultado. Uma referência em F cantada em G deve manter o mesmo `songId` e produzir transposição +2.

## Perfis de captura e experimento A/B

| Perfil | echoCancellation | noiseSuppression | autoGainControl | Interpretação |
| --- | --- | --- | --- | --- |
| `VOICE_RAW` | false | false | false | Solicita desativação dos três processamentos. |
| `VOICE_PROCESSED` | true | true | true | Solicita os três processamentos para comparação. |
| `CHURCH_VOCAL` | false | false | false | Ponto inicial conservador, pendente de A/B com voz real; não significa que RAW seja superior. |

Os valores são solicitações ao navegador. Registre também `getSupportedConstraints()` e `MediaStreamTrack.getSettings()`; dispositivo, sistema operacional e navegador podem aplicar comportamento diferente. Configuração não informada deve permanecer desconhecida. O `/lab` permite escolher o perfil e alterar cada constraint para diagnóstico; registre toda alteração.

Compare perfis no mesmo aparelho, posição, distância e ambiente, usando frases repetidas em ordem alternada e aleatorizada. Vincule as repetições com um identificador de par e mantenha anotações próprias para cada execução. A variação humana impede tratar duas performances como PCM idêntico. Um replay pelo mesmo alto-falante de uma gravação autorizada permite uma comparação controlada adicional, mas deve ser identificado como replay, separado do canto direto na igreja.

A análise de um arquivo não reaplica AGC, supressão de ruído ou cancelamento de eco do navegador. Não alegar que mudar o perfil durante a análise do mesmo WAV constitui um teste dessas constraints. Preserve os arquivos capturados em cada condição e os settings efetivos usados naquela captura.

High-pass, gate adaptativo e VAD especializado não estão habilitados como novas etapas por pressuposto. Noise floor, RMS, clipping, periodicidade e decisões do tracker devem primeiro ser observados. Só promover uma etapa após melhoria medida de eventos/reconhecimento e ausência de regressão relevante em recall, transposição e latência. O indicador de atividade periódica existente não é um classificador treinado de fala/voz.

## Categorias obrigatórias

Para cada categoria registre resultados por aparelho, distância, perfil e cantor; não agregue condições distintas como se fossem a mesma amostra.

| Categoria | Condição e verificação | Estado |
| --- | --- | --- |
| A — voz limpa próxima | Voz humana real próxima ao celular; referência inicial de pitch/eventos. | NÃO VALIDADO AINDA |
| B — voz distante | Mesma montagem a 1 m, 2 m e distância maior documentada. | NÃO VALIDADO AINDA |
| C — reverberação | Canto direto em espaço reverberante; registrar ambiente e RT60 apenas se medido. | NÃO VALIDADO AINDA |
| D — conversa de fundo | Cantor e conversa simultânea ao fundo; anotar intervalos da voz-alvo. | NÃO VALIDADO AINDA |
| E — outra pessoa falando | Interlocutor próximo, com e sem cantor; medir notas e reconhecimentos falsos. | NÃO VALIDADO AINDA |
| F — congregação cantando baixo | Cantor-alvo com grupo ao fundo; consentimento e predominância documentados. | NÃO VALIDADO AINDA |
| G — playback vazando | Vazamento de caixa/retorno; medir influência sobre pitch e associação à referência. | NÃO VALIDADO AINDA |
| H — instrumento ao fundo | Voz com instrumento de apoio/interferência; identificar instrumento e posição. | NÃO VALIDADO AINDA |
| I — vibrato forte | Anotar centro de nota e curva de F0; medir fragmentação e alternância indevida de notas. | NÃO VALIDADO AINDA |
| J — cantor desafinado | Desvio de cents e deriva real de afinação; separar erro do cantor de erro de transposição. | NÃO VALIDADO AINDA |
| K — volume baixo | Canto fraco, mudança de intensidade e respirações; medir perdas de recall. | NÃO VALIDADO AINDA |
| L — volume alto/clipping | Captura saturada real; registrar proporção de clipping, sem aumentar volume de forma desconfortável. | NÃO VALIDADO AINDA |
| M — começo no meio da música | Frase interna identificada na referência, sem introdução; medir busca por subsequência. | NÃO VALIDADO AINDA |
| N — refrão primeiro | Início numa seção posterior conhecida; não exigir começo da referência. | NÃO VALIDADO AINDA |
| O — pausa longa e retomada | Pausas anotadas, respiração e retorno à frase, incluindo repetição; medir manutenção/reaquisição do alinhamento. | NÃO VALIDADO AINDA |

Inclua negativos autorizados: silêncio, respiração, fala sem canto, palmas, porta, ventilador/ar-condicionado e percussão sem melodia-alvo. Inclua músicas fora do catálogo e catálogo com distratores. Um teste somente com a referência correta como candidata não mede adequadamente falsos reconhecimentos.

Repita frases em diferentes andamentos, notas sustentadas/cortadas, volumes e transposições. Registre início no meio da estrofe, repetição de frase e retomada após pausa. Use limites de estabilização e reconhecimento congelados antes da avaliação separada, sem ajustar olhando os seus resultados.

## Dataset, autorização e ground truth

O diretório `test-audio-private/church-vocal/` é coberto por `test-audio-private/` no `.gitignore`. Áudios, referências de catálogo, consentimentos e relatórios permanecem locais. Nenhum conteúdo de terceiros deve ser adicionado ao Git ou enviado a backend automaticamente.

Cada gravação precisa de autorização de uso para esse teste; registre a origem, titular/licença ou consentimento, data, identificador pseudônimo do cantor, ambiente, distância, aparelho/OS/navegador, sample rate, perfil solicitado/settings efetivos, duração e responsáveis pela anotação. Evite dados pessoais desnecessários. Guarde detalhes de consentimento e metadados numa ficha privada vinculada ao fixture; a string `authorization` deve permitir localizar a evidência.

O runner lê `*.church.json`, com `audioFile` apontando para WAV PCM16 e `catalogFile` para um JSON exportado de `Song[]`, ambos relativos a esse diretório. São obrigatórios:

- `category`: A–O; `recordingContext`: `voice-clean`, `voice-environment` ou `church`.
- `authorization`: descrição não vazia da autorização/origem.
- `songId`, `referenceKey`, `performedKey`, `expectedTransposition` e `expectedMelodyIntervals`.
- `pitch`: trechos `{ startMs, endMs, frequencyHz }`; `frequencyHz: null` marca ausência de voz-alvo. É obrigatória anotação explícita, inclusive nos negativos; lacunas não anotadas são ignoradas.
- `notes`: eventos `{ startMs, endMs, midi }` da performance-alvo, não notas inferidas pelo motor sob teste.

Exemplo ilustrativo de formato; não é uma gravação existente nem deve ser contado como fixture validado:

```json
{
  "audioFile": "captura-autorizada.wav",
  "catalogFile": "catalogo-local.json",
  "category": "B",
  "recordingContext": "church",
  "authorization": "Identificador da autorização e ficha privada desta gravação",
  "songId": "id-da-referencia-no-catalogo",
  "referenceKey": "F",
  "performedKey": "G",
  "expectedTransposition": 2,
  "expectedMelodyIntervals": [2, 2, 3],
  "pitch": [
    { "startMs": 0, "endMs": 500, "frequencyHz": null },
    { "startMs": 500, "endMs": 900, "frequencyHz": 391.995 },
    { "startMs": 900, "endMs": 1300, "frequencyHz": 440 },
    { "startMs": 1300, "endMs": 1700, "frequencyHz": 493.883 },
    { "startMs": 1700, "endMs": 2100, "frequencyHz": 587.33 }
  ],
  "notes": [
    { "startMs": 500, "endMs": 900, "midi": 67 },
    { "startMs": 900, "endMs": 1300, "midi": 69 },
    { "startMs": 1300, "endMs": 1700, "midi": 71 },
    { "startMs": 1700, "endMs": 2100, "midi": 74 }
  ]
}
```

Complete a anotação da execução inteira antes de usar esse formato num teste. Para vibrato/desafinação, anote F0 com resolução suficiente, mantenha o centro musical em `notes` e faça revisão humana; não use a saída do próprio YIN como verdade de referência sem validação independente. Para negativos, `songId: null`, campos tonais/transposição nulos e catálogo com distratores; isso permite medir falsa identificação em vez de simplesmente deixar o catálogo vazio.

## Métricas e denominadores

Todas as métricas devem acompanhar número de gravações, duração anotada, categoria e classe de evidência. Denominador ausente produz `null`/indisponível, nunca zero ou aprovação implícita.

| Métrica solicitada | Definição operacional |
| --- | --- |
| Voiced Frame Precision | Frames periódicos aceitos que coincidem com voz-alvo anotada / frames aceitos no trecho anotado. Não equivale a uma avaliação de VAD treinado. |
| Voiced Frame Recall | Frames de voz-alvo anotada aceitos pelo pipeline / frames de voz-alvo anotada. |
| Pitch Accuracy ±50 cents | F0 bruto dos frames aceitos dentro de ±50 cents da referência / cobertura total de voz anotada; frames perdidos contam como erro e oitavas não são dobradas artificialmente. |
| Note Event Precision | Eventos com correspondência um a um, MIDI igual e início até 200 ms da referência / eventos detectados. |
| Note Event Recall | Correspondências um a um / eventos de referência. |
| Melody Event Error Rate | Distância de edição da sequência de notas, incluindo inserções, deleções e substituições / quantidade de notas de referência. |
| Song Recognition Top-1 | Referência correta na primeira posição, por `songId` único; não contar versões da mesma música como músicas diferentes. |
| Song Recognition Top-3 | Referência correta entre até três `songId` únicos. |
| Transposition Accuracy | Acerto da transposição e da música em estado confirmado / gravações positivas. Ausência de confirmação ou música errada contam como erro; `correctRecognitionCoverage` mostra a fração com música correta confirmada. |
| Performance Key Accuracy | Acerto do tom executado alinhado e da música confirmada / gravações positivas. Ausência de confirmação conta como erro; não substituir por estimativa tonal genérica. |
| Time To Recognition | Tempo até o primeiro checkpoint progressivo com identificação correta confirmada; falhas permanecem sem tempo válido e devem ser contadas separadamente. |
| False Recognition Rate | Por gravação: 1 se houve qualquer identificação confirmada incorreta, 0 caso contrário. Em negativos, qualquer identificação é falsa. Agregar a fração de gravações com falso reconhecimento, separando negativos/positivos; publicar contagens. |

Erros de intervalo, centro da nota, oitava, pitch ausente, rejeição excessiva, notas falsas, música errada, transposição errada e retomada falha devem permanecer distinguíveis no relatório. Um bom Top-1 entre poucos casos confirmados pode esconder baixa cobertura; sempre publicar quantas gravações não chegaram à confirmação.

## Execução e diagnóstico

1. Coloque áudio, catálogo, ficha de autorização e anotações em `test-audio-private/church-vocal/`.
2. Execute `npm run test:church:private`; o comando habilita `CHURCH_VOCAL_GOLDEN=1` para o runner privado. Sem gravações/anotações válidas, não há validação vocal real.
3. Preserve versão do código, catálogo e parâmetros com o relatório; compare perfis em pares e estratifique por A–O. Testes unitários de métricas verificam cálculo, não qualidade em campo.
4. No `/lab`, use o painel Church Vocal para localizar em qual etapa falhou: sinal, pitch/eventos ou matcher/alinhamento.
5. Execute também regressões de áudio/melodia, lint, typecheck, testes e build antes de publicar. Uma suíte verde não altera os estados “NÃO VALIDADO AINDA” sem as gravações correspondentes.

Telemetria necessária no laboratório: **MIC SIGNAL** — noise floor, RMS, clipping, atividade periódica/VAD identificado corretamente, pitch bruto/estabilizado e confiança; **MELODY** — nota candidata, aceita/rejeitada, motivo e eventos disponíveis; **MATCHER** — candidatos, DTW, margem, estado, transposição e tom executado. A interface normal do cantor deve continuar simples: ouvindo, música possível, tom cantado, confiança e abrir cifra.

Nenhum perfil, filtro ou threshold recebe aprovação para igreja nesta entrega. O protocolo, as ferramentas e as regressões tornam a avaliação executável; a coleta e avaliação real das quinze categorias continuam pendentes.

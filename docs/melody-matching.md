# Matching melódico da Fase 2

## Decisão

A implementação inicial usa alinhamento dinâmico de subsequência sobre transições musicais. É uma forma de Dynamic Time Warping com penalidades explícitas de inserção e deleção, início e fim livres na referência e custo local ponderado.

Foi escolhida porque é determinística, pequena, auditável, executável localmente e capaz de alinhar uma query ao trecho interno de uma referência. Não exige corpus de treinamento nem dependência externa.

## Alternativas consideradas

| Abordagem | Pontos fortes | Limitação para o MVP | Decisão |
|---|---|---|---|
| DTW início-a-início | tolera deformação temporal | não encontra trecho no meio | rejeitada isoladamente |
| Subsequence DTW | encontra trecho interno e tolera alinhamentos | custo quadrático nos comprimentos | selecionada |
| Edit distance musical | inserção, deleção e substituição explícitas | duração exige extensão do custo | incorporada às transições do DTW |
| Pitch contour | muito robusto a afinação | confunde frases com direções iguais | usado como sinal secundário |
| Interval matching exato | transposition-invariant e simples | frágil a erro humano | intervalos usados com custo tolerante |
| Embeddings/ML | pode generalizar melhor com corpus | requer dados, calibração e mais CPU | adiado |

## Representação

`MelodySequence` mantém cópias dos eventos originais e adiciona:

- MIDI absoluto e pitch class;
- intervalo em semitons em relação ao evento anterior;
- contorno `up`, `down` ou `same`;
- duração dividida pela mediana da própria frase;
- timestamp original;
- confiança;
- estabilidade heurística baseada em confiança e distância média em cents.

O MIDI absoluto não entra no custo principal. Por isso `[60, 62, 64, 67]` e `[67, 69, 71, 74]` produzem as mesmas transições. Depois do alinhamento, a mediana das diferenças MIDI informa a transposição estimada.

## Normalização

Os defaults são deliberadamente conservadores:

- duração mínima: 100 ms;
- confiança mínima: 0,65;
- merge de eventos consecutivos com o mesmo MIDI;
- redução de ornamento apenas quando é curto (até 180 ms e até 45% da duração mediana dos vizinhos) e retorna ao mesmo MIDI ou está a até 1 semitom de um vizinho;
- duração relativa limitada entre 0,2 e 5 vezes a mediana.

O objetivo é remover ataques falsos, duplicação e pequenas oscilações sem transformar frases diferentes na mesma sequência. Os eventos originais não são alterados.

## Custo e score

Cada transição compara:

- intervalo: peso 72%; diferença de 1 semitom recebe custo reduzido;
- contorno: peso 18%;
- duração relativa: peso 10%, usando distância logarítmica.

Inserção e deleção recebem penalidades separadas. A primeira linha da matriz custa zero, permitindo começar em qualquer posição da referência; o menor valor da última linha permite terminar antes do fim.

O custo alinhado é normalizado pelo caminho e convertido em similaridade heurística de 0 a 1. Não é probabilidade. A classificação atual exige pelo menos cinco eventos:

- abaixo de 0,55: sem correspondência;
- margem abaixo de 0,08: ambíguo;
- pelo menos 0,65 com margem suficiente: confiança média;
- pelo menos 0,82 e margem de 0,12: confiança alta.

Esses limiares são baseline e só devem mudar acompanhados de testes e medições reais.

## Complexidade

Para uma query com `m` transições e referência com `n`, tempo e memória do alinhamento são `O(m × n)`. Para `k` referências, tempo é `O(k × m × n)`. O baseline com 100 melodias curtas permanece muito abaixo do hop de áudio na máquina de desenvolvimento, mas isso não garante consumo equivalente em celulares.

## Persistência e privacidade

Referências ficam no store `melody-references` do IndexedDB `cifrai-lab`. A versão 2 do banco preserva o store de sessões da Fase 1. JSON pode conter `originalEvents` completos ou `name`, `midi` e `durationsMs`. MIDI binário não foi implementado porque desviaria o foco do matching.

Nenhum áudio, evento ou referência é enviado a servidor.

## Limitações reais

- O detector e o matcher continuam monofônicos.
- Frases curtas ou muito comuns geram ambiguidade legítima.
- O score não é calibrado como probabilidade.
- A estabilidade derivada não mede ainda variância de cents dentro de cada evento.
- Grandes saltos errados, omissões longas e ornamentação intensa podem deslocar o alinhamento.
- O baseline sintético não representa timbre, dicção, reverberação ou diferenças entre cantores.
- O matching ainda recalcula todas as referências a cada atualização; indexação só será necessária se medições maiores justificarem.


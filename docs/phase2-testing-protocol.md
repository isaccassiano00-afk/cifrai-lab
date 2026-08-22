# Protocolo real da Fase 2

## Preparação

Use a versão HTTPS de homologação e um dispositivo por vez. Cadastre entre 5 e 10 frases melódicas com pelo menos 8 notas estáveis, nomes neutros (`Teste 01`, `Teste 02`…) e sem acompanhamento. Exporte a biblioteca JSON antes de começar os testes.

Para cada tentativa registre: dispositivo/navegador, referência esperada, pessoa, tom aproximado, andamento, ponto inicial, Top-1, Top-3, primeiro evento em que o candidato apareceu, mudanças de candidato, score correto, score do segundo, margem, falso positivo e tempo de processamento exibido no Debug.

## Cenários

1. Mesma pessoa e mesmo tom do cadastro.
2. Pessoa diferente.
3. Voz masculina.
4. Voz feminina.
5. Outro tom.
6. Aproximadamente 30% mais lento.
7. Aproximadamente 30% mais rápido.
8. Começo pelo refrão ou segunda metade.
9. Frase curta no meio da referência.
10. Pequena desafinação intencional.
11. Uma ou duas notas erradas.
12. Pequena pausa no meio.
13. Uma nota sustentada por duração muito diferente.
14. Ambiente com reverberação.

Faça pelo menos três tentativas por cenário e por referência usada. Alterne a ordem para reduzir efeito de aprendizado.

## Rejeição e falso positivo

Inclua frases que não existem na biblioteca e silêncio/ruído. Não conte `informação insuficiente` como identificação. Um falso positivo ocorre quando uma referência é apresentada como confiança média ou alta para uma frase desconhecida.

## Métricas

- **Top-1 accuracy:** tentativas em que a primeira referência é a correta / tentativas válidas.
- **Top-3 accuracy:** tentativas em que a correta aparece entre as três primeiras / tentativas válidas.
- **Tempo até primeira identificação:** tempo e quantidade de eventos até a primeira confiança média/alta correta.
- **Estabilidade:** proporção da janela após primeira identificação em que o Top-1 permanece correto.
- **Falso positivo:** desconhecidos classificados como confiança média/alta / tentativas desconhecidas.
- **Score correto e margem:** distribuição, mediana e p10/p90; não tratar como probabilidade.
- **Processamento:** média e p95 do tempo de matching, separados por dispositivo e tamanho da biblioteca.

## Critério de análise

Não há aprovação automática por números sintéticos. Primeiro colete os resultados e separe falhas de captura, consolidação, normalização e matching usando o painel Debug. Só então defina limiares de aprovação com base na distribuição observada.


# Roadmap

O avanço depende de evidência da fase anterior. Somente a Fase 1 está implementada.

## FASE 1 — Pitch + tonalidade

PWA local, análise monofônica em tempo real, estabilização, eventos melódicos, tonalidade progressiva, diagnóstico, laboratório e protocolo em celulares.

**Gate:** demonstrar estabilidade, erro de cents aceitável, sequência coerente, baixa latência e comportamento mensurável em iPhone e Android. Resultado negativo também é uma conclusão válida.

## FASE 2 — Reconhecimento de melodia

Corpus rotulado e comparação por intervalos, pitch contour, relative pitch e Dynamic Time Warping, independente da tonalidade. Embeddings apenas se o baseline justificar.

## FASE 3 — Identificação da música

Busca de candidatos a partir da melodia, com avaliação de precision/recall e rejeição de desconhecidos.

## FASE 4 — Banco musical estruturado

Modelo versionado de músicas, seções, melodias, tons e proveniência/licenciamento.

## FASE 5 — Cifra + transposição

Cifras estruturadas e transposição para o tom observado, com enharmonia coerente.

## FASE 6 — Live Music Tracking

Alinhamento temporal com posição na música, acorde atual e próximo acorde, tolerante a pausas e mudanças de andamento.

## FASE 7 — Rearmonizador

Motor condicionado por melodia, tonalidade, função harmônica e contexto estilístico, avaliado musicalmente antes de qualquer automação generativa.

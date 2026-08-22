# Roadmap

O avanço depende de evidência da fase anterior. A Fase 1 foi aprovada em dispositivo real e está protegida pela tag `phase1-approved`.

## FASE 1 — Pitch + tonalidade

PWA local, análise monofônica em tempo real, estabilização, eventos melódicos, tonalidade progressiva, diagnóstico, laboratório e protocolo em celulares.

**Status:** aprovado em dispositivo real. Baseline funcional e de desempenho preservado para detectar regressões.

## FASE 2 — Reconhecimento de melodia

Biblioteca local, representação relativa e subsequence DTW ponderado por intervalos, contorno e duração relativa. O baseline sintético está implementado; a aprovação depende do protocolo com pessoas e dispositivos reais. Embeddings continuam fora de escopo até que o baseline determinístico seja medido.

**Gate:** identificar a referência correta em outro tom, outro andamento e começando no meio, medindo Top-1/Top-3, falso positivo, tempo até identificação e estabilidade.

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

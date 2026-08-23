# Roadmap

O avanço depende de evidência da fase anterior. A Fase 1 foi aprovada em dispositivo real e está protegida pela tag `phase1-approved`.

## FASE 1 — Pitch + tonalidade

PWA local, análise monofônica em tempo real, estabilização, eventos melódicos, tonalidade progressiva, diagnóstico, laboratório e protocolo em celulares.

**Status:** aprovado em dispositivo real. Baseline funcional e de desempenho preservado para detectar regressões.

## FASE 2 — Reconhecimento de melodia

Biblioteca local, representação relativa e subsequence DTW ponderado por intervalos, contorno e duração relativa. O baseline sintético está implementado; a aprovação depende do protocolo com pessoas e dispositivos reais. Embeddings continuam fora de escopo até que o baseline determinístico seja medido.

**Gate:** identificar a referência correta em outro tom, outro andamento e começando no meio, medindo Top-1/Top-3, falso positivo, tempo até identificação e estabilidade.

## FASE 3 — Identificação da música

Fingerprint, shortlist, DTW, ranking e histerese implementados. **Status: BETA sintético; rejeição real de desconhecidos pendente.**

## FASE 4 — Banco musical estruturado

Modelo versionado, IndexedDB, JSON, MIDI, MusicXML, microfone e editor manual implementados. **Status: EXPERIMENTAL.**

## FASE 5 — Cifra + transposição

Timeline harmônica, parser de símbolos/slash chords, transposição e enharmonia implementados. **Status: BETA para símbolos cobertos.**

## FASE 6 — Live Music Tracking

Rolling alignment, tempo adaptativo, pausa, salto/repetição, recuperação e controles manuais implementados. **Status: EXPERIMENTAL; ground truth real pendente.**

## FASE 7 — Rearmonizador

Motor simbólico e Melody Guard implementados sem LLM. **Status: EXPERIMENTAL; validade musical humana pendente.**

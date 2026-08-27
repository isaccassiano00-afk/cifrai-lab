# Arquitetura experimental end-to-end

## Fluxo

```text
microfone → AudioWorklet versionado → YIN intercambiável → estabilizador
→ MelodyTracker → rolling buffer → MelodyFingerprint → candidate shortlist
→ subsequence DTW → reconhecimento com histerese → transposição robusta
→ performance key → LivePositionTracker → Harmony timeline
→ acorde atual/próximo → cifra transposta → rearmonizador + Melody Guard
```

Em paralelo, sem usar YIN como autoridade harmônica:

```text
arquivo/microfone → AudioWorklet/PCM → STFT → chroma/HPCP/baixo
→ candidatos de acorde → tonalidade polifônica → suavização
→ ChordEvent → BPM + seções A/B/C → cifra editável
```

O áudio bruto não é persistido nem transmitido. O fluxo experimental roda no frontend e usa IndexedDB. Backend/PostgreSQL foram adiados porque não são necessários para testar músicas próprias em um único dispositivo; adicionar infraestrutura agora aumentaria superfície de segurança sem melhorar a evidência musical.

O nome exibido e o manifest são derivados de `VITE_APP_NAME`. Identificadores legados de storage/package foram mantidos apenas para não perder dados da Fase 1; não são usados como nome comercial nem como contrato de integração.

## Limites entre camadas

- `src/audio`: captura e pitch; o AudioWorklet continua autocontido e empacotado por `?url&no-inline`.
- `src/music/harmonic`: análise polifônica intercambiável, métricas golden e consolidação temporal.
- `src/music`: notas, eventos, fingerprint, matching, harmonia e rearmonização simbólica.
- `src/live`: transposição alinhada e posição musical sem relógio fixo.
- `src/library`: modelos, importadores, validação e dataset técnico.
- `src/storage`: IndexedDB versionado; sessões, referências legadas, músicas e métricas.
- `src/pages` e `src/components`: apresentação e orquestração, sem implementação dos algoritmos.

## Autoridade tonal

Enquanto a música é desconhecida, `detectKey` produz apenas **Centro tonal provável**. Depois do reconhecimento, `canonicalKey + transposition` se torna a fonte prioritária do tom executado. A estimativa livre não sobrescreve esse resultado.

## Feature flags

`freeKeyEstimator`, `songRecognition`, `transpositionKey`, `liveTracking`, `reharmonizer` e `harmonicDecipher` são configuráveis por variáveis `VITE_FEATURE_*`.

## Contrato futuro de API

Esta versão não abre endpoints porque matching e conteúdo são locais. Se escala multiusuário ou catálogo licenciado justificar um backend, o limite previsto é `POST /api/melody/search`, `GET /api/songs`, `GET /api/songs/:id`, `GET /api/songs/:id/versions/:versionId`, `POST /api/admin/songs`, `POST /api/admin/import/midi`, `POST /api/admin/import/musicxml` e `POST /api/reharmonize`. O payload de busca deve conter somente eventos/features/fingerprint; áudio bruto fica fora do contrato padrão.

## Status

| Módulo | Estado | Justificativa |
|---|---|---|
| AudioWorklet + YIN | ESTÁVEL | Fase 1 aprovada em aparelho e baseline preservado |
| Decifrador harmônico | EXPERIMENTAL | fluxo completo e golden real inicial; cobertura musical ampla pendente |
| Eventos melódicos | BETA | filtros cobertos sinteticamente; debugger expõe rejeições |
| Fingerprint/matcher | BETA | invariâncias cobertas; validação vocal ampla pendente |
| Transposição | BETA | mediana ponderada/outliers testados sinteticamente |
| Banco/importadores | EXPERIMENTAL | local e validado estruturalmente; MIDI polifônico é reduzido |
| Live tracking | EXPERIMENTAL | sem timer e com recuperação, mas sem erro real anotado |
| Parser/transposição de cifra | BETA | símbolos comuns/slash/enharmonia cobertos, não toda notação possível |
| Rearmonizador | EXPERIMENTAL | determinístico e protegido, sem avaliação humana suficiente |
| Autenticação admin | NÃO CONFIÁVEL para segurança | gate frontend é apenas fricção local; exige backend para segurança real |

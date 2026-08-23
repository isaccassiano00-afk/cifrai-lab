# Live tracking

`LivePositionTracker` realinha uma rolling window contra a melodia canônica. A posição vem do último evento de referência alinhado; não é incrementada por relógio. Durações alinhadas estimam `tempoFactor`.

Saltos grandes exigem duas observações coerentes e score forte. Isso permite retomar, pular ou repetir seções sem avançar cegamente. Silêncio prolongado produz `paused`; baixa evidência produz `uncertain`/`lost`. Controles Anterior, RESYNC e Próximo são sempre disponíveis.

A harmonia é consultada por índices de eventos melódicos e beats. A letra não participa da sincronização. A barra de troca representa progresso pelos eventos do acorde atual, não milissegundos fixos.

Ainda faltam ground truth real de posição, erro médio anotado, repetição de refrões semelhantes e testes longos sob reverberação. Por isso o módulo é EXPERIMENTAL.

# Melody engine

`PitchStabilizer` aplica confiança mínima, mediana, confirmação por três frames e histerese. `MelodyTracker` consolida frames estáveis em notas sustentadas, espera release antes de fechar silêncio e rejeita eventos abaixo da duração mínima.

O laboratório registra por frame pitch bruto, MIDI bruto, pitch estabilizado, confiança, RMS, aceitação e motivo de rejeição. A timeline compara essas três camadas e lista transitórios descartados.

O formato canônico de biblioteca, `SongMelodyEvent`, contém `startMs`, `endMs`, `durationMs`, `startBeat`, `durationBeats`, MIDI, pitch class, nome, oitava, frequência/cents médios, confiança e fonte. `MelodyNote` da Fase 1 é preservado para não quebrar o motor aprovado.

Vibrato dentro da histerese não abre nova nota. Mudança real exige frames concordantes. Respiração/ruído tende a falhar no gate YIN; transitórios curtos ficam no diagnóstico. Essas regras são heurísticas e precisam de corpus vocal autorizado.

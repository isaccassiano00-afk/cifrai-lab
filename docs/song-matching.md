# Song matching

O `MelodyFingerprint` usa intervalos, contorno, razões rítmicas quantizadas e n-grams. Altura absoluta não entra no fingerprint. A busca calcula similaridade de fingerprint, limita o shortlist a até 24 versões e aplica subsequence DTW ponderado.

O match score combina 86% de alinhamento e 14% de fingerprint. É score heurístico, não probabilidade. Reconhecimento exige score, margem, confiança de transposição e evidência repetida. Um candidato já reconhecido só troca após três confirmações e vantagem mensurável, reduzindo oscilação.

O matcher tolera transposição, escala global de andamento, ±1 semitom, inserção, deleção e início no meio. Ornamentação intensa, frases muito comuns e grandes omissões continuam riscos. Rejeição de desconhecidos ainda depende do protocolo real.

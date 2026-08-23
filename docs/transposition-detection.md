# Detecção de transposição

Depois do DTW, cada par alinhado produz uma diferença MIDI com peso por confiança e custo local. A implementação calcula mediana preliminar, rejeita diferenças a mais de um semitom, usa mediana ponderada nos inliers e penaliza dispersão.

O resultado contém semitons, confiança, quantidade de inliers e cents residuais. `performanceKey` é a tonalidade canônica transposta com grafia coerente. O estimador tonal livre permanece visível apenas como auxiliar quando não existe música reconhecida.

Mudanças de tonalidade dentro da música e modulações ainda não são modeladas; a versão atual assume uma transposição global por SongVersion.

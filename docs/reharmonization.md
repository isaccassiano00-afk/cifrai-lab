# Rearmonização simbólica

Os níveis Original, Simplificar, Leve, Worship, Gospel e Avançada geram propostas determinísticas. Extensões, suspensões, diminutos e substituição por trítono só são candidatos; não são aceitos por estilo sozinho.

O Melody Guard coleta pitch classes da melodia no intervalo harmônico e classifica:

- `SAFE`: notas melódicas são chord tones;
- `TENSION`: extensões sem choque direto;
- `CONFLICT`: semitom direto contra nota estrutural.

`CONFLICT` é removido automaticamente. O motor não comprova função harmônica completa, condução de vozes ou adequação estilística; essas dimensões precisam de avaliação musical humana. LLM não participa da decisão.

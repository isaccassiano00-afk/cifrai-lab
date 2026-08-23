# Formato da biblioteca

`Song` contém identidade, autoria, tonalidade, compasso, proveniência, versões, disponibilidade offline e rearmonizações salvas. `SongVersion` contém melodia, harmonia, seções, tempoMap e estado de validação.

Métodos de entrada:

- manual: `C4:1 D4:0.5 E4:2`;
- MIDI format 0/1 com PPQN; sobreposições são reduzidas à voz superior;
- MusicXML `score-partwise` não compactado; `.mxl` não é suportado;
- microfone, seguido de revisão;
- JSON nativo validado.

Referência automática só entra no reconhecimento quando `validated=true`. A harmonia usa beats e índices melódicos. Seções guardam início/fim em eventos e beats.

O IndexedDB `cifrai-lab` versão 3 preserva stores anteriores e adiciona `songs` e `experimental-sessions`. Músicas locais já estão offline; nenhum catálogo inteiro é baixado.

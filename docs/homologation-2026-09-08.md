# Homologação experimental — 2026-09-08

Publicação experimental autorizada pelo responsável apesar da ausência de gravações vocais de igreja. Não constitui aprovação musical/comercial. Branch de destino: `develop`; `main` não é promovida. Baseline anterior: `2add61c` (tag local `harmonic-decipher-review-baseline-20260905`).

## Resultado de engenharia

- `npm run validate`: lint, typecheck, verificação de segredos e build passaram; 192 testes passaram, 3 runners privados ficaram explicitamente ignorados na suíte pública.
- `npm run benchmark`: regressões funcionais preservadas. Voz sintética: 95 frames, 7 notas, G maior; 42,6667 ms entre frames; processamento médio 4,510 ms e máximo 13,874 ms neste desktop (tempos não são gates de celular).
- Matching sintético com 100 referências: Top-1/Top-3 100% nesses casos, média 2,214 ms. End-to-end sintético manteve música, +2 semitons, tom D e posição Live 7. Não é reconhecimento real em igreja.
- `npm run benchmark:harmony`: 30 s sintéticos, 646 frames/15 eventos; média 1,147 ms e P95 1,480 ms por frame, 896 ms totais, fator 0,0299×, memória de trabalho estimada 7,94 MB. Não mede heap/RSS, CPU percentual ou bateria.
- Build: JS principal 380,90 kB / gzip 115,86 kB; AudioWorklet 1,967 kB; PWA precache com 10 entradas. Nenhum modelo externo/backend de áudio.
- Cinco goldens privados repetidos; métricas reais preservadas e registradas em [harmonic-testing.md](harmonic-testing.md). Os casos de GuitarSet são medição, não aprovação do produto.

## Navegador e arquivos

No preview de produção `localhost:4173`, o GuitarSet Rock3 foi realmente decodificado e analisado: 559 frames, 18 eventos, primeiro G, tonalidade C maior/G maior ambígua, P95 de 2,70 ms/frame e fator 0,055×. Antes da correção de taxa eram 608 frames, 20 eventos e tonalidade errada. A normalização em 44,1 kHz elimina a diferença de grade FFT; não melhora artificialmente a referência nem usa o nome do arquivo para classificar.

AudioWorklet foi servido HTTP 200 com `text/javascript` em desenvolvimento e produção. O navegador confirmou carregamento e fluxo; o botão de microfone criou o node, capturou aproximadamente 34 s e a análise final processou 743 frames sem AbortError. Isso confirma transporte/ciclo de vida, não reconhecimento musical por percurso acústico: o ruído ambiente também produziu acordes falsos de baixa confiança, registrados como limitação. O teste físico de caixa próxima ao celular será feito pelo responsável.

O teste de PWA offline foi realizado na rodada anterior desta mesma entrega, com o preview parado: `/decipher` abriu por cache e recebeu frames pelo worklet. A versão final voltou a gerar os assets/precache. Layout estreito foi inspecionado, mas isso não substitui aparelho real.

A biblioteca confirma armazenamento local e faz leitura de verificação. No navegador final, `INVALIDO` foi recusado com mensagem visível, sem criar registro nem alterar a referência existente. Na rodada anterior, criação/reabertura de uma referência temporária de QA confirmou persistência; apenas esse registro temporário foi removido, preservando a biblioteca existente.

## Igreja: estado obrigatório da evidência

| Evidência | Estado |
| --- | --- |
| Testado sinteticamente | Regressões executadas; não certificam canto real. |
| Testado com voz limpa | NÃO VALIDADO AINDA. |
| Testado com voz real em ambiente | NÃO VALIDADO AINDA. |
| Testado em igreja | NÃO VALIDADO AINDA. |

`test:church:private` não pode aprovar sem gravações/anotações; o runner falha explicitamente quando não há fixtures. Perfis de captura, settings efetivos e telemetria estão no `/lab` → Church Vocal. RAW e PROCESSED foram exercitados no navegador e os settings efetivos acompanharam os ajustes; isso não demonstra qual perfil melhora pitch. Não se adicionou gate/VAD especializado/dereverberação sem evidência real. [Protocolo A–O, ground truth e métricas](church-vocal-testing.md).

## Como testar

1. Na homologação, abra `/decipher`, Carregar áudio, Analisar arquivo e VER CIFRA. Não é necessário cadastrar a música. Corrija eventos e tom, transponha e renomeie seções; confiança é heurística.
2. No celular em HTTPS, autorize o microfone e reproduza áudio autorizado em outra fonte. Confira eventos progressivos e finalize em Parar e analisar. Reporte aparelho/navegador, distância, duração e erros; não aumente o volume de modo desconfortável.
3. Para cantor, cadastre referência autorizada e revisada na biblioteca do mesmo dispositivo. Use Ouvir; só abra a cifra após confirmação da música e da transposição. Para diagnosticar, use Church Vocal no laboratório.

Para confiabilidade comercial ainda faltam corpus independente amplo, gravações de igreja A–O, testes Android/iOS, calibração de incerteza e melhorias medidas contra falsas raízes, inversões/extensões omitidas, fragmentação e falsos acordes em ruído. Rollback deve preservar histórico: redeploy de versão saudável no Coolify e/ou novo commit `git revert`; nunca force push.

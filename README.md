# CifrAI Lab

> **CifrAI Lab é apenas um codinome de desenvolvimento.** Este repositório não define nome, marca ou identidade visual do produto final.

Produto experimental instalável para decifrar harmonia polifônica localmente e preservar o fluxo monofônico `voz → reconhecimento → Live`. Não há backend nem transmissão de áudio. Resultados automáticos continuam experimentais até validação humana.

## O que está implementado

- microfone iniciado somente por ação explícita;
- captura por `AudioWorklet`, em mono, com janela de 4.096 amostras e hop de 2.048;
- detector YIN substituível, gate por RMS, limiar de confiança, mediana e histerese;
- frequência, nota, oitava, frequência teórica e cents com referência A4 = 440 Hz;
- eventos melódicos consolidados por duração, em vez de um registro por frame;
- tonalidade maior/menor progressiva por histograma ponderado e perfis Krumhansl, incluindo estado ambíguo;
- protocolo de sessão, persistência local em IndexedDB e exportação JSON;
- painel Debug com métricas medidas no dispositivo;
- laboratório em `/lab` para WAV, MP3 compatível com o navegador e sinal sintético;
- manifest, service worker, cache do shell e ícones temporários de PWA;
- testes unitários do motor musical e do detector de pitch.
- representação melódica derivada por intervalos, contorno e duração relativa;
- biblioteca local de referências em IndexedDB, com cadastro por microfone e importação/exportação JSON;
- reconhecimento progressivo transposition-invariant por subsequence DTW;
- ranking, margem, posição na referência, transposição estimada e painel de debug do matching.
- modelo `Song`/`SongVersion` com melodia, harmonia, seções, tempo e proveniência;
- cadastro manual, microfone, JSON, MIDI e MusicXML em `/admin/library`;
- home de produto, fluxo `/listen`, biblioteca `/library`, Live `/live` e rearmonização `/reharmonize`;
- performance key derivada da música reconhecida + transposição, prioritária sobre centro tonal livre;
- parser/transposição de acordes, slash chords, enharmonia e Melody Guard;
- feature flags e diagnostics Pitch/Melody/Key/Recognition/Alignment/Live/Harmony.
- rota principal `/decipher` para arquivo ou microfone, com STFT, chroma/HPCP, baixo, tonalidade polifônica, BPM, acordes suavizados e seções A/B/C;
- cifra detectada editável e contrato intercambiável `ChordRecognitionEngine`;
- laboratório harmônico e runner de goldens privados com métricas musicais.

## Executar

Requer Node.js 22 ou versão compatível com o Vite instalado.

```bash
npm install
npm run dev
```

Abra a URL mostrada pelo Vite. Em `localhost`, o navegador considera o contexto seguro e o microfone pode funcionar. Comandos de validação:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Validações específicas das camadas críticas:

```bash
npm run test:audio
npm run benchmark:audio
npm run test:melody
npm run benchmark:melody
npm run test:product
npm run benchmark
npm run test:harmony
npm run benchmark:harmony
# somente com test-audio-private/ populado
npm run test:harmony:private
```

`npm run validate` executa a verificação de segredos rastreados e as quatro validações acima. O hook versionado de pre-push usa esse comando e deve ser ativado uma vez em cada clone com `npm run prepare:git`.

## Abrir no celular na mesma rede

O servidor já escuta a rede local, mas `http://IP-DO-COMPUTADOR:5173` **não é contexto seguro**. A interface abre, porém `getUserMedia` normalmente fica indisponível. Para um teste real de microfone, use HTTPS com certificado confiável ou publique o build em um host HTTPS.

Fluxo recomendado no macOS com [mkcert](https://github.com/FiloSottile/mkcert):

```bash
brew install mkcert
mkcert -install
mkdir -p .cert
CIFRAI_LOCAL_IP="$(ipconfig getifaddr en0)"
mkcert -cert-file .cert/cert.pem -key-file .cert/key.pem localhost 127.0.0.1 ::1 "$CIFRAI_LOCAL_IP"
npm run dev:https
```

Abra no celular `https://IP-DO-COMPUTADOR:5173`. Computador e celular precisam estar na mesma rede, e firewalls devem permitir a porta. Para o iPhone confiar no certificado, instale somente `rootCA.pem` (localizado por `mkcert -CAROOT`) como perfil e habilite a confiança total. **Nunca copie ou compartilhe `rootCA-key.pem`.** No Android, instale a CA local conforme a política do aparelho. A CA e esses certificados são exclusivamente para desenvolvimento.

Sem arquivos em `.cert`, `npm run dev:https` usa um certificado autoassinado de conveniência; ele pode não ser considerado confiável pelo celular, portanto não é a opção indicada para validar o microfone.

## Instalar como PWA

- **iPhone/iPad:** no menu Compartilhar, use **Adicionar à Tela de Início**. O manifesto abre o app em modo standalone. O iOS não oferece o mesmo prompt programático de instalação do Chrome.
- **Android/Chrome:** use **Instalar app** no menu ou o botão “Instalar” exibido quando o evento do navegador está disponível.
- A origem precisa ser HTTPS em aparelhos reais. Depois da primeira carga bem-sucedida, o shell fica disponível offline; a permissão e a captura de microfone continuam sob controle do sistema.

## Como testar

1. Abra `/decipher` e analise um arquivo autorizado ou uma captura de microfone.
2. Abra `/lab` e rode o sinal sintético. As tabs expõem as camadas internas.
3. Abra `/listen`, cante a referência em outro tom e aguarde score/margem suficientes.
4. Abra Live e teste nota sustentada, aceleração, pausa, retomada e repetição.
5. Abra Rearmonizar e confira `SAFE`/`TENSION`; `CONFLICT` não é aplicado.

Na rota `/melodies`, cadastre referências cantadas, confira a sequência normalizada e use **Reconhecer** para testar outro tom, andamento e ponto inicial. O protocolo da Fase 2 está em [`docs/phase2-testing-protocol.md`](docs/phase2-testing-protocol.md).

O protocolo completo está em [`docs/testing-protocol.md`](docs/testing-protocol.md).

## Desenvolvimento e deploy

- `develop` é a branch de desenvolvimento e homologação; pushes aprovados nela alimentam `cifrailab.atqia.com.br`.
- `main` é estável e não recebe promoção automática. A integração de produção só deve ser criada quando houver solicitação explícita.
- o build de deploy usa o [`Dockerfile`](Dockerfile), serve os arquivos estáticos por Nginx na porta 80 e expõe `/healthz`;
- variáveis e segredos ficam fora do Git, em `.env` local ou nas variáveis do Coolify;
- alterações críticas do motor musical exigem `npm run test:audio` e `npm run benchmark:audio`, além da validação normal.
- alterações no matcher exigem `npm run test:melody` e `npm run benchmark:melody`.
- alterações no decifrador exigem `npm run test:harmony`, `npm run benchmark:harmony` e comparação do golden privado quando disponível.

O fluxo completo, as configurações exatas do Coolify e o procedimento de rollback estão em [`docs/deployment.md`](docs/deployment.md). Regras de contribuição estão em [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Decisões dos detectores e latência

O primeiro motor usa **YIN/CMNDF**, escolhido pelo equilíbrio entre precisão monofônica, estabilidade e implementação pequena sem custo de inicialização WASM. A janela de 4.096 amostras equivale a ~85,3 ms a 48 kHz; o hop nominal equivale a ~42,7 ms. Esses valores não são uma promessa de latência ponta a ponta: o painel Debug mede intervalo e processamento reais, enquanto navegador e hardware podem ocultar parte da latência de entrada.

O decifrador harmônico é outro motor: STFT/chroma/HPCP determinístico, evidência de baixo, contexto tonal e suavização temporal. O contrato permite trocar a implementação sem acoplar interface ou captura. Consulte [`docs/harmonic-decipher-engine.md`](docs/harmonic-decipher-engine.md).

Benchmark sintético executado durante a implementação (Node 22.23.1, macOS x64, 95 frames): **4,57 ms/frame em média**, **11,55 ms máximo**, contra hop nominal de **42,67 ms**. Isso mede apenas o pipeline offline nessa máquina. Não há uma “latência observada em celular” registrada porque nenhum aparelho físico foi conectado; não seria correto transformar esse benchmark em latência acústica ou móvel. Consulte [`docs/audio-engine.md`](docs/audio-engine.md).

## Limitações conhecidas

- o modo de canto/YIN é monofônico; para música completa use `/decipher`, ainda experimental em mixes densos;
- reverberação, vibrato largo, ruído e processamento automático não desativável do aparelho degradam cents e segmentação;
- maior e menor relativos podem continuar ambíguos sem cadência/centro tonal suficiente;
- MP3 depende dos codecs aceitos pelo navegador; WAV PCM é a referência repetível;
- o processamento YIN ocorre hoje na thread principal depois da captura pelo worklet; o painel permite saber quando isso ultrapassa o orçamento;
- HTTPS e permissão são obrigatórios no celular; interrupções, troca de rota de áudio e background precisam de testes físicos;
- a confiança é um indicador heurístico comparável dentro do protótipo, não uma probabilidade calibrada em um dataset vocal.

Detalhes e fontes: [`docs/mobile-audio-limitations.md`](docs/mobile-audio-limitations.md).

## Documentação

- [`docs/architecture.md`](docs/architecture.md)
- [`docs/audio-engine.md`](docs/audio-engine.md)
- [`docs/testing-protocol.md`](docs/testing-protocol.md)
- [`docs/mobile-audio-limitations.md`](docs/mobile-audio-limitations.md)
- [`docs/roadmap.md`](docs/roadmap.md)
- [`docs/deployment.md`](docs/deployment.md)
- [`docs/melody-matching.md`](docs/melody-matching.md)
- [`docs/phase2-testing-protocol.md`](docs/phase2-testing-protocol.md)
- [`docs/architecture-v2.md`](docs/architecture-v2.md)
- [`docs/melody-engine.md`](docs/melody-engine.md)
- [`docs/song-matching.md`](docs/song-matching.md)
- [`docs/transposition-detection.md`](docs/transposition-detection.md)
- [`docs/live-tracking.md`](docs/live-tracking.md)
- [`docs/reharmonization.md`](docs/reharmonization.md)
- [`docs/library-format.md`](docs/library-format.md)
- [`docs/copyright-and-content.md`](docs/copyright-and-content.md)
- [`docs/testing.md`](docs/testing.md)
- [`docs/harmonic-decipher-engine.md`](docs/harmonic-decipher-engine.md)
- [`docs/harmonic-testing.md`](docs/harmonic-testing.md)

# Fluxo de desenvolvimento

## Branches

- `develop`: desenvolvimento e homologação. Alterações normais começam e terminam aqui.
- `main`: versão estável. Não faça merge, rebase ou push para `main` sem solicitação explícita de promoção.

Não use force push, não reescreva histórico compartilhado e não apague branches remotas sem autorização.

## Antes de commit e push

Faça commits pequenos, com uma única intenção e mensagem descritiva. Antes de cada push:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

O atalho `npm run validate` também verifica segredos rastreados. Ative o hook do repositório após clonar:

```bash
npm ci
npm run prepare:git
```

O pre-push bloqueia o envio se qualquer validação falhar. O GitHub Actions repete as verificações e também constrói a imagem Docker usada pelo Coolify.

## Alterações críticas de áudio

São críticas as mudanças em AudioWorklet, pitch detection, YIN, filtros, detecção de tonalidade, melody tracking, tipos de áudio, configuração do bundler ou latência.

Antes de substituir uma implementação funcional:

1. confirme que a branch possui um commit estável anterior;
2. não remova o caminho anterior antes de validar o substituto;
3. execute `npm run test:audio`;
4. execute `npm run benchmark:audio` no mesmo hardware usado como referência;
5. compare sequência de notas, tonalidade, frames, intervalo, tempo médio e tempo máximo com [`benchmarks/audio-baseline.json`](benchmarks/audio-baseline.json);
6. registre no commit ou pull request qualquer regressão aceita e o motivo.

Tempos variam entre máquinas e não são usados como limite rígido no CI. As métricas funcionais são verificadas automaticamente.

## Alterações críticas de matching melódico

Mudanças em normalização, pesos, custos, limiares, alinhamento ou formato persistido exigem:

```bash
npm run test:melody
npm run benchmark:melody
```

Compare o ranking, posição da subsequência, score correto, margem, falso positivo e tempo com `benchmarks/melody-matching-baseline.json`. Resultados sintéticos não substituem o protocolo de canto humano.

## Segredos

Nunca versione `.env`, tokens, senhas, chaves, certificados privados ou arquivos em `secrets/`. Use `.env.example` apenas para nomes de variáveis e exemplos não sensíveis. No deploy, cadastre valores reais diretamente no Coolify.

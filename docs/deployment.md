# GitHub e Coolify

## Fluxo permanente

```text
alteração no Codex
  -> validação local
  -> commit pequeno em develop
  -> pre-push valida novamente
  -> GitHub privado
  -> Coolify recebe o evento da branch develop
  -> build do Dockerfile
  -> healthcheck
  -> homologação na mesma URL
```

O GitHub Actions repete lint, typecheck, testes e build em `develop` e `main`, e valida que a imagem do Coolify pode ser construída. Ele não publica em `main` e não contém credenciais de deploy.

## Configuração do GitHub

- visibilidade: privada;
- branch de trabalho e branch padrão nesta fase: `develop`;
- branch estável: `main`;
- promoção: pull request ou merge para `main` somente quando solicitada;
- histórico: sem force push ou reescrita;
- hook local: `npm run prepare:git` após cada clone.

## Configuração da homologação no Coolify

Crie uma única aplicação de homologação com estes valores:

| Campo | Valor |
|---|---|
| Source | GitHub App com acesso somente a este repositório privado |
| Environment | `homologacao` |
| Branch | `develop` |
| Build Pack | Dockerfile |
| Dockerfile | `/Dockerfile` |
| Base directory | `/` |
| Port Exposes | `80` |
| Domain | `https://cifrailab.atqia.com.br` |
| Healthcheck path | `/healthz` |
| Expected status | `200` |
| Auto Deploy | ativado |

O endpoint público escolhido para o GitHub App precisa ser alcançável pelo GitHub; caso contrário, os webhooks de push não chegam. Conceda ao App acesso somente ao repositório deste projeto.

Não crie a aplicação de produção ligada a `main` nesta fase. Quando a promoção for autorizada, crie uma segunda aplicação/ambiente com domínio definitivo e branch `main`, mantendo variáveis e histórico de deploy separados da homologação.

## Container e AudioWorklet

O build possui duas etapas: Node 22 executa `npm ci` e `npm run build`; Nginx serve somente `dist/`. O servidor:

- escuta em `0.0.0.0:80`;
- usa fallback para `index.html` nas rotas da SPA;
- inclui a tabela oficial de MIME types do Nginx;
- serve assets JS com `X-Content-Type-Options: nosniff`;
- aplica cache imutável somente a assets com hash;
- não armazena em cache `index.html` nem `sw.js`;
- responde `200` em `/healthz`.

Isso mantém o arquivo empacotado do AudioWorklet sob `/assets/*.js` com JavaScript/MIME correto, inclusive em produção.

## Variáveis e segredos

A aplicação funciona sem variáveis. Nome interno, gate administrativo local e módulos podem ser configurados com as chaves documentadas em `.env.example`. Valores `VITE_*` são públicos no bundle e nunca devem ser usados como segredos reais.

1. documente somente o nome e um valor fictício em `.env.example`;
2. mantenha `.env` real fora do Git;
3. cadastre o valor no ambiente correto do Coolify;
4. não use `ARG` ou `ENV` no Dockerfile para gravar segredos em camadas da imagem.

## Rollback

Para reversão operacional imediata, selecione no histórico de Deployments do Coolify o último deploy saudável e execute o rollback/redeploy daquela versão. Em seguida, restaure a linha de desenvolvimento com um novo commit rastreável:

```bash
git switch develop
git revert <commit-que-quebrou>
npm run validate
git push origin develop
```

Prefira `git revert`; ele preserva o histórico e dispara um novo deploy coerente. Não use reset forçado em branches compartilhadas.

Antes de uma alteração importante no motor de áudio, o HEAD atual de `develop` deve estar verde e commitado. Assim, tanto o Coolify quanto o Git mantêm um ponto de retorno conhecido.

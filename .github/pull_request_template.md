## Resumo

Descreva a alteracao e o motivo.

## Validacao

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`

## Motor musical

- [ ] Nao altera AudioWorklet, pitch, YIN, filtros, tonalidade, melody tracking ou latencia.
- [ ] Se altera: existe commit estavel anterior, `npm run test:audio` passou e `npm run benchmark:audio` foi comparado com o baseline.

## Seguranca

- [ ] Nenhuma credencial, chave, token, certificado privado ou arquivo `.env` foi incluido.

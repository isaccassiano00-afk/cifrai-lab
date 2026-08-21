# Protocolo de teste

## Objetivo

Responder com dados se voz cantada capturada por celulares produz nota, cents, sequência e tonalidade suficientemente confiáveis. Não avaliar aparência nem reconhecimento de música.

## Preparação

1. Use HTTPS e confirme que o indicador do sistema mostra o microfone ativo.
2. Abra Debug e registre modelo, sistema/navegador, sample rate e latências expostas.
3. Rode primeiro o sinal sintético em `/lab`.
4. Para medições com referência, reproduza tons/WAVs conhecidos em volume moderado e distância fixa; depois teste voz real.
5. Faça pelo menos três repetições de 15–30 s por cenário.

## Cenários progressivos

1. voz limpa em ambiente silencioso;
2. voz cantada próxima do celular;
3. voz com ruído ambiente;
4. pessoa levemente desafinada;
5. pessoa bastante desafinada;
6. voz + teclado;
7. voz + banda;
8. ambiente com reverberação de igreja;
9. mudança de andamento;
10. pausa no meio da música.

Os cenários 6–8 são testes de limite: o motor atual é monofônico e não promete separar a voz.

## Sequências recomendadas

- notas sustentadas: A3, C4, E4, A4, C5, 3 s cada;
- semitons: G4–G#4–A4, 1 s cada;
- saltos: C4–G4–C5–E4;
- escala: G4–A4–B4–C5–D5–E5–F#5–G5 e retorno;
- relativos: frase que enfatize C e cadencie em C; depois as mesmas pitch classes enfatizando A e cadenciando em A;
- silêncio: 5 s de canto, 3 s de pausa, 5 s de canto.

## O que registrar

Exporte o JSON de cada sessão. Acrescente externamente:

- aparelho e versão do sistema;
- navegador e modo (aba/standalone);
- distância e orientação do aparelho;
- ambiente e ruído aproximado;
- referência cantada/tocada;
- presença de fone ou Bluetooth;
- observações de interrupção, thermal throttling ou tela bloqueada.

## Critérios provisórios de passagem

Estes limites são hipóteses para triagem, não requisitos finais:

- nota sustentada: ≥ 90% dos eventos no semitom correto;
- afinação de tom sintético: erro absoluto mediano ≤ 10 cents;
- erro de oitava: < 2% em voz limpa;
- troca de nota percebida: mediana ≤ 180 ms;
- processamento: p95/frame menor que metade do hop no aparelho mais lento;
- sequência: sem eventos espúrios recorrentes durante nota sustentada;
- tonalidade: candidato correto entre top 2 após 8–12 s de frase tonal clara;
- silêncio: nenhuma nova nota persistente durante a pausa.

O relatório atual exporta média/máximo, não p95 nem ground truth. Adicionar essas métricas é a primeira extensão do harness depois dos testes iniciais.

## Diagnóstico de falha

- nota errada por uma oitava: detector/limiar YIN ou harmônicos;
- nota oscila em semitons adjacentes: estabilizador/histerese ou vibrato;
- cents variam mas MIDI correto: janela, vibrato ou processamento do microfone;
- notas durante silêncio: gate RMS baixo;
- atraso alto com processamento baixo: buffer/hardware/browser, não CPU do YIN;
- processamento próximo do hop: reduzir faixa/tamanho ou mover detector para worklet/WASM;
- tonalidade alterna entre relativos: evidência tonal insuficiente ou heurística de centro tonal.

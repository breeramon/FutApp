/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emojiDaCor, gerarTextoTimes, nomesCurtos, type DadosCompartilhar } from './compartilhar.ts';

const J = (nome: string, posicao: 'GOL' | 'ZAG' | 'MEI' | 'ATA') => ({ nome, posicao });

const dados: DadosCompartilhar = {
  dia: { nomePelada: 'Fut de quinta', nomeModalidade: 'Futsal', data: '2026-11-19' },
  times: [
    {
      nome: 'Time A',
      cor: '#2563EB',
      jogadores: [J('Carlos Mota', 'GOL'), J('Breno Santos', 'ZAG'), J('Joao Paulo', 'MEI')],
      vagas: 3,
      completo: true,
      semGoleiro: false,
      ordemGoleiro: [],
    },
    {
      nome: 'Os Brabos',
      cor: '#EA7A1A',
      jogadores: [J('Joao Victor', 'MEI'), J('Felipe Nunes', 'ATA')],
      vagas: 3,
      completo: false,
      semGoleiro: true,
      ordemGoleiro: [J('Felipe Nunes', 'ATA'), J('Joao Victor', 'MEI')],
    },
  ],
  reservas: [J('Gustavo Prado', 'ATA')],
};

describe('texto para o WhatsApp', () => {
  it('monta times, avisos, ordem do gol e reservas', () => {
    const texto = gerarTextoTimes(dados, new Date(2026, 10, 18, 15));
    assert.equal(
      texto,
      [
        '⚽ *Fut de quinta* · Futsal · Amanhã, 19/11',
        '',
        '🔵 *TIME A*',
        'GOL - Carlos',
        'ZAG - Breno',
        'MEI - Joao Paulo',
        '',
        '🟠 *OS BRABOS* (⚠ 2/3 - sem goleiro)',
        'MEI - Joao Victor',
        'ATA - Felipe',
        '🧤 Ordem no gol: Felipe → Joao Victor',
        '',
        '🪑 *RESERVAS*',
        'ATA - Gustavo',
      ].join('\n'),
    );
  });

  it('usa o nome inteiro só para quem divide o primeiro nome', () => {
    assert.deepEqual(nomesCurtos(['Joao Paulo', 'joao Victor', 'Breno Santos']), ['Joao Paulo', 'joao Victor', 'Breno']);
  });

  it('acha a bolinha da cor do time', () => {
    assert.equal(emojiDaCor('#0f9488'), '🟢');
    assert.equal(emojiDaCor('#123456'), '⚪');
  });
});

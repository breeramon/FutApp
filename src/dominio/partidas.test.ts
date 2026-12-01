/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { decorridoMs, formatarTempo, iniciar, pausar, CRONOMETRO_ZERADO } from './cronometro.ts';
import { artilheiros, gerarTextoResumo, maisVitorias, type PartidaResumo } from './resumo.ts';
import { proximaRodada } from './rodizio.ts';

describe('rodízio', () => {
  const campo = { emCampo: ['A', 'B'] as [string, string], fila: ['C', 'D'] };

  it('ganhou fica: o perdedor vai para o fim da fila e entra o primeiro', () => {
    assert.deepEqual(proximaRodada(campo, { vencedor: 'A' }, 'ganhouFica'), { emCampo: ['A', 'C'], fila: ['D', 'B'] });
  });

  it('ganhou fica com empate: sai quem o organizador escolheu, ou os dois', () => {
    assert.deepEqual(proximaRodada(campo, { vencedor: null, ficaNoEmpate: 'B' }, 'ganhouFica'), {
      emCampo: ['B', 'C'],
      fila: ['D', 'A'],
    });
    assert.deepEqual(proximaRodada(campo, { vencedor: null }, 'ganhouFica'), { emCampo: ['C', 'D'], fila: ['A', 'B'] });
  });

  it('os dois saem: vencedor entra na fila antes do perdedor', () => {
    assert.deepEqual(proximaRodada(campo, { vencedor: 'B' }, 'doisSaem'), { emCampo: ['C', 'D'], fila: ['B', 'A'] });
  });

  it('fila curta: quem saiu volta; com 2 times jogam sempre os mesmos', () => {
    assert.deepEqual(proximaRodada({ emCampo: ['A', 'B'], fila: ['C'] }, { vencedor: 'A' }, 'doisSaem'), {
      emCampo: ['C', 'A'],
      fila: ['B'],
    });
    assert.deepEqual(proximaRodada({ emCampo: ['A', 'B'], fila: [] }, { vencedor: 'B' }, 'ganhouFica'), {
      emCampo: ['B', 'A'],
      fila: [],
    });
  });
});

describe('cronômetro', () => {
  it('soma os trechos entre play e pause', () => {
    let c = iniciar(CRONOMETRO_ZERADO, 1_000);
    c = pausar(c, 61_000); // 60 s
    assert.equal(decorridoMs(c, 99_000), 60_000);
    c = iniciar(c, 100_000);
    assert.equal(decorridoMs(c, 112_500), 72_500);
    assert.equal(formatarTempo(decorridoMs(c, 112_500)), '01:12');
  });
});

describe('resumo do dia', () => {
  const T = (nome: string, gols: number) => ({ nome, cor: '#2563EB', gols });
  const partidas: PartidaResumo[] = [
    { numero: 1, timeA: T('Time A', 2), timeB: T('Time B', 0), vencedor: 'Time A' },
    { numero: 2, timeA: T('Time A', 1), timeB: T('Time C', 1), vencedor: null },
    { numero: 3, timeA: T('Time C', 2), timeB: T('Time B', 1), vencedor: 'Time C' },
  ];
  const gols = [
    { autor: 'Lucas', contra: false },
    { autor: 'Lucas', contra: false },
    { autor: 'Caio', contra: false },
    { autor: 'Caio', contra: false },
    { autor: 'Breno', contra: true },
    { autor: null, contra: false },
  ];

  it('artilheiro ignora gol contra e sem autor; empates aparecem juntos', () => {
    assert.deepEqual(artilheiros(gols), [
      { nome: 'Caio', total: 2 },
      { nome: 'Lucas', total: 2 },
    ]);
    assert.deepEqual(maisVitorias(partidas), [
      { nome: 'Time A', total: 1 },
      { nome: 'Time C', total: 1 },
    ]);
  });

  it('monta o texto do resumo', () => {
    const texto = gerarTextoResumo(
      { nomePelada: 'Fut de quinta', nomeModalidade: 'Futsal', data: '2026-11-18', partidas, gols },
      new Date(2026, 10, 18, 22),
    );
    assert.match(texto, /3 partidas · 7 gols/);
    assert.match(texto, /Artilheiro: Caio e Lucas \(2 gols\)/);
    assert.match(texto, /1\. 🔵 Time A 2 × 0 Time B 🔵/);
  });
});

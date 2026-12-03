/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { agruparPorMes, descreverNumeros, destinoDoDia } from './historico.ts';

describe('histórico (exibição)', () => {
  it('agrupa por mês na ordem recebida', () => {
    const grupos = agruparPorMes([{ data: '2026-12-03' }, { data: '2026-12-01' }, { data: '2026-11-26' }, { data: '2025-11-20' }]);
    assert.deepEqual(
      grupos.map((g) => [g.titulo, g.itens.length]),
      [['Dezembro de 2026', 2], ['Novembro de 2026', 1], ['Novembro de 2025', 1]],
    );
  });

  it('descreve os números do dia', () => {
    assert.equal(descreverNumeros({ totalPresentes: 1, totalPartidas: 0, totalGols: 0 }), '1 presente');
    assert.equal(descreverNumeros({ totalPresentes: 18, totalPartidas: 1, totalGols: 1 }), '18 presentes · 1 partida · 1 gol');
  });

  it('escolhe a tela de cada dia', () => {
    assert.equal(destinoDoDia({ status: 'presenca', totalPartidas: 0, totalTimes: 0 }), 'presenca');
    assert.equal(destinoDoDia({ status: 'sorteado', totalPartidas: 0, totalTimes: 3 }), 'times');
    assert.equal(destinoDoDia({ status: 'emAndamento', totalPartidas: 2, totalTimes: 3 }), 'resumo');
    assert.equal(destinoDoDia({ status: 'encerrado', totalPartidas: 0, totalTimes: 3 }), 'resumo');
  });
});

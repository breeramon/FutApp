/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lerTermo, textosDoTermo } from './termo.ts';

describe('termo (baba ou racha)', () => {
  it('monta singular, plural e maiúsculas', () => {
    assert.deepEqual(textosDoTermo('baba'), { nome: 'baba', Nome: 'Baba', nomes: 'babas', Nomes: 'Babas' });
    assert.deepEqual(textosDoTermo('racha'), { nome: 'racha', Nome: 'Racha', nomes: 'rachas', Nomes: 'Rachas' });
  });

  it('usa baba quando não há escolha salva ou o valor é desconhecido', () => {
    assert.equal(lerTermo(null), 'baba');
    assert.equal(lerTermo('pelada'), 'baba');
    assert.equal(lerTermo('racha'), 'racha');
  });
});

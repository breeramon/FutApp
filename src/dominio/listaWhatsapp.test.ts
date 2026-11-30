/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lerLista, reconhecer, type JogadorConhecido } from './listaWhatsapp.ts';

const LISTA = `⚽ Fut de quinta 19h
1. Breno
2. Caio Rocha ✅
3. Carlos goleiro
4) Gugu
5 - Zé (atrasa)
6.
7. breno
1️⃣0️⃣ Felipe`;

const J = (idJogador: string, nome: string, apelidos: string[] = []): JogadorConhecido => ({ idJogador, nome, apelidos });

const jogadores = [
  J('1', 'Breno Santos'),
  J('2', 'Caio Rocha'),
  J('3', 'Carlos Mota'),
  J('4', 'Gustavo Prado'),
  J('5', 'Felipe Nunes'),
  J('6', 'Pedro Reis'),
  J('7', 'Pedro Lima'),
  J('8', 'Henrique Paz', ['Rick']),
];

describe('lerLista', () => {
  it('pega só as linhas numeradas e limpa emojis, anotações e repetidos', () => {
    assert.deepEqual(lerLista(LISTA), ['Breno', 'Caio Rocha', 'Carlos', 'Gugu', 'Zé', 'Felipe']);
  });

  it('aceita lista sem números, um nome por linha', () => {
    assert.deepEqual(lerLista('Breno\n\nCaio\n  Zé  '), ['Breno', 'Caio', 'Zé']);
  });
});

describe('reconhecer', () => {
  it('reconhece nome completo, primeiro nome único e apelido salvo', () => {
    const r = reconhecer(['caio rocha', 'Breno', 'Breno S', 'rick'], jogadores);
    assert.deepEqual(
      r.map((x) => (x.tipo === 'reconhecido' ? x.jogador.idJogador : x.tipo)),
      ['2', '1', '1', '8'],
    );
  });

  it('sugere quando há dois com o mesmo primeiro nome', () => {
    const [r] = reconhecer(['Pedro'], jogadores);
    assert.equal(r.tipo, 'sugestao');
    assert.deepEqual(r.tipo === 'sugestao' && r.candidatos.map((c) => c.idJogador).sort(), ['6', '7']);
  });

  it('sugere nomes parecidos (erro de digitação ou abreviação)', () => {
    const [felpe, gus] = reconhecer(['Felpe', 'Gus'], jogadores);
    assert.equal(felpe.tipo === 'sugestao' && felpe.candidatos[0].idJogador, '5');
    assert.equal(gus.tipo === 'sugestao' && gus.candidatos[0].idJogador, '4');
  });

  it('marca como desconhecido quem não parece com ninguém', () => {
    const [ze] = reconhecer(['Zé'], jogadores);
    assert.equal(ze.tipo, 'desconhecido');
  });
});

/// <reference types="node" />
// Testes do dia de jogo: presença, apelidos, restrições, sorteio gravado e ajustes depois do sorteio.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { ID_MODALIDADE } from '../migracoes.ts';
import { criarBancoDeTeste } from './bancoTeste.ts';
import type { Banco } from './comum.ts';
import {
  criarDiaDeJogo,
  definirPresenca,
  definirTodos,
  listarApelidos,
  listarPresenca,
  marcarPresentes,
  obterDiaDeJogo,
  obterDiaEmAberto,
  salvarApelido,
} from './diasDeJogo.ts';
import { adicionarJogadorNovo, listarJogadoresDaPelada, removerJogadorDaPelada } from './jogadores.ts';
import { encerrarDiaDeJogo, iniciarPartida } from './partidas.ts';
import { criarPelada } from './peladas.ts';
import { criarRestricao, listarRestricoes, removerRestricao } from './restricoes.ts';
import { atualizarTime, moverJogador, obterResultado, realizarSorteio } from './sorteios.ts';
import type { Posicao } from '../../tipos/modelos';

let db: Banco;
let idPelada: string;
/** idJogador por nome, para os testes ficarem legíveis. */
let id: Record<string, string>;

function geradorComSemente(semente: number): () => number {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pelada de futsal com 3 goleiros e 17 de linha (20 jogadores). */
beforeEach(async () => {
  db = await criarBancoDeTeste();
  idPelada = await criarPelada(db, { nome: 'Quinta', idModalidadePadrao: ID_MODALIDADE.futsal, diaSemana: 4, horario: '19:00' });
  const linha: Posicao[] = ['ZAG', 'MEI', 'ATA'];
  for (let i = 1; i <= 20; i++) {
    const nome = `Jogador ${String(i).padStart(2, '0')}`;
    await adicionarJogadorNovo(db, idPelada, { nome, posicao: i <= 3 ? 'GOL' : linha[i % 3], convidado: false });
  }
  id = Object.fromEntries((await listarJogadoresDaPelada(db, idPelada)).map((j) => [j.nome, j.idJogador]));
});

async function novoDia(times = 4, data = '2026-11-19') {
  return criarDiaDeJogo(db, idPelada, { idModalidade: ID_MODALIDADE.futsal, quantidadeTimes: times, data });
}

async function marcar(idDia: string, quantos: number) {
  await marcarPresentes(db, idDia, Object.values(id).slice(0, quantos), 'manual');
}

describe('dia de jogo e presença', () => {
  it('cria o dia e aparece como dia em aberto da pelada', async () => {
    const idDia = await novoDia();
    const dia = await obterDiaDeJogo(db, idDia);
    assert.equal(dia?.status, 'presenca');
    assert.equal(dia?.jogadoresPorTime, 5);
    assert.equal((await obterDiaEmAberto(db, idPelada))?.idDiaDeJogo, idDia);
  });

  it('marca, desmarca e marca de novo sem duplicar', async () => {
    const idDia = await novoDia();
    const breno = id['Jogador 05'];
    await definirPresenca(db, idDia, breno, true);
    await definirPresenca(db, idDia, breno, true);
    await definirPresenca(db, idDia, breno, false);
    await definirPresenca(db, idDia, breno, true, 'lista');
    const presentes = (await listarPresenca(db, idDia)).filter((j) => j.presente);
    assert.equal(presentes.length, 1);
    assert.equal((await obterDiaDeJogo(db, idDia))?.totalPresentes, 1);
  });

  it('marcar e desmarcar todos', async () => {
    const idDia = await novoDia();
    await definirTodos(db, idDia, true);
    assert.equal((await obterDiaDeJogo(db, idDia))?.totalPresentes, 20);
    await definirTodos(db, idDia, false);
    assert.equal((await obterDiaDeJogo(db, idDia))?.totalPresentes, 0);
  });

  it('guarda apelidos sem repetir', async () => {
    await salvarApelido(db, id['Jogador 04'], 'Gugu');
    await salvarApelido(db, id['Jogador 04'], 'gugu');
    assert.deepEqual((await listarApelidos(db, idPelada)).get(id['Jogador 04']), ['Gugu']);
  });
});

describe('restrições', () => {
  it('cria, recusa par repetido (em qualquer ordem) e remove', async () => {
    const a = id['Jogador 04'];
    const b = id['Jogador 05'];
    const idR = await criarRestricao(db, idPelada, a, b, 'juntos');
    await assert.rejects(criarRestricao(db, idPelada, b, a, 'separados'), /Remova a regra antiga/);
    await assert.rejects(criarRestricao(db, idPelada, a, a, 'juntos'), /diferentes/);
    assert.equal((await listarRestricoes(db, idPelada)).length, 1);
    await removerRestricao(db, idR);
    assert.equal((await listarRestricoes(db, idPelada)).length, 0);
  });

  it('some da lista quando um dos jogadores sai da pelada', async () => {
    await criarRestricao(db, idPelada, id['Jogador 04'], id['Jogador 05'], 'separados');
    const [pj] = (await listarJogadoresDaPelada(db, idPelada)).filter((j) => j.nome === 'Jogador 04');
    await removerJogadorDaPelada(db, pj.idPeladaJogador);
    assert.equal((await listarRestricoes(db, idPelada)).length, 0);
  });
});

describe('sorteio gravado', () => {
  it('19 presentes em 4 times: grava 5, 5, 5, 4 e sinaliza o time sem goleiro', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 19);
    await realizarSorteio(db, idDia, geradorComSemente(1));
    const r = await obterResultado(db, idDia);
    assert.ok(r);
    assert.equal(r.dia.status, 'sorteado');
    assert.deepEqual(r.times.map((t) => t.jogadores.length).sort(), [4, 5, 5, 5]);
    assert.equal(r.times.filter((t) => !t.completo).length, 1);
    const semGoleiro = r.times.filter((t) => t.semGoleiro);
    assert.equal(semGoleiro.length, 1);
    assert.equal(semGoleiro[0].ordemGoleiro.length, semGoleiro[0].jogadores.length);
    assert.equal(r.reservas.length, 0);
  });

  it('ressortear substitui os times anteriores', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 20);
    await realizarSorteio(db, idDia, geradorComSemente(1));
    await realizarSorteio(db, idDia, geradorComSemente(2));
    const times = await db.getAllAsync<{ total: number }>('SELECT COUNT(*) AS total FROM Time');
    const escalacao = await db.getAllAsync<{ total: number }>('SELECT COUNT(*) AS total FROM Escalacao');
    assert.equal(times[0].total, 4);
    assert.equal(escalacao[0].total, 20);
  });

  it('não deixa ressortear um dia encerrado', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 20);
    await realizarSorteio(db, idDia, geradorComSemente(1));
    assert.equal((await obterResultado(db, idDia))?.motivoSemRessorteio, null);
    await encerrarDiaDeJogo(db, idDia);
    assert.match((await obterResultado(db, idDia))?.motivoSemRessorteio ?? '', /já foi encerrado/);
    await assert.rejects(realizarSorteio(db, idDia), /já foi encerrado/);
  });

  it('dia encerrado fica só para consulta: presença, times e partidas não mudam mais', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 20);
    await realizarSorteio(db, idDia, geradorComSemente(1));
    const r = (await obterResultado(db, idDia))!;
    const time = r.times[0];
    const jogador = time.jogadores[0];
    await encerrarDiaDeJogo(db, idDia);
    await assert.rejects(definirPresenca(db, idDia, jogador.idJogador, false), /só para consulta/);
    await assert.rejects(definirTodos(db, idDia, false), /só para consulta/);
    await assert.rejects(moverJogador(db, idDia, jogador.idJogador, r.times[1].idTime), /só para consulta/);
    await assert.rejects(
      atualizarTime(db, time.idTime, { nome: 'Outro', cor: time.cor, trocaGoleiro: 'partida', trocaGoleiroMinutos: null }),
      /só para consulta/,
    );
    await assert.rejects(iniciarPartida(db, idDia), /só para consulta/);
    // Nada mudou: o jogador continua no mesmo time.
    const depois = (await obterResultado(db, idDia))!;
    assert.ok(depois.times[0].jogadores.some((j) => j.idJogador === jogador.idJogador));
  });

  it('recusa sortear com menos presentes que times', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 3);
    await assert.rejects(realizarSorteio(db, idDia), /pelo menos 4 presentes/);
  });

  it('reserva justo: quem ficou de fora no dia anterior joga no dia seguinte', async () => {
    const dia1 = await novoDia(2, '2026-11-12');
    await marcar(dia1, 14); // 10 vagas: 4 reservas
    await realizarSorteio(db, dia1, geradorComSemente(3));
    const reservas = (await obterResultado(db, dia1))!.reservas.map((j) => j.idJogador);
    assert.equal(reservas.length, 4);

    const dia2 = await novoDia(2, '2026-11-19');
    await marcar(dia2, 14);
    await realizarSorteio(db, dia2, geradorComSemente(4));
    const reservas2 = (await obterResultado(db, dia2))!.reservas.map((j) => j.idJogador);
    for (const r of reservas) assert.ok(!reservas2.includes(r));
  });

  it('mover: vai para time com vaga, troca com alguém em time cheio e vai para a reserva', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 19);
    await realizarSorteio(db, idDia, geradorComSemente(5));
    let r = (await obterResultado(db, idDia))!;
    const incompleto = r.times.find((t) => !t.completo)!;
    const cheio = r.times.find((t) => t.completo)!;
    const outroCheio = r.times.find((t) => t.completo && t.idTime !== cheio.idTime)!;
    const jogador = cheio.jogadores[cheio.jogadores.length - 1];

    // Time com vaga: vai direto.
    await moverJogador(db, idDia, jogador.idJogador, incompleto.idTime);
    r = (await obterResultado(db, idDia))!;
    assert.equal(r.times.find((t) => t.idTime === incompleto.idTime)!.jogadores.length, 5);

    // Time cheio sem dizer com quem troca: recusa.
    const outro = r.times.find((t) => t.idTime === cheio.idTime)!.jogadores[0];
    await assert.rejects(moverJogador(db, idDia, outro.idJogador, outroCheio.idTime), /completo/);

    // Com troca: os dois trocam de lugar.
    const alvo = outroCheio.jogadores[0];
    await moverJogador(db, idDia, outro.idJogador, outroCheio.idTime, alvo.idJogador);
    r = (await obterResultado(db, idDia))!;
    assert.ok(r.times.find((t) => t.idTime === outroCheio.idTime)!.jogadores.some((j) => j.idJogador === outro.idJogador));
    assert.ok(r.times.find((t) => t.idTime === cheio.idTime)!.jogadores.some((j) => j.idJogador === alvo.idJogador));

    // Para a reserva.
    await moverJogador(db, idDia, alvo.idJogador, null);
    r = (await obterResultado(db, idDia))!;
    assert.deepEqual(r.reservas.map((j) => j.idJogador), [alvo.idJogador]);
  });

  it('a ordem do gol acompanha as mudanças do time', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 19);
    await realizarSorteio(db, idDia, geradorComSemente(6));
    let r = (await obterResultado(db, idDia))!;
    const semGoleiro = r.times.find((t) => t.semGoleiro)!;
    const comGoleiro = r.times.find((t) => !t.semGoleiro)!;
    const goleiro = comGoleiro.jogadores.find((j) => j.posicao === 'GOL')!;

    // Um goleiro chega: o time deixa de precisar de revezamento.
    await moverJogador(db, idDia, goleiro.idJogador, semGoleiro.idTime);
    r = (await obterResultado(db, idDia))!;
    assert.equal(r.times.find((t) => t.idTime === semGoleiro.idTime)!.semGoleiro, false);
    assert.equal(r.times.find((t) => t.idTime === semGoleiro.idTime)!.ordemGoleiro.length, 0);
    // O time que perdeu o goleiro ganha uma ordem com todos os jogadores.
    const ficouSem = r.times.find((t) => t.idTime === comGoleiro.idTime)!;
    assert.equal(ficouSem.semGoleiro, true);
    assert.equal(ficouSem.ordemGoleiro.length, ficouSem.jogadores.length);
  });

  it('edita nome, cor e regra do goleiro do time', async () => {
    const idDia = await novoDia();
    await marcar(idDia, 20);
    await realizarSorteio(db, idDia, geradorComSemente(7));
    const [time] = (await obterResultado(db, idDia))!.times;
    await atualizarTime(db, time.idTime, { nome: 'Os Brabos', cor: '#7C3AED', trocaGoleiro: 'minutos', trocaGoleiroMinutos: 5 });
    const [editado] = (await obterResultado(db, idDia))!.times;
    assert.equal(editado.nome, 'Os Brabos');
    assert.equal(editado.trocaGoleiroMinutos, 5);
    await assert.rejects(atualizarTime(db, time.idTime, { nome: ' ', cor: '#7C3AED', trocaGoleiro: 'partida', trocaGoleiroMinutos: null }), /nome/);
  });
});

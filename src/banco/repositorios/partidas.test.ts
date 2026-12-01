/// <reference types="node" />
// Testes das partidas: fila, placar pelos gols, gol contra, rodízio, cancelamento, resumo e encerramento.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import type { Posicao } from '../../tipos/modelos';
import { ID_MODALIDADE } from '../migracoes.ts';
import { criarBancoDeTeste } from './bancoTeste.ts';
import type { Banco } from './comum.ts';
import { criarDiaDeJogo, marcarPresentes, obterDiaDeJogo } from './diasDeJogo.ts';
import { adicionarJogadorNovo, listarJogadoresDaPelada } from './jogadores.ts';
import {
  cancelarPartida,
  definirOrdemDosTimes,
  encerrarDiaDeJogo,
  encerrarPartida,
  iniciarPartida,
  obterEstadoPartidas,
  obterResumoDoDia,
  registrarGol,
  removerGol,
  salvarRegrasRodizio,
} from './partidas.ts';
import { criarPelada } from './peladas.ts';
import { realizarSorteio } from './sorteios.ts';

let db: Banco;
let idDia: string;

/** Futsal com 20 presentes e 4 times sorteados. */
beforeEach(async () => {
  db = await criarBancoDeTeste();
  const idPelada = await criarPelada(db, { nome: 'Quinta', idModalidadePadrao: ID_MODALIDADE.futsal, diaSemana: null, horario: null });
  const linha: Posicao[] = ['ZAG', 'MEI', 'ATA'];
  for (let i = 1; i <= 20; i++) {
    await adicionarJogadorNovo(db, idPelada, { nome: `Jogador ${String(i).padStart(2, '0')}`, posicao: i <= 4 ? 'GOL' : linha[i % 3], convidado: false });
  }
  idDia = await criarDiaDeJogo(db, idPelada, { idModalidade: ID_MODALIDADE.futsal, quantidadeTimes: 4, data: '2026-12-03' });
  await marcarPresentes(db, idDia, (await listarJogadoresDaPelada(db, idPelada)).map((j) => j.idJogador), 'manual');
  await realizarSorteio(db, idDia);
});

const estado = async () => (await obterEstadoPartidas(db, idDia))!;
const nomes = (lista: { nome: string }[]) => lista.map((t) => t.nome);

describe('partidas', () => {
  it('antes da primeira partida: Time A e B em campo, C e D na fila', async () => {
    const e = await estado();
    assert.deepEqual(nomes(e.emCampo), ['Time A', 'Time B']);
    assert.deepEqual(nomes(e.fila), ['Time C', 'Time D']);
    assert.equal(e.aberta, null);
  });

  it('placar vem dos gols; gol contra conta para o outro time; gol pode ser desfeito', async () => {
    const idPartida = await iniciarPartida(db, idDia);
    let e = await estado();
    const { timeA, timeB } = e.aberta!;
    assert.equal(e.dia.status, 'emAndamento');

    await registrarGol(db, idPartida, timeA.idTime, timeA.jogadores[0].idJogador, false, 30);
    await registrarGol(db, idPartida, timeA.idTime, null, false, 60); // sem autor
    await registrarGol(db, idPartida, timeB.idTime, timeA.jogadores[1].idJogador, true, 90); // contra
    e = await estado();
    assert.equal(e.aberta!.timeA.gols, 2);
    assert.equal(e.aberta!.timeB.gols, 1);

    await removerGol(db, e.aberta!.gols[1].idGol);
    assert.equal((await estado()).aberta!.timeA.gols, 1);
  });

  it('não deixa começar outra partida com uma em andamento, nem marcar gol de time de fora', async () => {
    const idPartida = await iniciarPartida(db, idDia);
    await assert.rejects(iniciarPartida(db, idDia), /em andamento/);
    const fora = (await estado()).fila[0];
    await assert.rejects(registrarGol(db, idPartida, fora.idTime, null, false, 0), /não está nesta partida/);
  });

  it('ganhou fica: vencedor continua, perdedor vai para o fim da fila', async () => {
    const id1 = await iniciarPartida(db, idDia);
    const { timeA } = (await estado()).aberta!;
    await registrarGol(db, id1, timeA.idTime, null, false, 10);
    await encerrarPartida(db, id1);
    const e = await estado();
    assert.deepEqual(nomes(e.emCampo).sort(), ['Time A', 'Time C']);
    assert.deepEqual(nomes(e.fila), ['Time D', 'Time B']);
    assert.equal(e.encerradas[0].idTimeVencedor, timeA.idTime);
  });

  it('empate com "ganhou fica": fica quem o organizador escolher', async () => {
    const id1 = await iniciarPartida(db, idDia);
    const { timeB } = (await estado()).aberta!;
    await encerrarPartida(db, id1, timeB.idTime);
    const e = await estado();
    assert.deepEqual(nomes(e.emCampo).sort(), ['Time B', 'Time C']);
    assert.equal(e.encerradas[0].idTimeVencedor, null);
  });

  it('"os dois saem" e a ordem manual dos times', async () => {
    await salvarRegrasRodizio(db, idDia, { regraRodizio: 'doisSaem', limiteGols: 2, limiteMinutos: 10 });
    const ids = (await estado()).emCampo.concat((await estado()).fila).map((t) => t.idTime);
    await definirOrdemDosTimes(db, idDia, [ids[3], ids[2], ids[1], ids[0]]); // D e C em campo
    const id1 = await iniciarPartida(db, idDia);
    assert.deepEqual(nomes([(await estado()).aberta!.timeA, (await estado()).aberta!.timeB]).sort(), ['Time C', 'Time D']);
    await encerrarPartida(db, id1);
    const e = await estado();
    assert.deepEqual(nomes(e.emCampo).sort(), ['Time A', 'Time B']);
    assert.equal(e.limiteGols, 2);
  });

  it('cancelar partida apaga os gols dela e libera o ressorteio', async () => {
    const id1 = await iniciarPartida(db, idDia);
    const { timeA } = (await estado()).aberta!;
    await registrarGol(db, id1, timeA.idTime, null, false, 5);
    await cancelarPartida(db, id1);
    const e = await estado();
    assert.equal(e.aberta, null);
    assert.equal(e.encerradas.length, 0);
    await realizarSorteio(db, idDia); // não pode dar erro de chave estrangeira
  });

  it('resumo junta as partidas encerradas e o dia pode ser encerrado', async () => {
    const id1 = await iniciarPartida(db, idDia);
    const { timeA } = (await estado()).aberta!;
    await registrarGol(db, id1, timeA.idTime, timeA.jogadores[0].idJogador, false, 10);
    await registrarGol(db, id1, timeA.idTime, timeA.jogadores[0].idJogador, false, 20);
    await encerrarPartida(db, id1);
    const id2 = await iniciarPartida(db, idDia);
    await assert.rejects(encerrarDiaDeJogo(db, idDia), /em andamento/);
    await encerrarPartida(db, id2);

    const r = (await obterResumoDoDia(db, idDia))!;
    assert.equal(r.partidas.length, 2);
    assert.equal(r.gols.filter((g) => g.autor === timeA.jogadores[0].nome).length, 2);
    await encerrarDiaDeJogo(db, idDia);
    assert.equal((await obterDiaDeJogo(db, idDia))?.status, 'encerrado');
    await assert.rejects(iniciarPartida(db, idDia), /encerrado/);
  });
});

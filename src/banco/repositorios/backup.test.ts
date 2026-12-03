/// <reference types="node" />
// Testes do histórico, das preferências e do backup (ida e volta pelo JSON).
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import type { Posicao } from '../../tipos/modelos';
import { ID_MODALIDADE } from '../migracoes.ts';
import { contarBackup, gerarBackup, lerArquivoBackup, restaurarBackup, TABELAS_BACKUP } from './backup.ts';
import { criarBancoDeTeste } from './bancoTeste.ts';
import type { Banco } from './comum.ts';
import { lerPreferencias, salvarConfiguracao, salvarPreferencia } from './configuracoes.ts';
import { criarDiaDeJogo, excluirDiaDeJogo, marcarPresentes } from './diasDeJogo.ts';
import { listarHistorico } from './historico.ts';
import { adicionarJogadorNovo, listarJogadoresDaPelada } from './jogadores.ts';
import { encerrarPartida, iniciarPartida, obterEstadoPartidas, registrarGol } from './partidas.ts';
import { criarPelada } from './peladas.ts';
import { realizarSorteio } from './sorteios.ts';

let db: Banco;
let idPelada: string;
let idDia: string;

/** Uma pelada de futsal com 10 jogadores, 2 dias de jogo e uma partida 1 × 0 no segundo. */
beforeEach(async () => {
  db = await criarBancoDeTeste();
  idPelada = await criarPelada(db, { nome: 'Quinta', idModalidadePadrao: ID_MODALIDADE.futsal, diaSemana: 4, horario: '20:00' });
  const linha: Posicao[] = ['ZAG', 'MEI', 'ATA'];
  for (let i = 1; i <= 10; i++) {
    await adicionarJogadorNovo(db, idPelada, { nome: `Jogador ${String(i).padStart(2, '0')}`, posicao: i <= 2 ? 'GOL' : linha[i % 3], convidado: false });
  }
  const ids = (await listarJogadoresDaPelada(db, idPelada)).map((j) => j.idJogador);
  await criarDiaDeJogo(db, idPelada, { idModalidade: ID_MODALIDADE.futsal, quantidadeTimes: 2, data: '2026-11-26' });
  idDia = await criarDiaDeJogo(db, idPelada, { idModalidade: ID_MODALIDADE.futsal, quantidadeTimes: 2, data: '2026-12-03' });
  await marcarPresentes(db, idDia, ids, 'manual');
  await realizarSorteio(db, idDia);
  await iniciarPartida(db, idDia);
  const aberta = (await obterEstadoPartidas(db, idDia))!.aberta!;
  const timeA = aberta.timeA;
  await registrarGol(db, aberta.idPartida, timeA.idTime, timeA.jogadores[0].idJogador, false, 30);
  await encerrarPartida(db, aberta.idPartida, null);
});

describe('histórico', () => {
  it('lista os dias do mais novo para o mais antigo, com os números do dia', async () => {
    const lista = await listarHistorico(db);
    assert.deepEqual(lista.map((d) => d.data), ['2026-12-03', '2026-11-26']);
    assert.equal(lista[0].nomePelada, 'Quinta');
    assert.equal(lista[0].totalPresentes, 10);
    assert.equal(lista[0].totalTimes, 2);
    assert.equal(lista[0].totalPartidas, 1);
    assert.equal(lista[0].totalGols, 1);
    assert.equal(lista[1].totalPresentes, 0);
  });

  it('filtra por pelada e esconde dias excluídos', async () => {
    const outra = await criarPelada(db, { nome: 'Sábado', idModalidadePadrao: ID_MODALIDADE.fut7, diaSemana: null, horario: null });
    await adicionarJogadorNovo(db, outra, { nome: 'Fulano', posicao: 'MEI', convidado: false });
    await criarDiaDeJogo(db, outra, { idModalidade: ID_MODALIDADE.fut7, quantidadeTimes: 2, data: '2026-12-05' });
    assert.equal((await listarHistorico(db)).length, 3);
    assert.equal((await listarHistorico(db, outra)).length, 1);
    await excluirDiaDeJogo(db, idDia);
    assert.deepEqual((await listarHistorico(db, idPelada)).map((d) => d.data), ['2026-11-26']);
  });
});

describe('preferências', () => {
  it('começam ligadas e guardam a escolha', async () => {
    assert.deepEqual(await lerPreferencias(db), { somCronometro: true, telaLigada: true, ultimoBackupEm: null });
    await salvarPreferencia(db, 'somCronometro', false);
    await salvarConfiguracao(db, 'ultimoBackupEm', '2026-12-02T10:00:00.000Z');
    assert.deepEqual(await lerPreferencias(db), { somCronometro: false, telaLigada: true, ultimoBackupEm: '2026-12-02T10:00:00.000Z' });
  });
});

describe('backup', () => {
  it('ida e volta: restaurar num banco vazio devolve exatamente os mesmos dados', async () => {
    const arquivo = lerArquivoBackup(JSON.stringify(await gerarBackup(db)));
    assert.deepEqual(contarBackup(arquivo), { peladas: 1, jogadores: 10, diasDeJogo: 2, partidas: 1 });

    const novo = await criarBancoDeTeste();
    await restaurarBackup(novo, arquivo);
    for (const tabela of TABELAS_BACKUP) {
      const ordem = tabela === 'Configuracao' ? 'chave' : `id${tabela}`;
      const antes = await db.getAllAsync(`SELECT * FROM ${tabela} ORDER BY ${ordem}`);
      const depois = await novo.getAllAsync(`SELECT * FROM ${tabela} ORDER BY ${ordem}`);
      assert.deepEqual(depois, antes, tabela);
    }
    assert.equal((await listarHistorico(novo))[0].totalGols, 1);
  });

  it('restaurar substitui tudo o que havia antes', async () => {
    const vazio = await gerarBackup(await criarBancoDeTeste());
    await restaurarBackup(db, vazio);
    assert.equal((await listarHistorico(db)).length, 0);
    assert.equal((await db.getAllAsync('SELECT * FROM Jogador')).length, 0);
    assert.equal((await db.getAllAsync('SELECT * FROM Modalidade')).length, 3);
  });

  it('recusa arquivos que não são backup e não mexe nos dados', async () => {
    assert.throws(() => lerArquivoBackup('isso não é json'), /não é um backup/);
    assert.throws(() => lerArquivoBackup('{"app":"outro"}'), /não é um backup/);
    const semGols = { ...(await gerarBackup(db)) } as Record<string, unknown>;
    semGols.tabelas = { ...(semGols.tabelas as object), Gol: undefined };
    assert.throws(() => lerArquivoBackup(JSON.stringify(semGols)), /Gol/);
    const futuro = { ...(await gerarBackup(db)), versaoBanco: 99 };
    assert.throws(() => lerArquivoBackup(JSON.stringify(futuro)), /mais nova/);
  });

  it('se uma linha falhar no meio, nada muda (transação)', async () => {
    const arquivo = await gerarBackup(db);
    arquivo.tabelas.Gol = [{ ...arquivo.tabelas.Gol[0], idPartida: 'nao-existe' }];
    await assert.rejects(() => restaurarBackup(db, arquivo));
    assert.equal((await listarHistorico(db)).length, 2);
  });

  it('recusa colunas que não existem no banco', async () => {
    const arquivo = await gerarBackup(db);
    arquivo.tabelas.Jogador[0] = { ...arquivo.tabelas.Jogador[0], apelidoSecreto: 'x' };
    await assert.rejects(() => restaurarBackup(db, arquivo), /apelidoSecreto/);
  });
});

// Grava o resultado do sorteio e as mudanças feitas depois (editar time, mover jogador, ordem do gol).
// A lógica de "quem vai para qual time" fica em src/sorteio/sorteio.ts; aqui só lemos e gravamos.

import type { Posicao, TrocaGoleiro } from '../../tipos/modelos';
import { ordenarPorPosicao, sortearOrdemGoleiro, sortearTimes } from '../../sorteio/sorteio.ts';
import { compararNomes, limparNome } from '../../dominio/texto.ts';
import { gerarId } from '../id.ts';
import { agoraIso, ErroValidacao, type Banco } from './comum.ts';
import { exigirDiaNaoEncerrado, listarPresenca, MENSAGEM_DIA_ENCERRADO, obterDiaDeJogo, type ResumoDiaDeJogo } from './diasDeJogo.ts';
import { listarRestricoes } from './restricoes.ts';

export interface JogadorEscalado {
  idJogador: string;
  nome: string;
  posicao: Posicao;
  ordemGoleiro: number | null;
}

export interface TimeDoDia {
  idTime: string;
  nome: string;
  cor: string;
  ordem: number;
  trocaGoleiro: TrocaGoleiro;
  trocaGoleiroMinutos: number | null;
  /** Ordenados por posição e, na mesma posição, por nome. */
  jogadores: JogadorEscalado[];
  vagas: number;
  completo: boolean;
  semGoleiro: boolean;
  /** Ordem de revezamento no gol; vazia quando o time tem goleiro. */
  ordemGoleiro: JogadorEscalado[];
}

export interface ResultadoDoDia {
  dia: ResumoDiaDeJogo;
  times: TimeDoDia[];
  reservas: JogadorEscalado[];
  /** Por que os times não podem mais ser sorteados de novo (null = pode ressortear). */
  motivoSemRessorteio: string | null;
}

/**
 * Ressortear só vale antes de o dia ter partidas e enquanto ele não foi encerrado,
 * senão os placares e o resumo ficariam sem os times de quem jogou.
 */
async function motivoSemRessorteio(db: Banco, dia: ResumoDiaDeJogo): Promise<string | null> {
  if (dia.status === 'encerrado') {
    return MENSAGEM_DIA_ENCERRADO;
  }
  const partidas = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM Partida WHERE idDiaDeJogo = ? AND excluidoEm IS NULL',
    dia.idDiaDeJogo,
  );
  if (partidas && partidas.total > 0) {
    return 'Este dia já tem partidas registradas, então os times não podem mais ser sorteados de novo.';
  }
  return null;
}

export interface DadosTime {
  nome: string;
  cor: string;
  trocaGoleiro: TrocaGoleiro;
  trocaGoleiroMinutos: number | null;
}

async function exigirDia(db: Banco, idDiaDeJogo: string): Promise<ResumoDiaDeJogo> {
  const dia = await obterDiaDeJogo(db, idDiaDeJogo);
  if (!dia) throw new ErroValidacao('Esse dia de jogo não existe mais.');
  return dia;
}

/** Quem ficou de reserva no último dia de jogo sorteado da mesma pelada (regra do reserva justo). */
async function reservasDoDiaAnterior(db: Banco, dia: ResumoDiaDeJogo): Promise<string[]> {
  const linhas = await db.getAllAsync<{ idJogador: string }>(
    `SELECT e.idJogador FROM Escalacao e
     WHERE e.idTime IS NULL AND e.idDiaDeJogo = (
       SELECT d.idDiaDeJogo FROM DiaDeJogo d
       WHERE d.idPelada = ? AND d.idDiaDeJogo <> ? AND d.excluidoEm IS NULL
         AND EXISTS (SELECT 1 FROM Escalacao x WHERE x.idDiaDeJogo = d.idDiaDeJogo)
         AND (d.data < ? OR (d.data = ? AND d.criadoEm < (SELECT criadoEm FROM DiaDeJogo WHERE idDiaDeJogo = ?)))
       ORDER BY d.data DESC, d.criadoEm DESC LIMIT 1
     )`,
    dia.idPelada,
    dia.idDiaDeJogo,
    dia.data,
    dia.data,
    dia.idDiaDeJogo,
  );
  return linhas.map((l) => l.idJogador);
}

/**
 * Sorteia os times com os presentes do dia e grava o resultado.
 * Ressortear apaga os times anteriores do dia: só o último sorteio fica no histórico.
 * Devolve os avisos do sorteio (ex.: uma restrição que não deu para cumprir).
 */
export async function realizarSorteio(db: Banco, idDiaDeJogo: string, aleatorio?: () => number): Promise<{ avisos: string[] }> {
  const dia = await exigirDia(db, idDiaDeJogo);
  const bloqueio = await motivoSemRessorteio(db, dia);
  if (bloqueio) throw new ErroValidacao(bloqueio);
  const presentes = (await listarPresenca(db, idDiaDeJogo)).filter((j) => j.presente === 1);
  if (presentes.length < dia.quantidadeTimes) {
    throw new ErroValidacao(`Marque pelo menos ${dia.quantidadeTimes} presentes para sortear ${dia.quantidadeTimes} times.`);
  }

  const resultado = sortearTimes({
    jogadores: presentes.map((p) => ({ idJogador: p.idJogador, nome: p.nome, posicao: p.posicao })),
    quantidadeTimes: dia.quantidadeTimes,
    jogadoresPorTime: dia.jogadoresPorTime,
    restricoes: await listarRestricoes(db, dia.idPelada),
    reservasAnteriores: await reservasDoDiaAnterior(db, dia),
    aleatorio,
  });

  await db.withTransactionAsync(async () => {
    // Partidas canceladas (exclusão lógica) ainda apontam para os times antigos; saem junto com eles.
    await db.runAsync('DELETE FROM Gol WHERE idPartida IN (SELECT idPartida FROM Partida WHERE idDiaDeJogo = ?)', idDiaDeJogo);
    await db.runAsync('DELETE FROM Partida WHERE idDiaDeJogo = ?', idDiaDeJogo);
    await db.runAsync('DELETE FROM Escalacao WHERE idDiaDeJogo = ?', idDiaDeJogo);
    await db.runAsync('DELETE FROM Time WHERE idDiaDeJogo = ?', idDiaDeJogo);

    for (const time of resultado.times) {
      const idTime = gerarId();
      await db.runAsync(
        'INSERT INTO Time (idTime, idDiaDeJogo, nome, cor, ordem) VALUES (?, ?, ?, ?, ?)',
        idTime,
        idDiaDeJogo,
        time.nome,
        time.cor,
        time.ordem,
      );
      for (const j of time.jogadores) {
        const posicaoNoGol = time.ordemGoleiro.indexOf(j.idJogador);
        await db.runAsync(
          'INSERT INTO Escalacao (idEscalacao, idDiaDeJogo, idJogador, idTime, ordemGoleiro) VALUES (?, ?, ?, ?, ?)',
          gerarId(),
          idDiaDeJogo,
          j.idJogador,
          idTime,
          posicaoNoGol >= 0 ? posicaoNoGol + 1 : null,
        );
      }
    }
    for (const r of resultado.reservas) {
      await db.runAsync(
        'INSERT INTO Escalacao (idEscalacao, idDiaDeJogo, idJogador, idTime) VALUES (?, ?, ?, NULL)',
        gerarId(),
        idDiaDeJogo,
        r.idJogador,
      );
    }
    await db.runAsync(
      `UPDATE DiaDeJogo SET status = CASE WHEN status = 'presenca' THEN 'sorteado' ELSE status END, atualizadoEm = ?
       WHERE idDiaDeJogo = ?`,
      agoraIso(),
      idDiaDeJogo,
    );
  });

  return { avisos: resultado.avisos };
}

/** Os times do dia como estão agora, com as sinalizações calculadas na hora. */
export async function obterResultado(db: Banco, idDiaDeJogo: string): Promise<ResultadoDoDia | null> {
  const dia = await obterDiaDeJogo(db, idDiaDeJogo);
  if (!dia) return null;

  const times = await db.getAllAsync<Omit<TimeDoDia, 'jogadores' | 'vagas' | 'completo' | 'semGoleiro' | 'ordemGoleiro'>>(
    `SELECT idTime, nome, cor, ordem, trocaGoleiro, trocaGoleiroMinutos
     FROM Time WHERE idDiaDeJogo = ? AND excluidoEm IS NULL ORDER BY ordem`,
    idDiaDeJogo,
  );
  // A posição vem do vínculo com a pelada (mesmo que o jogador tenha saído dela depois do sorteio).
  const escalados = await db.getAllAsync<JogadorEscalado & { idTime: string | null }>(
    `SELECT e.idJogador, j.nome, COALESCE(pj.posicao, 'MEI') AS posicao, e.ordemGoleiro, e.idTime
     FROM Escalacao e
     JOIN Jogador j ON j.idJogador = e.idJogador
     LEFT JOIN PeladaJogador pj ON pj.idJogador = e.idJogador AND pj.idPelada = ?
     WHERE e.idDiaDeJogo = ? AND e.excluidoEm IS NULL`,
    dia.idPelada,
    idDiaDeJogo,
  );
  const semTime = ({ idTime: _idTime, ...j }: JogadorEscalado & { idTime: string | null }): JogadorEscalado => j;

  return {
    dia,
    motivoSemRessorteio: await motivoSemRessorteio(db, dia),
    times: times.map((t) => {
      const jogadores = ordenarPorPosicao(escalados.filter((e) => e.idTime === t.idTime).map(semTime));
      const semGoleiro = !jogadores.some((j) => j.posicao === 'GOL');
      return {
        ...t,
        jogadores,
        vagas: dia.jogadoresPorTime,
        completo: jogadores.length >= dia.jogadoresPorTime,
        semGoleiro,
        ordemGoleiro: semGoleiro ? ordenarPelaOrdemDoGol(jogadores) : [],
      };
    }),
    reservas: ordenarPorPosicao(escalados.filter((e) => e.idTime === null).map(semTime)),
  };
}

function ordenarPelaOrdemDoGol(jogadores: JogadorEscalado[]): JogadorEscalado[] {
  return [...jogadores].sort(
    (a, b) => (a.ordemGoleiro ?? Infinity) - (b.ordemGoleiro ?? Infinity) || compararNomes(a.nome, b.nome),
  );
}

/**
 * Depois de mudar quem está no time, acerta a ordem do gol: se o time tem goleiro, não há ordem;
 * se não tem, mantém a ordem de quem já estava e coloca quem chegou no fim.
 */
async function recalcularOrdemGoleiro(db: Banco, idTime: string) {
  const membros = await db.getAllAsync<{ idEscalacao: string; posicao: Posicao; ordemGoleiro: number | null; nome: string }>(
    `SELECT e.idEscalacao, COALESCE(pj.posicao, 'MEI') AS posicao, e.ordemGoleiro, j.nome
     FROM Escalacao e
     JOIN Time t ON t.idTime = e.idTime
     JOIN DiaDeJogo d ON d.idDiaDeJogo = t.idDiaDeJogo
     JOIN Jogador j ON j.idJogador = e.idJogador
     LEFT JOIN PeladaJogador pj ON pj.idJogador = e.idJogador AND pj.idPelada = d.idPelada
     WHERE e.idTime = ?`,
    idTime,
  );
  const temGoleiro = membros.some((m) => m.posicao === 'GOL');
  const ordenados = [...membros].sort(
    (a, b) => (a.ordemGoleiro ?? Infinity) - (b.ordemGoleiro ?? Infinity) || compararNomes(a.nome, b.nome),
  );
  for (const [i, m] of ordenados.entries()) {
    await db.runAsync('UPDATE Escalacao SET ordemGoleiro = ? WHERE idEscalacao = ?', temGoleiro ? null : i + 1, m.idEscalacao);
  }
}

/**
 * Move um jogador para outro time (ou para a reserva, com idTimeDestino = null).
 * Se o time de destino estiver completo, é preciso dizer com quem ele troca de lugar.
 */
export async function moverJogador(
  db: Banco,
  idDiaDeJogo: string,
  idJogador: string,
  idTimeDestino: string | null,
  idJogadorTroca?: string,
): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  const dia = await exigirDia(db, idDiaDeJogo);
  const origem = await db.getFirstAsync<{ idTime: string | null }>(
    'SELECT idTime FROM Escalacao WHERE idDiaDeJogo = ? AND idJogador = ?',
    idDiaDeJogo,
    idJogador,
  );
  if (!origem) throw new ErroValidacao('Esse jogador não está neste sorteio.');
  if (origem.idTime === idTimeDestino) return;

  if (idTimeDestino !== null && !idJogadorTroca) {
    const ocupacao = await db.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM Escalacao WHERE idTime = ?',
      idTimeDestino,
    );
    if ((ocupacao?.total ?? 0) >= dia.jogadoresPorTime) {
      throw new ErroValidacao('Esse time já está completo. Escolha com quem ele troca de lugar.', 'troca');
    }
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE Escalacao SET idTime = ?, ordemGoleiro = NULL, atualizadoEm = ? WHERE idDiaDeJogo = ? AND idJogador = ?',
      idTimeDestino,
      agoraIso(),
      idDiaDeJogo,
      idJogador,
    );
    if (idJogadorTroca) {
      await db.runAsync(
        'UPDATE Escalacao SET idTime = ?, ordemGoleiro = NULL, atualizadoEm = ? WHERE idDiaDeJogo = ? AND idJogador = ?',
        origem.idTime,
        agoraIso(),
        idDiaDeJogo,
        idJogadorTroca,
      );
    }
    for (const idTime of [origem.idTime, idTimeDestino]) {
      if (idTime) await recalcularOrdemGoleiro(db, idTime);
    }
  });
}

export async function atualizarTime(db: Banco, idTime: string, dados: DadosTime): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idTime });
  const nome = limparNome(dados.nome);
  if (!nome) throw new ErroValidacao('Dê um nome para o time.', 'nome');
  if (nome.length > 20) throw new ErroValidacao('Use um nome com até 20 letras.', 'nome');
  if (!/^#[0-9a-f]{6}$/i.test(dados.cor)) throw new ErroValidacao('Cor inválida.');
  const minutos = dados.trocaGoleiro === 'minutos' ? dados.trocaGoleiroMinutos : null;
  if (dados.trocaGoleiro === 'minutos' && (!minutos || minutos < 1 || minutos > 60)) {
    throw new ErroValidacao('Escolha de 1 a 60 minutos.', 'trocaGoleiroMinutos');
  }
  await db.runAsync(
    'UPDATE Time SET nome = ?, cor = ?, trocaGoleiro = ?, trocaGoleiroMinutos = ?, atualizadoEm = ? WHERE idTime = ?',
    nome,
    dados.cor,
    dados.trocaGoleiro,
    minutos,
    agoraIso(),
    idTime,
  );
}

/** Grava a ordem do gol na sequência recebida (ids dos jogadores). */
export async function definirOrdemGoleiro(db: Banco, idTime: string, idsJogadores: readonly string[]): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idTime });
  await db.withTransactionAsync(async () => {
    for (const [i, idJogador] of idsJogadores.entries()) {
      await db.runAsync('UPDATE Escalacao SET ordemGoleiro = ? WHERE idTime = ? AND idJogador = ?', i + 1, idTime, idJogador);
    }
  });
}

/** Botão "Sortear ordem": embaralha quem vai para o gol primeiro. */
export async function sortearNovaOrdemGoleiro(db: Banco, idTime: string, aleatorio?: () => number): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idTime });
  const membros = await db.getAllAsync<{ idJogador: string; nome: string; posicao: Posicao }>(
    'SELECT e.idJogador, j.nome, \'MEI\' AS posicao FROM Escalacao e JOIN Jogador j ON j.idJogador = e.idJogador WHERE e.idTime = ?',
    idTime,
  );
  await definirOrdemGoleiro(db, idTime, sortearOrdemGoleiro(membros, aleatorio));
}

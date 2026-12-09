// Partidas do dia: fila de times, placar (calculado pelos gols), gols, resumo e encerramento.
// Lembrete do modelo: a Partida não guarda placar; o placar é a contagem das linhas de Gol.

import type { Posicao, RegraRodizio } from '../../tipos/modelos';
import { proximaRodada } from '../../dominio/rodizio.ts';
import { gerarId } from '../id.ts';
import { agoraIso, ErroValidacao, type Banco } from './comum.ts';
import { exigirDiaNaoEncerrado, obterDiaDeJogo, type ResumoDiaDeJogo } from './diasDeJogo.ts';

export interface TimeNaPartida {
  idTime: string;
  nome: string;
  cor: string;
  gols: number;
  jogadores: { idJogador: string; nome: string; posicao: Posicao }[];
}

export interface GolRegistrado {
  idGol: string;
  idTime: string;
  idJogador: string | null;
  nomeAutor: string | null;
  contra: 0 | 1;
  momentoSegundos: number;
}

export interface PartidaAberta {
  idPartida: string;
  numero: number;
  iniciadaEm: string;
  timeA: TimeNaPartida;
  timeB: TimeNaPartida;
  gols: GolRegistrado[];
}

export interface PartidaEncerrada {
  idPartida: string;
  numero: number;
  timeA: { idTime: string; nome: string; cor: string; gols: number };
  timeB: { idTime: string; nome: string; cor: string; gols: number };
  idTimeVencedor: string | null;
}

export interface TimeSimples {
  idTime: string;
  nome: string;
  cor: string;
}

export interface EstadoPartidas {
  dia: ResumoDiaDeJogo;
  regraRodizio: RegraRodizio;
  limiteGols: number | null;
  limiteMinutos: number | null;
  /** Quem joga (ou está jogando) a partida atual. */
  emCampo: TimeSimples[];
  /** Quem espera, na ordem de entrada. */
  fila: TimeSimples[];
  aberta: PartidaAberta | null;
  encerradas: PartidaEncerrada[];
}

export interface RegrasRodizio {
  regraRodizio: RegraRodizio;
  limiteGols: number | null;
  limiteMinutos: number | null;
}

interface LinhaTime extends TimeSimples {
  ordem: number;
  posicaoFila: number | null;
}

async function listarTimes(db: Banco, idDiaDeJogo: string): Promise<LinhaTime[]> {
  return db.getAllAsync<LinhaTime>(
    'SELECT idTime, nome, cor, ordem, posicaoFila FROM Time WHERE idDiaDeJogo = ? AND excluidoEm IS NULL ORDER BY ordem',
    idDiaDeJogo,
  );
}

/**
 * Quem está em campo e quem está na fila. Logo depois do sorteio todos os times estão sem posição:
 * nesse caso, Time A e Time B começam em campo e os outros esperam na ordem do sorteio.
 */
function separarCampoEFila(times: LinhaTime[]): { emCampo: LinhaTime[]; fila: LinhaTime[] } {
  const semPosicao = times.filter((t) => t.posicaoFila === null);
  if (semPosicao.length === times.length) return { emCampo: times.slice(0, 2), fila: times.slice(2) };
  return {
    emCampo: semPosicao,
    fila: times.filter((t) => t.posicaoFila !== null).sort((a, b) => a.posicaoFila! - b.posicaoFila!),
  };
}

const simples = ({ idTime, nome, cor }: TimeSimples): TimeSimples => ({ idTime, nome, cor });

async function golsDaPartida(db: Banco, idPartida: string): Promise<GolRegistrado[]> {
  return db.getAllAsync<GolRegistrado>(
    `SELECT g.idGol, g.idTime, g.idJogador, j.nome AS nomeAutor, g.contra, g.momentoSegundos
     FROM Gol g LEFT JOIN Jogador j ON j.idJogador = g.idJogador
     WHERE g.idPartida = ? AND g.excluidoEm IS NULL
     ORDER BY g.momentoSegundos, g.criadoEm`,
    idPartida,
  );
}

async function jogadoresDoTime(db: Banco, idTime: string, idPelada: string) {
  return db.getAllAsync<{ idJogador: string; nome: string; posicao: Posicao }>(
    `SELECT e.idJogador, j.nome, COALESCE(pj.posicao, 'MEI') AS posicao
     FROM Escalacao e
     JOIN Jogador j ON j.idJogador = e.idJogador
     LEFT JOIN PeladaJogador pj ON pj.idJogador = e.idJogador AND pj.idPelada = ?
     WHERE e.idTime = ?
     ORDER BY j.nome`,
    idPelada,
    idTime,
  );
}

/** Tudo o que a tela de partidas precisa. */
export async function obterEstadoPartidas(db: Banco, idDiaDeJogo: string): Promise<EstadoPartidas | null> {
  const dia = await obterDiaDeJogo(db, idDiaDeJogo);
  if (!dia) return null;
  const regras = await db.getFirstAsync<RegrasRodizio>(
    'SELECT regraRodizio, limiteGols, limiteMinutos FROM DiaDeJogo WHERE idDiaDeJogo = ?',
    idDiaDeJogo,
  );
  const times = await listarTimes(db, idDiaDeJogo);
  const porId = new Map(times.map((t) => [t.idTime, t]));
  const { emCampo, fila } = separarCampoEFila(times);

  const partidas = await db.getAllAsync<{
    idPartida: string;
    numero: number;
    idTimeA: string;
    idTimeB: string;
    idTimeVencedor: string | null;
    iniciadaEm: string;
    encerradaEm: string | null;
    golsA: number;
    golsB: number;
  }>(
    `SELECT p.idPartida, p.numero, p.idTimeA, p.idTimeB, p.idTimeVencedor, p.iniciadaEm, p.encerradaEm,
            (SELECT COUNT(*) FROM Gol g WHERE g.idPartida = p.idPartida AND g.idTime = p.idTimeA AND g.excluidoEm IS NULL) AS golsA,
            (SELECT COUNT(*) FROM Gol g WHERE g.idPartida = p.idPartida AND g.idTime = p.idTimeB AND g.excluidoEm IS NULL) AS golsB
     FROM Partida p WHERE p.idDiaDeJogo = ? AND p.excluidoEm IS NULL ORDER BY p.numero`,
    idDiaDeJogo,
  );

  const time = (id: string, gols: number) => {
    const t = porId.get(id);
    return { idTime: id, nome: t?.nome ?? 'Time removido', cor: t?.cor ?? '#9AA09A', gols };
  };

  let aberta: PartidaAberta | null = null;
  const linhaAberta = partidas.find((p) => p.encerradaEm === null);
  if (linhaAberta) {
    aberta = {
      idPartida: linhaAberta.idPartida,
      numero: linhaAberta.numero,
      iniciadaEm: linhaAberta.iniciadaEm,
      timeA: { ...time(linhaAberta.idTimeA, linhaAberta.golsA), jogadores: await jogadoresDoTime(db, linhaAberta.idTimeA, dia.idPelada) },
      timeB: { ...time(linhaAberta.idTimeB, linhaAberta.golsB), jogadores: await jogadoresDoTime(db, linhaAberta.idTimeB, dia.idPelada) },
      gols: await golsDaPartida(db, linhaAberta.idPartida),
    };
  }

  return {
    dia,
    regraRodizio: regras?.regraRodizio ?? 'ganhouFica',
    limiteGols: regras?.limiteGols ?? null,
    limiteMinutos: regras?.limiteMinutos ?? null,
    emCampo: emCampo.map(simples),
    fila: fila.map(simples),
    aberta,
    encerradas: partidas
      .filter((p) => p.encerradaEm !== null)
      .map((p) => ({
        idPartida: p.idPartida,
        numero: p.numero,
        timeA: time(p.idTimeA, p.golsA),
        timeB: time(p.idTimeB, p.golsB),
        idTimeVencedor: p.idTimeVencedor,
      })),
  };
}

async function exigirSemPartidaAberta(db: Banco, idDiaDeJogo: string) {
  const aberta = await db.getFirstAsync<{ numero: number }>(
    'SELECT numero FROM Partida WHERE idDiaDeJogo = ? AND encerradaEm IS NULL AND excluidoEm IS NULL',
    idDiaDeJogo,
  );
  if (aberta) throw new ErroValidacao(`A partida ${aberta.numero} ainda está em andamento. Encerre-a primeiro.`);
}

/** Grava quem está em campo (posição vazia) e a ordem da fila (1, 2, 3...). */
async function gravarCampoEFila(db: Banco, emCampo: readonly string[], fila: readonly string[]) {
  const agora = agoraIso();
  for (const id of emCampo) await db.runAsync('UPDATE Time SET posicaoFila = NULL, atualizadoEm = ? WHERE idTime = ?', agora, id);
  for (const [i, id] of fila.entries()) {
    await db.runAsync('UPDATE Time SET posicaoFila = ?, atualizadoEm = ? WHERE idTime = ?', i + 1, agora, id);
  }
}

/**
 * Define a ordem dos times: os dois primeiros ficam em campo e o resto entra na fila nessa ordem.
 * Só pode ser mudada entre as partidas.
 */
export async function definirOrdemDosTimes(db: Banco, idDiaDeJogo: string, idsNaOrdem: readonly string[]): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  await exigirSemPartidaAberta(db, idDiaDeJogo);
  const times = await listarTimes(db, idDiaDeJogo);
  const validos = new Set(times.map((t) => t.idTime));
  if (idsNaOrdem.length !== times.length || idsNaOrdem.some((id) => !validos.has(id))) {
    throw new ErroValidacao('A ordem precisa ter todos os times do dia.');
  }
  await db.withTransactionAsync(() => gravarCampoEFila(db, idsNaOrdem.slice(0, 2), idsNaOrdem.slice(2)));
}

export async function salvarRegrasRodizio(db: Banco, idDiaDeJogo: string, regras: RegrasRodizio): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  for (const [valor, nome] of [
    [regras.limiteGols, 'gols'],
    [regras.limiteMinutos, 'minutos'],
  ] as const) {
    if (valor !== null && (!Number.isInteger(valor) || valor < 1 || valor > 90)) {
      throw new ErroValidacao(`Limite de ${nome} inválido.`);
    }
  }
  await db.runAsync(
    'UPDATE DiaDeJogo SET regraRodizio = ?, limiteGols = ?, limiteMinutos = ?, atualizadoEm = ? WHERE idDiaDeJogo = ?',
    regras.regraRodizio,
    regras.limiteGols,
    regras.limiteMinutos,
    agoraIso(),
    idDiaDeJogo,
  );
}

/** Começa a próxima partida com os dois times que estão em campo. Devolve o id da partida. */
export async function iniciarPartida(db: Banco, idDiaDeJogo: string): Promise<string> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  await exigirSemPartidaAberta(db, idDiaDeJogo);
  const dia = await obterDiaDeJogo(db, idDiaDeJogo);
  if (!dia) throw new ErroValidacao('Esse dia de jogo não existe mais.');
  if (dia.status === 'encerrado') throw new ErroValidacao('Este dia de jogo já foi encerrado.');
  const times = await listarTimes(db, idDiaDeJogo);
  if (times.length < 2) throw new ErroValidacao('Sorteie os times antes de começar as partidas.');

  const { emCampo, fila } = separarCampoEFila(times);
  const ultima = await db.getFirstAsync<{ numero: number }>(
    'SELECT COALESCE(MAX(numero), 0) AS numero FROM Partida WHERE idDiaDeJogo = ?',
    idDiaDeJogo,
  );
  const idPartida = gerarId();
  const agora = agoraIso();
  await db.withTransactionAsync(async () => {
    // Na primeira partida, grava a ordem inicial (Time A e B em campo, o resto na fila).
    await gravarCampoEFila(db, emCampo.map((t) => t.idTime), fila.map((t) => t.idTime));
    await db.runAsync(
      'INSERT INTO Partida (idPartida, idDiaDeJogo, numero, idTimeA, idTimeB, iniciadaEm) VALUES (?, ?, ?, ?, ?, ?)',
      idPartida,
      idDiaDeJogo,
      (ultima?.numero ?? 0) + 1,
      emCampo[0].idTime,
      emCampo[1].idTime,
      agora,
    );
    await db.runAsync("UPDATE DiaDeJogo SET status = 'emAndamento', atualizadoEm = ? WHERE idDiaDeJogo = ?", agora, idDiaDeJogo);
  });
  return idPartida;
}

async function exigirPartidaAberta(db: Banco, idPartida: string) {
  const p = await db.getFirstAsync<{ idDiaDeJogo: string; idTimeA: string; idTimeB: string; encerradaEm: string | null }>(
    'SELECT idDiaDeJogo, idTimeA, idTimeB, encerradaEm FROM Partida WHERE idPartida = ? AND excluidoEm IS NULL',
    idPartida,
  );
  if (!p) throw new ErroValidacao('Essa partida não existe mais.');
  if (p.encerradaEm) throw new ErroValidacao('Essa partida já foi encerrada.');
  return p;
}

/**
 * Registra um gol para `idTime`. O autor é opcional.
 * Gol contra: o autor é do time adversário (o gol conta para `idTime`).
 */
export async function registrarGol(
  db: Banco,
  idPartida: string,
  idTime: string,
  idJogador: string | null,
  contra: boolean,
  momentoSegundos: number,
): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idPartida });
  const p = await exigirPartidaAberta(db, idPartida);
  if (idTime !== p.idTimeA && idTime !== p.idTimeB) throw new ErroValidacao('Esse time não está nesta partida.');
  await db.runAsync(
    'INSERT INTO Gol (idGol, idPartida, idTime, idJogador, contra, momentoSegundos) VALUES (?, ?, ?, ?, ?, ?)',
    gerarId(),
    idPartida,
    idTime,
    idJogador,
    contra ? 1 : 0,
    Math.max(0, Math.round(momentoSegundos)),
  );
}

/** Desfaz um gol marcado por engano (exclusão lógica). */
export async function removerGol(db: Banco, idGol: string): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idGol });
  const agora = agoraIso();
  await db.runAsync('UPDATE Gol SET excluidoEm = ?, atualizadoEm = ? WHERE idGol = ?', agora, agora, idGol);
}

/**
 * Encerra a partida: o vencedor sai do placar e a fila anda conforme a regra do dia.
 * @param ficaNoEmpate só no empate com "ganhou fica": o time que continua (null = os dois saem).
 */
export async function encerrarPartida(db: Banco, idPartida: string, ficaNoEmpate: string | null = null): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idPartida });
  const p = await exigirPartidaAberta(db, idPartida);
  const placar = await db.getFirstAsync<{ golsA: number; golsB: number }>(
    `SELECT COALESCE(SUM(idTime = ?), 0) AS golsA, COALESCE(SUM(idTime = ?), 0) AS golsB
     FROM Gol WHERE idPartida = ? AND excluidoEm IS NULL`,
    p.idTimeA,
    p.idTimeB,
    idPartida,
  );
  const golsA = placar?.golsA ?? 0;
  const golsB = placar?.golsB ?? 0;
  const vencedor = golsA > golsB ? p.idTimeA : golsB > golsA ? p.idTimeB : null;

  const regras = await db.getFirstAsync<{ regraRodizio: RegraRodizio }>(
    'SELECT regraRodizio FROM DiaDeJogo WHERE idDiaDeJogo = ?',
    p.idDiaDeJogo,
  );
  const { fila } = separarCampoEFila(await listarTimes(db, p.idDiaDeJogo));
  const proxima = proximaRodada(
    { emCampo: [p.idTimeA, p.idTimeB], fila: fila.map((t) => t.idTime) },
    { vencedor, ficaNoEmpate },
    regras?.regraRodizio ?? 'ganhouFica',
  );

  const agora = agoraIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE Partida SET idTimeVencedor = ?, encerradaEm = ?, atualizadoEm = ? WHERE idPartida = ?',
      vencedor,
      agora,
      agora,
      idPartida,
    );
    await gravarCampoEFila(db, proxima.emCampo, proxima.fila);
  });
}

/** Cancela a partida em andamento (ex.: começou por engano). Os gols dela somem junto. */
export async function cancelarPartida(db: Banco, idPartida: string): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idPartida });
  await exigirPartidaAberta(db, idPartida);
  const agora = agoraIso();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE Gol SET excluidoEm = ?, atualizadoEm = ? WHERE idPartida = ? AND excluidoEm IS NULL', agora, agora, idPartida);
    await db.runAsync('UPDATE Partida SET excluidoEm = ?, atualizadoEm = ? WHERE idPartida = ?', agora, agora, idPartida);
  });
}

export interface ResumoDoDia {
  dia: ResumoDiaDeJogo;
  partidas: PartidaEncerrada[];
  /** Gols das partidas encerradas, com o nome do autor (null = sem autor). */
  gols: { autor: string | null; contra: boolean }[];
}

export async function obterResumoDoDia(db: Banco, idDiaDeJogo: string): Promise<ResumoDoDia | null> {
  const estado = await obterEstadoPartidas(db, idDiaDeJogo);
  if (!estado) return null;
  const gols = await db.getAllAsync<{ autor: string | null; contra: 0 | 1 }>(
    `SELECT j.nome AS autor, g.contra FROM Gol g
     JOIN Partida p ON p.idPartida = g.idPartida AND p.excluidoEm IS NULL AND p.encerradaEm IS NOT NULL
     LEFT JOIN Jogador j ON j.idJogador = g.idJogador
     WHERE p.idDiaDeJogo = ? AND g.excluidoEm IS NULL`,
    idDiaDeJogo,
  );
  return { dia: estado.dia, partidas: estado.encerradas, gols: gols.map((g) => ({ autor: g.autor, contra: g.contra === 1 })) };
}

/** Fecha o dia de jogo: ele sai de "em andamento" e vai para o histórico. */
export async function encerrarDiaDeJogo(db: Banco, idDiaDeJogo: string): Promise<void> {
  await exigirSemPartidaAberta(db, idDiaDeJogo);
  await db.runAsync(
    "UPDATE DiaDeJogo SET status = 'encerrado', atualizadoEm = ? WHERE idDiaDeJogo = ?",
    agoraIso(),
    idDiaDeJogo,
  );
}

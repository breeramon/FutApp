// Dia de jogo e presença.

import type { CodigoModalidade, OrigemPresenca, Posicao, StatusDiaDeJogo } from '../../tipos/modelos';
import { compararNomes, limparNome, normalizar } from '../../dominio/texto.ts';
import { gerarId } from '../id.ts';
import { agoraIso, ErroValidacao, type Banco } from './comum.ts';

export interface ResumoDiaDeJogo {
  idDiaDeJogo: string;
  idPelada: string;
  nomePelada: string;
  idModalidade: string;
  nomeModalidade: string;
  codigoModalidade: CodigoModalidade;
  jogadoresPorTime: number;
  /** Data no formato AAAA-MM-DD. */
  data: string;
  quantidadeTimes: number;
  status: StatusDiaDeJogo;
  totalPresentes: number;
}

export interface DadosDiaDeJogo {
  idModalidade: string;
  quantidadeTimes: number;
  data: string;
}

/** Jogador da pelada na lista de presença do dia. */
export interface ItemPresenca {
  idJogador: string;
  idPeladaJogador: string;
  nome: string;
  posicao: Posicao;
  convidado: 0 | 1;
  presente: 0 | 1;
}

const SELECT_DIA = `
  SELECT d.idDiaDeJogo, d.idPelada, p.nome AS nomePelada, d.idModalidade,
         m.nome AS nomeModalidade, m.codigo AS codigoModalidade, m.jogadoresPorTime,
         d.data, d.quantidadeTimes, d.status,
         (SELECT COUNT(*) FROM Presenca pr WHERE pr.idDiaDeJogo = d.idDiaDeJogo AND pr.excluidoEm IS NULL) AS totalPresentes
  FROM DiaDeJogo d
  JOIN Pelada p ON p.idPelada = d.idPelada
  JOIN Modalidade m ON m.idModalidade = d.idModalidade
  WHERE d.excluidoEm IS NULL`;

/** Data de hoje no formato do banco (AAAA-MM-DD), no fuso do celular. */
export function dataDeHoje(agora = new Date()): string {
  return dataParaTexto(agora);
}

export function dataParaTexto(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function validar(dados: DadosDiaDeJogo) {
  if (!Number.isInteger(dados.quantidadeTimes) || dados.quantidadeTimes < 2 || dados.quantidadeTimes > 8) {
    throw new ErroValidacao('Escolha de 2 a 8 times.', 'quantidadeTimes');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) throw new ErroValidacao('Data inválida.', 'data');
}

export const MENSAGEM_DIA_ENCERRADO = 'Este dia de jogo já foi encerrado e fica só para consulta.';

/** O que está sendo alterado: o dia, ou um time, partida ou gol dele. */
export type AlvoDoDia = { idDiaDeJogo: string } | { idTime: string } | { idPartida: string } | { idGol: string };

/**
 * Recusa qualquer alteração num dia de jogo encerrado (ele vira só consulta).
 * Chamada no começo de toda função que muda presença, times, partidas ou gols.
 */
export async function exigirDiaNaoEncerrado(db: Banco, alvo: AlvoDoDia): Promise<void> {
  let sql: string;
  let id: string;
  if ('idDiaDeJogo' in alvo) {
    sql = 'SELECT status FROM DiaDeJogo WHERE idDiaDeJogo = ?';
    id = alvo.idDiaDeJogo;
  } else if ('idTime' in alvo) {
    sql = 'SELECT d.status FROM DiaDeJogo d JOIN Time t ON t.idDiaDeJogo = d.idDiaDeJogo WHERE t.idTime = ?';
    id = alvo.idTime;
  } else if ('idPartida' in alvo) {
    sql = 'SELECT d.status FROM DiaDeJogo d JOIN Partida p ON p.idDiaDeJogo = d.idDiaDeJogo WHERE p.idPartida = ?';
    id = alvo.idPartida;
  } else {
    sql = `SELECT d.status FROM DiaDeJogo d JOIN Partida p ON p.idDiaDeJogo = d.idDiaDeJogo
           JOIN Gol g ON g.idPartida = p.idPartida WHERE g.idGol = ?`;
    id = alvo.idGol;
  }
  const linha = await db.getFirstAsync<{ status: StatusDiaDeJogo }>(sql, id);
  if (linha?.status === 'encerrado') throw new ErroValidacao(MENSAGEM_DIA_ENCERRADO);
}

export async function criarDiaDeJogo(db: Banco, idPelada: string, dados: DadosDiaDeJogo): Promise<string> {
  validar(dados);
  const idDiaDeJogo = gerarId();
  await db.runAsync(
    'INSERT INTO DiaDeJogo (idDiaDeJogo, idPelada, idModalidade, data, quantidadeTimes) VALUES (?, ?, ?, ?, ?)',
    idDiaDeJogo,
    idPelada,
    dados.idModalidade,
    dados.data,
    dados.quantidadeTimes,
  );
  return idDiaDeJogo;
}

/** Muda modalidade, quantidade de times ou data. Os times já sorteados continuam até um novo sorteio. */
export async function atualizarDiaDeJogo(db: Banco, idDiaDeJogo: string, dados: DadosDiaDeJogo): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  validar(dados);
  await db.runAsync(
    'UPDATE DiaDeJogo SET idModalidade = ?, quantidadeTimes = ?, data = ?, atualizadoEm = ? WHERE idDiaDeJogo = ?',
    dados.idModalidade,
    dados.quantidadeTimes,
    dados.data,
    agoraIso(),
    idDiaDeJogo,
  );
}

export async function obterDiaDeJogo(db: Banco, idDiaDeJogo: string): Promise<ResumoDiaDeJogo | null> {
  return db.getFirstAsync<ResumoDiaDeJogo>(`${SELECT_DIA} AND d.idDiaDeJogo = ?`, idDiaDeJogo);
}

/** O dia de jogo mais recente da pelada que ainda não foi encerrado (para "Continuar"). */
export async function obterDiaEmAberto(db: Banco, idPelada: string): Promise<ResumoDiaDeJogo | null> {
  return db.getFirstAsync<ResumoDiaDeJogo>(
    `${SELECT_DIA} AND d.idPelada = ? AND d.status <> 'encerrado' ORDER BY d.data DESC, d.criadoEm DESC LIMIT 1`,
    idPelada,
  );
}

export async function excluirDiaDeJogo(db: Banco, idDiaDeJogo: string): Promise<void> {
  const agora = agoraIso();
  await db.runAsync('UPDATE DiaDeJogo SET excluidoEm = ?, atualizadoEm = ? WHERE idDiaDeJogo = ?', agora, agora, idDiaDeJogo);
}

/** Todos os jogadores da pelada, com a marcação de quem está presente no dia. Ordem alfabética. */
export async function listarPresenca(db: Banco, idDiaDeJogo: string): Promise<ItemPresenca[]> {
  const lista = await db.getAllAsync<ItemPresenca>(
    `SELECT j.idJogador, pj.idPeladaJogador, j.nome, pj.posicao, pj.convidado,
            CASE WHEN pr.idPresenca IS NULL THEN 0 ELSE 1 END AS presente
     FROM DiaDeJogo d
     JOIN PeladaJogador pj ON pj.idPelada = d.idPelada AND pj.excluidoEm IS NULL
     JOIN Jogador j ON j.idJogador = pj.idJogador AND j.excluidoEm IS NULL
     LEFT JOIN Presenca pr ON pr.idDiaDeJogo = d.idDiaDeJogo AND pr.idJogador = j.idJogador AND pr.excluidoEm IS NULL
     WHERE d.idDiaDeJogo = ?`,
    idDiaDeJogo,
  );
  return lista.sort((a, b) => compararNomes(a.nome, b.nome));
}

/**
 * Marca ou desmarca a presença. Desmarcar é exclusão lógica; marcar de novo reaproveita a linha
 * (o banco só aceita uma presença por jogador em cada dia).
 */
export async function definirPresenca(
  db: Banco,
  idDiaDeJogo: string,
  idJogador: string,
  presente: boolean,
  origem: OrigemPresenca = 'manual',
): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  const agora = agoraIso();
  if (!presente) {
    await db.runAsync(
      'UPDATE Presenca SET excluidoEm = ?, atualizadoEm = ? WHERE idDiaDeJogo = ? AND idJogador = ? AND excluidoEm IS NULL',
      agora,
      agora,
      idDiaDeJogo,
      idJogador,
    );
    return;
  }
  const existente = await db.getFirstAsync<{ idPresenca: string; excluidoEm: string | null }>(
    'SELECT idPresenca, excluidoEm FROM Presenca WHERE idDiaDeJogo = ? AND idJogador = ?',
    idDiaDeJogo,
    idJogador,
  );
  if (existente) {
    if (existente.excluidoEm !== null) {
      await db.runAsync(
        'UPDATE Presenca SET excluidoEm = NULL, origem = ?, atualizadoEm = ? WHERE idPresenca = ?',
        origem,
        agora,
        existente.idPresenca,
      );
    }
    return;
  }
  await db.runAsync(
    'INSERT INTO Presenca (idPresenca, idDiaDeJogo, idJogador, origem) VALUES (?, ?, ?, ?)',
    gerarId(),
    idDiaDeJogo,
    idJogador,
    origem,
  );
}

/** Marca vários de uma vez (lista do WhatsApp), numa transação só. */
export async function marcarPresentes(db: Banco, idDiaDeJogo: string, idsJogadores: readonly string[], origem: OrigemPresenca): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  await db.withTransactionAsync(async () => {
    for (const id of new Set(idsJogadores)) await definirPresenca(db, idDiaDeJogo, id, true, origem);
  });
}

/** Marca ou desmarca todos os jogadores da pelada. */
export async function definirTodos(db: Banco, idDiaDeJogo: string, presente: boolean): Promise<void> {
  await exigirDiaNaoEncerrado(db, { idDiaDeJogo });
  const lista = await listarPresenca(db, idDiaDeJogo);
  await db.withTransactionAsync(async () => {
    for (const j of lista) await definirPresenca(db, idDiaDeJogo, j.idJogador, presente);
  });
}

/** Apelidos de todos os jogadores da pelada, para reconhecer a lista colada. */
export async function listarApelidos(db: Banco, idPelada: string): Promise<Map<string, string[]>> {
  const linhas = await db.getAllAsync<{ idJogador: string; apelido: string }>(
    `SELECT a.idJogador, a.apelido FROM JogadorApelido a
     JOIN PeladaJogador pj ON pj.idJogador = a.idJogador AND pj.idPelada = ? AND pj.excluidoEm IS NULL
     WHERE a.excluidoEm IS NULL`,
    idPelada,
  );
  const mapa = new Map<string, string[]>();
  for (const l of linhas) mapa.set(l.idJogador, [...(mapa.get(l.idJogador) ?? []), l.apelido]);
  return mapa;
}

/** Guarda "Gugu" como apelido do Gustavo, para a próxima lista já reconhecer sozinha. */
export async function salvarApelido(db: Banco, idJogador: string, apelido: string): Promise<void> {
  const limpo = limparNome(apelido);
  if (!limpo) return;
  const atuais = await db.getAllAsync<{ apelido: string }>(
    'SELECT apelido FROM JogadorApelido WHERE idJogador = ? AND excluidoEm IS NULL',
    idJogador,
  );
  if (atuais.some((a) => normalizar(a.apelido) === normalizar(limpo))) return;
  await db.runAsync('INSERT INTO JogadorApelido (idJogadorApelido, idJogador, apelido) VALUES (?, ?, ?)', gerarId(), idJogador, limpo);
}

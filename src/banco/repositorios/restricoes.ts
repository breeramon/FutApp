// Restrições do sorteio: pares que jogam sempre juntos ou nunca juntos, por pelada.

import type { TipoRestricao } from '../../tipos/modelos';
import { gerarId } from '../id.ts';
import { agoraIso, ErroValidacao, type Banco } from './comum.ts';

export interface RestricaoComNomes {
  idRestricao: string;
  idJogadorA: string;
  idJogadorB: string;
  nomeA: string;
  nomeB: string;
  tipo: TipoRestricao;
}

/** Restrições ativas da pelada. Só valem as de jogadores que ainda estão nela. */
export async function listarRestricoes(db: Banco, idPelada: string): Promise<RestricaoComNomes[]> {
  return db.getAllAsync<RestricaoComNomes>(
    `SELECT r.idRestricao, r.idJogadorA, r.idJogadorB, ja.nome AS nomeA, jb.nome AS nomeB, r.tipo
     FROM Restricao r
     JOIN Jogador ja ON ja.idJogador = r.idJogadorA
     JOIN Jogador jb ON jb.idJogador = r.idJogadorB
     JOIN PeladaJogador pa ON pa.idJogador = r.idJogadorA AND pa.idPelada = r.idPelada AND pa.excluidoEm IS NULL
     JOIN PeladaJogador pb ON pb.idJogador = r.idJogadorB AND pb.idPelada = r.idPelada AND pb.excluidoEm IS NULL
     WHERE r.idPelada = ? AND r.excluidoEm IS NULL
     ORDER BY r.tipo, r.criadoEm`,
    idPelada,
  );
}

export async function criarRestricao(
  db: Banco,
  idPelada: string,
  idJogadorA: string,
  idJogadorB: string,
  tipo: TipoRestricao,
): Promise<string> {
  if (idJogadorA === idJogadorB) throw new ErroValidacao('Escolha dois jogadores diferentes.');
  // Um par só pode ter uma regra, em qualquer ordem (A com B é o mesmo que B com A).
  const existente = await db.getFirstAsync<{ tipo: TipoRestricao }>(
    `SELECT tipo FROM Restricao
     WHERE idPelada = ? AND excluidoEm IS NULL
       AND ((idJogadorA = ? AND idJogadorB = ?) OR (idJogadorA = ? AND idJogadorB = ?))`,
    idPelada,
    idJogadorA,
    idJogadorB,
    idJogadorB,
    idJogadorA,
  );
  if (existente) {
    throw new ErroValidacao(
      existente.tipo === tipo
        ? 'Essa regra já existe.'
        : `Esse par já está em "${existente.tipo === 'juntos' ? 'Sempre juntos' : 'Nunca juntos'}". Remova a regra antiga primeiro.`,
    );
  }
  const idRestricao = gerarId();
  await db.runAsync(
    'INSERT INTO Restricao (idRestricao, idPelada, idJogadorA, idJogadorB, tipo) VALUES (?, ?, ?, ?, ?)',
    idRestricao,
    idPelada,
    idJogadorA,
    idJogadorB,
    tipo,
  );
  return idRestricao;
}

export async function removerRestricao(db: Banco, idRestricao: string): Promise<void> {
  const agora = agoraIso();
  await db.runAsync('UPDATE Restricao SET excluidoEm = ?, atualizadoEm = ? WHERE idRestricao = ?', agora, agora, idRestricao);
}

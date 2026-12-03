// Histórico: lista dos dias de jogo (de todas as peladas ou de uma só), do mais novo para o mais antigo.
import type { StatusDiaDeJogo } from '../../tipos/modelos';
import type { Banco } from './comum.ts';

export interface ItemHistorico {
  idDiaDeJogo: string;
  idPelada: string;
  nomePelada: string;
  nomeModalidade: string;
  /** Data do jogo, "AAAA-MM-DD". */
  data: string;
  status: StatusDiaDeJogo;
  totalPresentes: number;
  totalTimes: number;
  /** Só as partidas encerradas (com placar). */
  totalPartidas: number;
  totalGols: number;
}

/**
 * Dias de jogo não excluídos, mais novos primeiro (pela data e, no mesmo dia, pela criação).
 * @param idPelada se informado, só os dias dessa pelada.
 */
export async function listarHistorico(db: Banco, idPelada?: string): Promise<ItemHistorico[]> {
  return db.getAllAsync<ItemHistorico>(
    `SELECT d.idDiaDeJogo, d.idPelada, p.nome AS nomePelada, m.nome AS nomeModalidade, d.data, d.status,
       (SELECT COUNT(*) FROM Presenca pr WHERE pr.idDiaDeJogo = d.idDiaDeJogo AND pr.excluidoEm IS NULL) AS totalPresentes,
       (SELECT COUNT(*) FROM Time t WHERE t.idDiaDeJogo = d.idDiaDeJogo AND t.excluidoEm IS NULL) AS totalTimes,
       (SELECT COUNT(*) FROM Partida pa WHERE pa.idDiaDeJogo = d.idDiaDeJogo AND pa.excluidoEm IS NULL AND pa.encerradaEm IS NOT NULL) AS totalPartidas,
       (SELECT COUNT(*) FROM Gol g JOIN Partida pa ON pa.idPartida = g.idPartida
          WHERE pa.idDiaDeJogo = d.idDiaDeJogo AND pa.excluidoEm IS NULL AND pa.encerradaEm IS NOT NULL AND g.excluidoEm IS NULL) AS totalGols
     FROM DiaDeJogo d
     JOIN Pelada p ON p.idPelada = d.idPelada
     JOIN Modalidade m ON m.idModalidade = d.idModalidade
     WHERE d.excluidoEm IS NULL AND p.excluidoEm IS NULL AND (? IS NULL OR d.idPelada = ?)
     ORDER BY d.data DESC, d.criadoEm DESC`,
    idPelada ?? null,
    idPelada ?? null,
  );
}

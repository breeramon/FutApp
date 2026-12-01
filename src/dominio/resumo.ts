// Números do resumo do dia e o texto para compartilhar. Funções puras.

import { descreverData } from './agenda.ts';
import { emojiDaCor } from './compartilhar.ts';

export interface PartidaResumo {
  numero: number;
  timeA: { nome: string; cor: string; gols: number };
  timeB: { nome: string; cor: string; gols: number };
  /** Nome do vencedor; null = empate. */
  vencedor: string | null;
}

export interface GolResumo {
  /** null quando o organizador não informou o autor. */
  autor: string | null;
  contra: boolean;
}

export interface Destaque {
  nome: string;
  total: number;
}

/** Quem fez mais gols (sem contar gols contra nem gols sem autor). Empates aparecem juntos. */
export function artilheiros(gols: readonly GolResumo[]): Destaque[] {
  const contagem = new Map<string, number>();
  for (const g of gols) if (g.autor && !g.contra) contagem.set(g.autor, (contagem.get(g.autor) ?? 0) + 1);
  return melhores(contagem);
}

/** Time(s) com mais vitórias no dia. */
export function maisVitorias(partidas: readonly PartidaResumo[]): Destaque[] {
  const contagem = new Map<string, number>();
  for (const p of partidas) if (p.vencedor) contagem.set(p.vencedor, (contagem.get(p.vencedor) ?? 0) + 1);
  return melhores(contagem);
}

function melhores(contagem: Map<string, number>): Destaque[] {
  const maximo = Math.max(0, ...contagem.values());
  if (maximo === 0) return [];
  return [...contagem.entries()]
    .filter(([, total]) => total === maximo)
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export function juntarNomes(destaques: readonly Destaque[]): string {
  const nomes = destaques.map((d) => d.nome);
  return nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

interface DadosResumo {
  nomePelada: string;
  nomeModalidade: string;
  data: string;
  partidas: readonly PartidaResumo[];
  gols: readonly GolResumo[];
}

/** Texto do resumo para o WhatsApp. */
export function gerarTextoResumo(d: DadosResumo, agora = new Date()): string {
  const linhas = [`🏆 *Resumo · ${d.nomePelada}*`, `${d.nomeModalidade} · ${descreverData(d.data, agora)}`, ''];
  const totalGols = d.partidas.reduce((s, p) => s + p.timeA.gols + p.timeB.gols, 0);
  linhas.push(`${d.partidas.length} ${d.partidas.length === 1 ? 'partida' : 'partidas'} · ${totalGols} gols`);

  const art = artilheiros(d.gols);
  if (art.length > 0) linhas.push(`⚽ Artilheiro: ${juntarNomes(art)} (${art[0].total} ${art[0].total === 1 ? 'gol' : 'gols'})`);
  const vit = maisVitorias(d.partidas);
  if (vit.length > 0) {
    linhas.push(`🥇 Mais vitórias: ${juntarNomes(vit)} (${vit[0].total} ${vit[0].total === 1 ? 'vitória' : 'vitórias'})`);
  }

  if (d.partidas.length > 0) {
    linhas.push('', '*Placares*');
    for (const p of d.partidas) {
      linhas.push(
        `${p.numero}. ${emojiDaCor(p.timeA.cor)} ${p.timeA.nome} ${p.timeA.gols} × ${p.timeB.gols} ${p.timeB.nome} ${emojiDaCor(p.timeB.cor)}`,
      );
    }
  }
  return linhas.join('\n');
}

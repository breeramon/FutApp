// Monta o texto dos times para colar no WhatsApp. Função pura: dá para testar sem tela nem banco.

import type { Posicao } from '../tipos/modelos';
import { descreverData } from './agenda.ts';

interface JogadorTexto {
  nome: string;
  posicao: Posicao;
}

/** O formato do resultado do sorteio que o texto e a imagem precisam (é o mesmo do banco). */
export interface DadosCompartilhar {
  dia: { nomePelada: string; nomeModalidade: string; data: string };
  times: {
    nome: string;
    cor: string;
    jogadores: JogadorTexto[];
    vagas: number;
    completo: boolean;
    semGoleiro: boolean;
    ordemGoleiro: JogadorTexto[];
  }[];
  reservas: JogadorTexto[];
}

/** A bolinha colorida do WhatsApp mais parecida com a cor de cada time. */
const EMOJI_COR: Record<string, string> = {
  '#2563EB': '🔵',
  '#EA7A1A': '🟠',
  '#7C3AED': '🟣',
  '#0F9488': '🟢',
  '#DC2626': '🔴',
  '#CA8A04': '🟡',
  '#16181A': '⚫',
  '#DB2777': '🩷',
};

export function emojiDaCor(cor: string): string {
  return EMOJI_COR[cor.toUpperCase()] ?? '⚪';
}

/**
 * Primeiro nome de cada pessoa; quem divide o primeiro nome com outra pessoa da lista
 * aparece com o nome inteiro ("Joao Paulo" e "Joao Victor"), para ninguém se confundir.
 */
export function nomesCurtos(nomes: readonly string[]): string[] {
  const primeiro = (nome: string) => nome.trim().split(/\s+/)[0];
  const contagem = new Map<string, number>();
  for (const n of nomes) contagem.set(primeiro(n).toLowerCase(), (contagem.get(primeiro(n).toLowerCase()) ?? 0) + 1);
  return nomes.map((n) => ((contagem.get(primeiro(n).toLowerCase()) ?? 0) > 1 ? n.trim() : primeiro(n)));
}

/** "Incompleto 4/5" e "sem goleiro", quando houver. */
export function sinalizacoes(time: DadosCompartilhar['times'][number]): string[] {
  const lista: string[] = [];
  if (!time.completo) lista.push(`${time.jogadores.length}/${time.vagas}`);
  if (time.semGoleiro) lista.push('sem goleiro');
  return lista;
}

/**
 * Texto pronto para o WhatsApp: times em ordem (Time A primeiro), jogadores por posição,
 * avisos de time incompleto e sem goleiro, ordem do gol e reservas no fim.
 */
export function gerarTextoTimes(dados: DadosCompartilhar, agora = new Date()): string {
  // Nomes curtos calculados com todo mundo do dia, para não repetir "Joao" em times diferentes.
  const todos = [...dados.times.flatMap((t) => t.jogadores), ...dados.reservas].map((j) => j.nome);
  const curtos = new Map(todos.map((nome, i) => [nome, nomesCurtos(todos)[i]]));
  const curto = (nome: string) => curtos.get(nome) ?? nome;

  const linhas = [`⚽ *${dados.dia.nomePelada}* · ${dados.dia.nomeModalidade} · ${descreverData(dados.dia.data, agora)}`];

  for (const time of dados.times) {
    const avisos = sinalizacoes(time);
    linhas.push('', `${emojiDaCor(time.cor)} *${time.nome.toUpperCase()}*${avisos.length ? ` (⚠ ${avisos.join(' - ')})` : ''}`);
    for (const j of time.jogadores) linhas.push(`${j.posicao} - ${curto(j.nome)}`);
    if (time.semGoleiro && time.ordemGoleiro.length > 0) {
      linhas.push(`🧤 Ordem no gol: ${time.ordemGoleiro.map((j) => curto(j.nome)).join(' → ')}`);
    }
  }

  if (dados.reservas.length > 0) {
    linhas.push('', '🪑 *RESERVAS*');
    for (const j of dados.reservas) linhas.push(`${j.posicao} - ${curto(j.nome)}`);
  }

  return linhas.join('\n');
}

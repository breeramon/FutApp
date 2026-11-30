// Leitura da lista de presença colada do WhatsApp e reconhecimento dos nomes.
// Funções puras: não sabem de banco nem de tela, por isso são fáceis de testar.

import { limparNome, normalizar } from './texto.ts';

/** Linha numerada: "1. Breno", "01 - Breno", "1) Breno", "1️⃣ Breno", "1 Breno". */
const NUMERADA = /^\s*\d{1,3}\s*[.)\-:ºª]*\s*(.*)$/;
// Os emojis de número (1️⃣) são o dígito + dois caracteres invisíveis; tirar só os invisíveis deixa o "1".
const MODIFICADOR_EMOJI = /[\uFE0F\u20E3]/g;
const EMOJI = /\p{Extended_Pictographic}/gu;
/** Anotações comuns no fim do nome: "Carlos goleiro", "Caio (atrasa)", "Zé - confirmado". */
const ANOTACOES = [/\(.*?\)/g, /\[.*?\]/g, /\s+[-–—/|].*$/, /\s+(goleiro|gol|gk|convidado)$/i];

/**
 * Transforma o texto colado em uma lista de nomes, sem repetidos.
 * Se a lista tiver linhas numeradas, só elas contam (o título "Fut de quinta 19h" é ignorado).
 */
export function lerLista(texto: string): string[] {
  const linhas = texto
    .split(/\r?\n/)
    .map((l) => l.replace(MODIFICADOR_EMOJI, '').replace(EMOJI, ' ').trim())
    .filter(Boolean);
  const numeradas = linhas.map((l) => NUMERADA.exec(l)).filter((m): m is RegExpExecArray => m !== null);
  const brutas = numeradas.length >= 2 ? numeradas.map((m) => m[1]) : linhas;

  const vistos = new Set<string>();
  const nomes: string[] = [];
  for (const bruta of brutas) {
    let nome = bruta;
    for (const anotacao of ANOTACOES) nome = nome.replace(anotacao, ' ');
    nome = limparNome(nome.replace(/[*_~]/g, ''));
    // Precisa ter pelo menos uma letra e tamanho de nome.
    if (!/\p{L}/u.test(nome) || nome.length > 40) continue;
    const chave = normalizar(nome);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    nomes.push(nome);
  }
  return nomes;
}

export interface JogadorConhecido {
  idJogador: string;
  nome: string;
  /** Apelidos guardados em associações anteriores ("Gugu" → Gustavo). */
  apelidos: string[];
}

export type ResultadoNome =
  | { tipo: 'reconhecido'; texto: string; jogador: JogadorConhecido }
  /** Não bateu exatamente, mas há candidatos parecidos (ou mais de um com o mesmo primeiro nome). */
  | { tipo: 'sugestao'; texto: string; candidatos: JogadorConhecido[] }
  | { tipo: 'desconhecido'; texto: string };

/** Quantas letras é preciso trocar para um texto virar o outro (distância de Levenshtein). */
export function distancia(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = temp;
    }
  }
  return linha[b.length];
}

/**
 * Para cada nome da lista, tenta achar o jogador da pelada:
 * 1. nome completo ou apelido igual (sem acento/maiúscula) → reconhecido;
 * 2. "Breno" ou "Breno S" e só um jogador começa assim → reconhecido; mais de um → sugestão;
 * 3. nome parecido (erro de digitação, abreviação) → sugestão;
 * 4. nada parecido → desconhecido.
 */
export function reconhecer(nomes: readonly string[], jogadores: readonly JogadorConhecido[]): ResultadoNome[] {
  const base = jogadores.map((j) => ({
    jogador: j,
    nome: normalizar(j.nome),
    primeiro: normalizar(j.nome).split(' ')[0],
    apelidos: j.apelidos.map(normalizar),
  }));

  return nomes.map((texto): ResultadoNome => {
    const n = normalizar(texto);

    const exato = base.find((b) => b.nome === n || b.apelidos.includes(n));
    if (exato) return { tipo: 'reconhecido', texto, jogador: exato.jogador };

    const comeca = base.filter((b) => b.nome === n || b.nome.startsWith(`${n} `) || (n.includes(' ') && b.nome.startsWith(n)));
    if (comeca.length === 1) return { tipo: 'reconhecido', texto, jogador: comeca[0].jogador };
    if (comeca.length > 1) return { tipo: 'sugestao', texto, candidatos: comeca.map((b) => b.jogador) };

    const primeiroDigitado = n.split(' ')[0];
    const tolerancia = Math.max(1, Math.floor(primeiroDigitado.length / 4));
    const parecidos = base
      .map((b) => {
        const d = Math.min(distancia(primeiroDigitado, b.primeiro), ...b.apelidos.map((a) => distancia(n, a)));
        const prefixo =
          primeiroDigitado.length >= 3 && (b.primeiro.startsWith(primeiroDigitado) || primeiroDigitado.startsWith(b.primeiro));
        return { b, d: prefixo ? Math.min(d, 1) : d };
      })
      .filter((x) => x.d <= tolerancia)
      .sort((x, y) => x.d - y.d)
      .slice(0, 3);
    if (parecidos.length > 0) return { tipo: 'sugestao', texto, candidatos: parecidos.map((x) => x.b.jogador) };

    return { tipo: 'desconhecido', texto };
  });
}

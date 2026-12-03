// Como o app chama o grupo de futebol: "baba" (Nordeste) ou "racha".
// O organizador escolhe na tela inicial (ou em Ajustes); todos os textos usam a palavra escolhida.
// As duas palavras são masculinas, então as frases podem usar "o", "do", "um", "novo", "seus".

export type Termo = 'baba' | 'racha';

export const TERMO_PADRAO: Termo = 'baba';

export const OPCOES_TERMO: readonly { valor: Termo; rotulo: string }[] = [
  { valor: 'baba', rotulo: 'Baba' },
  { valor: 'racha', rotulo: 'Racha' },
];

export interface TextosTermo {
  /** "baba" */
  nome: string;
  /** "Baba" (começo de frase, títulos) */
  Nome: string;
  /** "babas" */
  nomes: string;
  /** "Babas" */
  Nomes: string;
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function textosDoTermo(termo: Termo): TextosTermo {
  return { nome: termo, Nome: maiuscula(termo), nomes: `${termo}s`, Nomes: `${maiuscula(termo)}s` };
}

/** Valor salvo no banco → termo. Qualquer coisa desconhecida vira o padrão. */
export function lerTermo(valor: string | null | undefined): Termo {
  return valor === 'racha' || valor === 'baba' ? valor : TERMO_PADRAO;
}

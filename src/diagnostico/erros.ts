// Diagnóstico de erros durante os testes.
//
// Enquanto MOSTRAR_ERROS for true, TODO erro do app vira um alerta na tela, aparece no terminal
// do `npx expo start` e fica guardado na lista de Ajustes › Erros registrados.
// Para a versão que vai para os usuários, basta trocar para `false` (ou usar só `__DEV__`):
// os erros continuam no terminal/console, mas sem alertas.

import { Alert } from 'react-native';

export const MOSTRAR_ERROS = true;

export interface ErroRegistrado {
  quando: Date;
  /** Onde aconteceu: "Ressortear", "Carregar tela", "Erro não tratado"... */
  origem: string;
  mensagem: string;
  /** Pilha de chamadas: mostra o arquivo e a linha onde o erro nasceu. */
  pilha?: string;
}

const registros: ErroRegistrado[] = [];
const ouvintes = new Set<() => void>();
let alertaAberto = false;

/** Lista dos últimos erros (mais recente primeiro), para a tela de diagnóstico. */
export function listarErros(): readonly ErroRegistrado[] {
  return registros;
}

export function limparErros() {
  registros.length = 0;
  ouvintes.forEach((o) => o());
}

/** Avisa quando chega um erro novo (a tela de diagnóstico usa para se atualizar). */
export function ouvirErros(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

/** Registra um erro: guarda na lista, escreve no console e, nos testes, mostra um alerta. */
export function registrarErro(origem: string, erro: unknown) {
  const e = erro instanceof Error ? erro : new Error(typeof erro === 'string' ? erro : JSON.stringify(erro));
  registros.unshift({ quando: new Date(), origem, mensagem: e.message, pilha: e.stack });
  if (registros.length > 50) registros.pop();
  ouvintes.forEach((o) => o());

  // console.error aparece no terminal do Expo e no DevTools (tecla j), com a pilha completa.
  console.error(`[${origem}]`, e);

  // Um alerta por vez: se vários erros chegarem juntos, os outros ficam na lista de Ajustes.
  if (MOSTRAR_ERROS && !alertaAberto) {
    alertaAberto = true;
    Alert.alert(`Erro: ${origem}`, e.message, [{ text: 'OK', onPress: () => (alertaAberto = false) }], {
      onDismiss: () => (alertaAberto = false),
    });
  }
}

let instalado = false;

/**
 * Captura os erros que escapariam sem aviso:
 * - erros não tratados no JavaScript (o app ainda mostra a tela vermelha em desenvolvimento);
 * - promessas rejeitadas sem `catch` (ex.: um `await` com erro dentro de um botão), que antes
 *   viravam só um aviso amarelo fácil de não ver.
 */
export function instalarMonitorDeErros() {
  if (instalado) return;
  instalado = true;

  const anterior = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((erro, fatal) => {
    registrarErro(fatal ? 'Erro fatal não tratado' : 'Erro não tratado', erro);
    anterior(erro, fatal);
  });

  // O motor JavaScript do React Native (Hermes) permite acompanhar promessas rejeitadas sem `catch`.
  const hermes = (globalThis as { HermesInternal?: { enablePromiseRejectionTracker?: (opcoes: object) => void } })
    .HermesInternal;
  hermes?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id: number, erro: unknown) => registrarErro('Promessa sem tratamento de erro', erro),
    onHandled: () => {},
  });
}

/**
 * Para os `catch` dos formulários: erros de validação ("Dê um nome para a pelada") são esperados
 * e já aparecem no formulário; qualquer outro erro é inesperado e é registrado.
 */
export function registrarErroInesperado(origem: string, erro: unknown) {
  if (erro instanceof Error && erro.name === 'ErroValidacao') return;
  registrarErro(origem, erro);
}

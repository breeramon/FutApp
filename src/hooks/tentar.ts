import { registrarErro } from '@/diagnostico/erros';

/**
 * Roda uma ação de botão (gravar, sortear, remover) e, se der erro, não deixa ele passar em silêncio:
 * registra o erro (alerta na tela durante os testes, terminal do Expo e Ajustes › Erros registrados).
 *
 * Sem isso, um erro dentro de um `onPress` assíncrono simplesmente some: o botão "não faz nada".
 *
 * @returns true se a ação deu certo.
 */
export async function tentar(descricao: string, acao: () => Promise<unknown>): Promise<boolean> {
  try {
    await acao();
    return true;
  } catch (e) {
    registrarErro(descricao, e);
    return false;
  }
}

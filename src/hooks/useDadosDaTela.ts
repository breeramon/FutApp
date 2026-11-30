import { useFocusEffect } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { registrarErro } from '@/diagnostico/erros';

/**
 * Carrega dados do banco sempre que a tela aparece (inclusive ao voltar de outra tela).
 * Assim, ao cadastrar um jogador e voltar, a lista já vem atualizada.
 *
 * @param chave muda quando a tela precisa recarregar por outro motivo (ex.: o id da pelada).
 * @param carregar função que lê do banco e devolve os dados.
 */
export function useDadosDaTela<T>(chave: string, carregar: (db: SQLiteDatabase) => Promise<T>) {
  const db = useSQLiteContext();
  const [estado, setEstado] = useState<{ dados?: T; erro?: Error; pedido?: string }>({});
  const [versao, setVersao] = useState(0);

  // Guarda sempre a versão mais nova de `carregar` sem precisar recarregar a cada renderização.
  const carregarRef = useRef(carregar);
  useEffect(() => {
    carregarRef.current = carregar;
  });

  // Muda quando a tela troca de assunto (chave) ou quando alguém pede para recarregar (versao).
  // ATENÇÃO: `pedido` precisa ser USADO dentro da função abaixo, e não só listado nas dependências.
  // O React Compiler (ligado no app.json) recalcula as dependências pelo que a função usa de fato
  // e ignora as que ela não usa; foi isso que fez o "Ressortear" não atualizar a tela.
  const pedido = `${chave}#${versao}`;

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      carregarRef
        .current(db)
        .then((dados) => {
          if (ativo) setEstado({ dados, pedido });
        })
        .catch((e: unknown) => {
          const erro = e instanceof Error ? e : new Error(String(e));
          // Alerta nos testes, terminal do Expo, DevTools (tecla j) e Ajustes › Erros registrados.
          registrarErro(`Carregar tela (${pedido})`, erro);
          if (ativo) setEstado((atual) => ({ ...atual, erro, pedido }));
        });
      // Se a pessoa sair da tela antes de terminar, o resultado é descartado.
      return () => {
        ativo = false;
      };
    }, [db, pedido]),
  );

  // Um erro de leitura sobe para a tela de erro do Expo Router (com o botão de tentar de novo),
  // em vez de deixar a tela carregando para sempre sem explicação.
  if (estado.erro) throw estado.erro;

  return {
    dados: estado.dados,
    carregando: estado.dados === undefined,
    recarregar: () => setVersao((v) => v + 1),
  };
}

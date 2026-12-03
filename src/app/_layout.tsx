import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { migrarBanco } from '@/banco/migracoes';
import { instalarMonitorDeErros, registrarErro } from '@/diagnostico/erros';
import { carregarTermo } from '@/hooks/useTermo';
import { cores } from '@/tema/tema';

// Liga a captura de erros antes de qualquer tela abrir (ver src/diagnostico/erros.ts).
instalarMonitorDeErros();

/**
 * Layout raiz: envolve o app inteiro com o banco de dados.
 * O SQLiteProvider abre o arquivo pelada.db e roda migrarBanco antes de mostrar as telas,
 * então qualquer tela pode usar useSQLiteContext() sabendo que as tabelas já existem.
 */
export default function RootLayout() {
  return (
    <SQLiteProvider
      databaseName="pelada.db"
      onInit={async (db) => {
        await migrarBanco(db);
        // Carrega a palavra escolhida (baba ou racha) antes de qualquer tela aparecer.
        await carregarTermo(db);
      }}
      onError={(erro) => {
        // Erro ao abrir o banco ou ao rodar a migração: registra e deixa a tela de erro aparecer.
        registrarErro('Abrir banco de dados', erro);
        throw erro;
      }}
    >
      {/* Ícones da barra de status (hora, bateria) em preto, sobre o fundo branco. */}
      <StatusBar style="dark" />
      {/* Cada tela desenha o próprio cabeçalho (componente Cabecalho), então o padrão fica escondido. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
    </SQLiteProvider>
  );
}

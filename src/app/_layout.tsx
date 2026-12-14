import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { migrarBanco } from '@/banco/migracoes';
import { AberturaCapa, FUNDO_ABERTURA } from '@/componentes/AberturaCapa';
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
  // A capa aparece uma vez, ao abrir o app, por cima do banco e das telas.
  const [capa, setCapa] = useState(true);
  return (
    // GestureHandlerRootView: necessário para os gestos de arrastar (ex.: arrastar a barra das abas).
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: capa ? FUNDO_ABERTURA : cores.fundo }}>
      {/* Barra de status (hora, bateria): ícones claros sobre a capa preta, escuros sobre o app branco. */}
      <StatusBar style={capa ? 'light' : 'dark'} />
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
        {/* Cada tela desenha o próprio cabeçalho (componente Cabecalho), então o padrão fica escondido. */}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: cores.fundo },
          }}
        />
      </SQLiteProvider>
      {capa ? <AberturaCapa onFim={() => setCapa(false)} /> : null}
    </GestureHandlerRootView>
  );
}

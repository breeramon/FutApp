import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarraNavegacao, type AbaNavegacao } from '@/componentes';
import { espaco } from '@/tema/tema';
import { useTermo } from '@/hooks/useTermo';

// As três abas do app. A chave é o nome do arquivo da tela dentro de (abas).
// O rótulo da primeira aba segue a palavra escolhida ("Babas" ou "Rachas").
const abas = (inicio: string): readonly AbaNavegacao<string>[] => [
  { chave: 'index', rotulo: inicio, icone: 'bola' },
  { chave: 'historico', rotulo: 'Histórico', icone: 'historico' },
  { chave: 'ajustes', rotulo: 'Ajustes', icone: 'ajustes' },
];

type PropsBarra = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Troca a barra de abas padrão pela nossa barra em pílula, flutuando sobre o conteúdo. */
function BarraAbas({ state, navigateToTab }: PropsBarra) {
  const t = useTermo();
  const insets = useSafeAreaInsets();
  const ativa = state.routes[state.index]?.name ?? 'index';
  // A navegação identifica cada aba por uma chave interna; aqui achamos a chave pelo nome do arquivo.
  const selecionar = (nome: string) => {
    const destino = state.routes.findIndex((r) => r.name === nome);
    if (destino < 0 || destino === state.index) return;
    navigateToTab(state.routes[destino].key);
  };
  return (
    <View pointerEvents="box-none" style={[styles.flutuante, { bottom: insets.bottom + espaco.lg }]}>
      <BarraNavegacao abas={abas(t.Nomes)} ativa={ativa} onSelecionar={selecionar} />
    </View>
  );
}

/**
 * Troca de abas animada pelo próprio navegador ("shift"): a tela que sai e a que entra deslizam juntas
 * para o lado da aba escolhida enquanto esmaecem. Como é o navegador que anima as duas, nenhuma tela
 * aparece "pronta" antes da hora (o que causava a piscada da versão anterior).
 * 300 ms, a mesma duração e curva da pílula do menu.
 */
const OPCOES_ABAS = {
  headerShown: false,
  animation: 'shift',
  transitionSpec: { animation: 'timing', config: { duration: 300, easing: Easing.out(Easing.cubic) } },
} as const;

/**
 * O grupo "(abas)" fica entre parênteses para não aparecer no endereço das telas:
 * a tela inicial continua sendo "/", e não "/abas".
 */
export default function LayoutAbas() {
  const t = useTermo();
  return (
    <Tabs screenOptions={OPCOES_ABAS} tabBar={(props) => <BarraAbas {...props} />}>
      <Tabs.Screen name="index" options={{ title: t.Nomes }} />
      <Tabs.Screen name="historico" options={{ title: 'Histórico' }} />
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  flutuante: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});

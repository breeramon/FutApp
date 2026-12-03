import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/componentes';
import { registrarErroInesperado } from '@/diagnostico/erros';
import { OPCOES_TERMO, type Termo } from '@/dominio/termo';
import { definirTermo, useTermoEscolhido } from '@/hooks/useTermo';

/** "Baba | Racha": escolhe como o app chama o grupo. Fica no topo da tela inicial e em Ajustes. */
export function SeletorTermo() {
  const db = useSQLiteContext();
  const escolhido = useTermoEscolhido();

  function escolher(termo: Termo) {
    if (termo === escolhido) return;
    definirTermo(db, termo).catch((e) => registrarErroInesperado('Trocar baba/racha', e));
  }

  return (
    <View style={styles.linha} accessibilityRole="radiogroup" accessibilityLabel="Como chamar o grupo">
      {OPCOES_TERMO.map((o) => (
        <Chip key={o.valor} rotulo={o.rotulo} ativo={o.valor === escolhido} onPress={() => escolher(o.valor)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 6 },
});

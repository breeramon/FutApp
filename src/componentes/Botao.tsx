import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { altura, cores, espaco, raio, texto } from '@/tema/tema';

import { Icone, type NomeIcone } from './Icone';

/**
 * - primario: verde, ação principal da tela ("Sortear times")
 * - secundario: contorno cinza ("Ressortear", "Colar lista")
 * - escuro: preto ("Encerrar partida")
 * - pequeno: contorno, mais baixo e do tamanho do texto, para ações no meio da tela ("Criar nova", "Marcar todos")
 * - perigo: contorno e texto vermelhos ("Excluir pelada", "Remover da pelada")
 */
export type VarianteBotao = 'primario' | 'secundario' | 'escuro' | 'pequeno' | 'perigo';

interface Props {
  titulo: string;
  onPress?: () => void;
  variante?: VarianteBotao;
  icone?: NomeIcone;
  /** Altura 44 em vez de 52, para botões lado a lado ou dentro de cards. */
  compacto?: boolean;
  desativado?: boolean;
  carregando?: boolean;
  style?: StyleProp<ViewStyle>;
}

const ESTILO_VARIANTE: Record<VarianteBotao, { fundo: string; borda?: string; cor: string }> = {
  primario: { fundo: cores.primaria, cor: cores.textoInverso },
  secundario: { fundo: cores.fundo, borda: cores.borda, cor: cores.texto },
  escuro: { fundo: cores.texto, cor: cores.textoInverso },
  pequeno: { fundo: cores.fundo, borda: cores.borda, cor: cores.primaria },
  perigo: { fundo: cores.fundo, borda: cores.perigo, cor: cores.perigo },
};

export function Botao({ titulo, onPress, variante = 'primario', icone, compacto, desativado, carregando, style }: Props) {
  const v = ESTILO_VARIANTE[variante];
  const pequeno = variante === 'pequeno';
  const bloqueado = desativado || carregando;

  return (
    <Pressable
      onPress={onPress}
      disabled={bloqueado}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityState={{ disabled: bloqueado, busy: carregando }}
      hitSlop={pequeno ? 6 : undefined}
      style={({ pressed }) => [
        styles.base,
        pequeno ? styles.pequeno : { height: compacto ? altura.botaoCompacto : altura.botao },
        { backgroundColor: v.fundo, borderColor: v.borda ?? 'transparent', borderWidth: v.borda ? 1 : 0 },
        desativado && { backgroundColor: cores.desativado, borderColor: 'transparent' },
        pressed && !bloqueado && { opacity: 0.75 },
        style,
      ]}
    >
      {carregando ? (
        <ActivityIndicator color={v.cor} />
      ) : (
        <View style={styles.conteudo}>
          {icone ? <Icone nome={icone} tamanho={pequeno ? 16 : compacto ? 18 : 20} cor={desativado ? cores.textoSecundario : v.cor} /> : null}
          <Text
            style={[texto.botao, (compacto || pequeno) && styles.textoCompacto, { color: desativado ? cores.textoSecundario : v.cor }]}
            numberOfLines={1}
          >
            {titulo}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: raio.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco.lg },
  pequeno: { height: 36, paddingHorizontal: espaco.md, borderRadius: raio.md, alignSelf: 'flex-start' },
  conteudo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoCompacto: { fontSize: 14 },
});

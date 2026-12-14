import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { cores, raio, sombra } from '@/tema/tema';

import { Icone, type NomeIcone } from './Icone';

export interface AbaNavegacao<T extends string> {
  chave: T;
  rotulo: string;
  icone: NomeIcone;
}

interface Props<T extends string> {
  abas: readonly AbaNavegacao<T>[];
  ativa: T;
  onSelecionar: (chave: T) => void;
}

// Medidas fixas da barra: cada aba tem 84 de largura, 4 de espaço entre elas e 6 de margem interna.
const LARGURA_ABA = 84;
const ESPACO = 4;
const MARGEM = 6;
const PASSO = LARGURA_ABA + ESPACO;
/** Movimento do destaque: mesma duração (300 ms) e curva da entrada da tela, para os dois andarem juntos. */
const MOVIMENTO = { duration: 300, easing: Easing.out(Easing.cubic) };

/**
 * Barra flutuante em formato de pílula (Babas, Histórico, Ajustes).
 * - O destaque verde desliza até a aba tocada (300 ms).
 * - Segurar e arrastar a barra para os lados leva o destaque junto com o dedo; ao soltar, abre a aba
 *   em que ele parou.
 */
export function BarraNavegacao<T extends string>({ abas, ativa, onSelecionar }: Props<T>) {
  const indiceAtiva = Math.max(0, abas.findIndex((a) => a.chave === ativa));
  const ultimo = abas.length - 1;

  // Posição do destaque, em "abas" (0, 1, 2... e valores no meio enquanto arrasta).
  const posicao = useSharedValue(indiceAtiva);
  const inicioArraste = useSharedValue(indiceAtiva);
  const arrastando = useSharedValue(false);
  // Aba sob o destaque durante o arraste, para pintar o ícone e o texto dela de verde.
  const [abaSobDedo, setAbaSobDedo] = useState<number | null>(null);

  // Quando a aba muda (toque, arraste ou navegação por outro lugar), o destaque desliza até ela.
  useEffect(() => {
    posicao.set(withTiming(indiceAtiva, MOVIMENTO));
  }, [indiceAtiva, posicao]);

  function escolherPorIndice(indice: number) {
    setAbaSobDedo(null);
    const aba = abas[indice];
    if (aba && aba.chave !== ativa) onSelecionar(aba.chave);
  }

  const arrastar = usePanGesture({
    // Só vira arraste depois de mover 8 pontos na horizontal; um toque normal continua indo para o botão.
    activeOffsetX: [-8, 8],
    failOffsetY: [-20, 20],
    onActivate: () => {
      'worklet';
      arrastando.set(true);
      inicioArraste.set(posicao.get());
    },
    onUpdate: (e) => {
      'worklet';
      const valor = inicioArraste.get() + e.translationX / PASSO;
      posicao.set(Math.min(ultimo, Math.max(0, valor)));
    },
    onDeactivate: () => {
      'worklet';
      arrastando.set(false);
      const destino = Math.round(posicao.get());
      posicao.set(withTiming(destino, MOVIMENTO));
      scheduleOnRN(escolherPorIndice, destino);
    },
  });

  // Só durante o arraste: avisa qual aba está sob o destaque (e só quando muda, para não redesenhar à toa).
  useAnimatedReaction(
    () => (arrastando.get() ? Math.round(posicao.get()) : -1),
    (atual, anterior) => {
      if (atual >= 0 && atual !== anterior) scheduleOnRN(setAbaSobDedo, atual);
    },
  );

  const estiloDestaque = useAnimatedStyle(() => ({
    transform: [{ translateX: posicao.get() * PASSO }],
  }));

  const destacada = abaSobDedo ?? indiceAtiva;

  return (
    <GestureDetector gesture={arrastar}>
      <View style={styles.barra} accessibilityRole="tablist">
        <Animated.View pointerEvents="none" style={[styles.destaque, estiloDestaque]} />
        {abas.map((aba, i) => {
          const selecionada = i === destacada;
          const cor = selecionada ? cores.primaria : cores.textoMedio;
          return (
            <Pressable
              key={aba.chave}
              onPress={() => onSelecionar(aba.chave)}
              accessibilityRole="tab"
              accessibilityState={{ selected: aba.chave === ativa }}
              accessibilityLabel={aba.rotulo}
              accessibilityHint="Arraste a barra para os lados para trocar de tela."
              style={styles.aba}
            >
              <Icone nome={aba.icone} tamanho={20} cor={cor} />
              <Text style={[styles.rotulo, { color: cor, fontWeight: selecionada ? '600' : '500' }]}>{aba.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    gap: ESPACO,
    padding: MARGEM,
    backgroundColor: cores.fundo,
    borderRadius: raio.pilula,
    ...sombra.flutuante,
  },
  // A pílula verde clara fica atrás das abas e é ela que desliza.
  destaque: {
    position: 'absolute',
    top: MARGEM,
    bottom: MARGEM,
    left: MARGEM,
    width: LARGURA_ABA,
    borderRadius: raio.pilula,
    backgroundColor: cores.primariaSuave,
  },
  aba: { width: LARGURA_ABA, paddingVertical: 8, borderRadius: raio.pilula, alignItems: 'center', gap: 2 },
  rotulo: { fontSize: 11 },
});

import { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet } from 'react-native';

// A capa do FutSort (estilo capa de jogo dos anos 2000). A imagem já vem com faixa preta em cima e
// o verde esticado embaixo, então "cover" só corta essas sobras e nunca o logo, em qualquer celular em pé.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CAPA = require('../../assets/images/capa-abertura.jpg');

/** Quanto tempo a capa fica parada antes de começar a sumir (ms). */
const DURACAO = 1600;
/** Duração do esmaecer (ms). */
const SUMIR = 400;

/**
 * Tela de abertura: a capa em tela cheia por ~2 segundos, que some com um esmaecer.
 * Fica por cima de tudo enquanto o banco abre; um toque pula direto para o app.
 */
export function AberturaCapa({ onFim }: { onFim: () => void }) {
  const opacidade = useRef(new Animated.Value(1)).current;
  const terminou = useRef(false);

  function sumir() {
    if (terminou.current) return;
    terminou.current = true;
    Animated.timing(opacidade, { toValue: 0, duration: SUMIR, useNativeDriver: true }).start(() => onFim());
  }

  useEffect(() => {
    const espera = setTimeout(sumir, DURACAO);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.fundo, { opacity: opacidade }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={sumir}
        accessibilityRole="button"
        accessibilityLabel="FutSort. Toque para entrar."
      >
        <Image source={CAPA} style={styles.imagem} resizeMode="cover" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fundo: { backgroundColor: '#000', zIndex: 10 },
  // Largura e altura explícitas: sem elas, uma imagem do projeto (require) assume o tamanho do arquivo
  // (1080 × 2700) e passa por cima do absoluteFill, ficando enorme e cortada.
  imagem: { width: '100%', height: '100%' },
});

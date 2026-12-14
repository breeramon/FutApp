import { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, useWindowDimensions } from 'react-native';

// Logo do FutSort (pódio + "futsort.") sobre o mesmo fundo quase preto da imagem original,
// para o recorte do logo não aparecer como um retângulo.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const LOGO = require('../../assets/images/logo-abertura.png');
/** Cor do fundo da arte do logo (também usada na abertura nativa, no app.json). */
export const FUNDO_ABERTURA = '#0C0C0C';
/** Proporção do recorte do logo (largura / altura), para ele nunca ser esticado. */
const PROPORCAO_LOGO = 1054 / 346;

/** Quanto tempo o logo fica parado antes de começar a sumir (ms). */
const DURACAO = 1600;
/** Duração do esmaecer (ms). */
const SUMIR = 400;

/**
 * Tela de espera: o logo centralizado sobre fundo escuro por ~2 segundos, que some com um esmaecer.
 * Fica por cima de tudo enquanto o banco abre; um toque pula direto para o app.
 */
export function AberturaCapa({ onFim }: { onFim: () => void }) {
  const opacidade = useRef(new Animated.Value(1)).current;
  const terminou = useRef(false);
  // Largura e altura em números: sem elas, uma imagem do projeto (require) assume o tamanho do arquivo.
  const { width } = useWindowDimensions();
  const larguraLogo = Math.min(width * 0.78, 420);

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
      <Pressable style={styles.centro} onPress={sumir} accessibilityRole="button" accessibilityLabel="FutSort. Toque para entrar.">
        <Image source={LOGO} style={{ width: larguraLogo, height: larguraLogo / PROPORCAO_LOGO }} resizeMode="contain" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fundo: { backgroundColor: FUNDO_ABERTURA, zIndex: 10 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

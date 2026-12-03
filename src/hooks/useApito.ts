import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useEffect } from 'react';

import { registrarErroInesperado } from '@/diagnostico/erros';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SOM_APITO = require('../../assets/sons/apito.wav');

/**
 * Prepara o som do apito (três toques, o último longo) e devolve a função que toca.
 * O player é criado quando a tela abre e liberado quando ela fecha.
 */
export function useApito(): () => void {
  const player = useAudioPlayer(SOM_APITO);

  useEffect(() => {
    // No iPhone, toca mesmo com a chave do silencioso ligada (no Android isso não muda nada).
    setAudioModeAsync({ playsInSilentMode: true }).catch((e) => registrarErroInesperado('Configurar áudio', e));
  }, []);

  return () => {
    try {
      // Volta ao início para poder tocar de novo depois de já ter tocado.
      player.seekTo(0).catch(() => {});
      player.play();
    } catch (e) {
      registrarErroInesperado('Tocar apito', e);
    }
  };
}

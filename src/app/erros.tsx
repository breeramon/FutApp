import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Botao, Cabecalho, Card, EstadoVazio, Tela } from '@/componentes';
import { limparErros, listarErros, ouvirErros } from '@/diagnostico/erros';
import { cores, espaco, texto } from '@/tema/tema';

/**
 * Lista dos erros registrados desde que o app abriu (some ao fechar o app).
 * Serve para os testes: mostra o que aconteceu, quando e em qual arquivo/linha.
 */
export default function ErrosRegistrados() {
  const [, setVersao] = useState(0);
  const [aberto, setAberto] = useState<number | null>(null);
  useEffect(() => ouvirErros(() => setVersao((v) => v + 1)), []);
  const erros = listarErros();

  return (
    <Tela rodape={erros.length > 0 ? <Botao titulo="Limpar lista" variante="secundario" onPress={limparErros} /> : undefined}>
      <Cabecalho titulo="Erros registrados" subtitulo="Desde que o app foi aberto." onVoltar={() => router.back()} />
      {erros.length === 0 ? (
        <EstadoVazio icone="check" titulo="Nenhum erro" mensagem="Quando algo der errado, ele aparece aqui com os detalhes." />
      ) : (
        <View style={styles.lista}>
          {erros.map((e, i) => (
            <Card key={`${e.quando.getTime()}-${i}`} style={styles.card}>
              <Text style={styles.hora}>
                {e.quando.toLocaleTimeString('pt-BR')} · {e.origem}
              </Text>
              <Text style={texto.corpoForte} selectable>
                {e.mensagem}
              </Text>
              {e.pilha ? (
                <>
                  <Botao
                    titulo={aberto === i ? 'Esconder detalhes' : 'Ver onde aconteceu'}
                    variante="pequeno"
                    onPress={() => setAberto(aberto === i ? null : i)}
                  />
                  {aberto === i ? (
                    <Text style={styles.pilha} selectable>
                      {e.pilha}
                    </Text>
                  ) : null}
                </>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Tela>
  );
}

const styles = StyleSheet.create({
  lista: { gap: espaco.md },
  card: { gap: espaco.xs },
  hora: { fontSize: 12, fontWeight: '600', color: cores.textoSecundario },
  pilha: { fontSize: 11, fontFamily: 'monospace', color: cores.textoMedio },
});

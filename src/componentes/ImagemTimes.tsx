import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { descreverData } from '@/dominio/agenda';
import { nomesCurtos, sinalizacoes, type DadosCompartilhar } from '@/dominio/compartilhar';
import { cores, espaco, raio } from '@/tema/tema';

import { BolaCor } from './Listas';

interface Props {
  dados: DadosCompartilhar;
  /** A tela de compartilhar usa a ref para "fotografar" este componente e gerar a imagem. */
  ref?: Ref<ComponentRef<typeof View>>;
}

/**
 * A imagem que vai para o WhatsApp: cabeçalho da pelada e um card por time (Time A primeiro),
 * com os jogadores por posição, os avisos e a ordem do gol; reservas no fim.
 * Fundo e cores fixos (sem depender do tema do celular), para a imagem sair sempre igual.
 */
export function ImagemTimes({ dados, ref }: Props) {
  const todos = [...dados.times.flatMap((t) => t.jogadores), ...dados.reservas].map((j) => j.nome);
  const curtos = nomesCurtos(todos);
  const curto = (nome: string) => curtos[todos.indexOf(nome)] ?? nome;

  return (
    // collapsable={false}: no Android, garante que esta View existe de verdade para ser fotografada.
    <View ref={ref} collapsable={false} style={styles.imagem}>
      <View style={styles.cabecalho}>
        <Text style={styles.titulo}>{dados.dia.nomePelada}</Text>
        <Text style={styles.subtitulo}>
          {dados.dia.nomeModalidade} · {descreverData(dados.dia.data, new Date())}
        </Text>
      </View>

      <View style={styles.grade}>
        {dados.times.map((t) => {
          const avisos = sinalizacoes(t);
          return (
            <View key={t.nome + t.cor} style={styles.card}>
              <View style={styles.topoCard}>
                <BolaCor cor={t.cor} tamanho={12} />
                <Text style={styles.nomeTime} numberOfLines={1}>
                  {t.nome}
                </Text>
                <Text style={styles.contagem}>
                  {t.jogadores.length}/{t.vagas}
                </Text>
              </View>
              {t.jogadores.map((j) => (
                <View key={j.nome} style={styles.jogador}>
                  <Text style={styles.posicao}>{j.posicao}</Text>
                  <Text style={styles.nome} numberOfLines={1}>
                    {curto(j.nome)}
                  </Text>
                </View>
              ))}
              {avisos.length > 0 ? <Text style={styles.aviso}>⚠ {avisos.join(' · ')}</Text> : null}
              {t.semGoleiro && t.ordemGoleiro.length > 0 ? (
                <Text style={styles.ordem}>Gol: {t.ordemGoleiro.map((j) => curto(j.nome)).join(' → ')}</Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {dados.reservas.length > 0 ? (
        <View style={[styles.card, styles.reservas]}>
          <Text style={styles.nomeTime}>Reservas</Text>
          <Text style={styles.nome}>{dados.reservas.map((j) => curto(j.nome)).join(', ')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  imagem: { backgroundColor: cores.superficieAlt, borderRadius: raio.xl, overflow: 'hidden' },
  cabecalho: { backgroundColor: cores.primaria, paddingVertical: 14, paddingHorizontal: espaco.lg },
  titulo: { color: cores.textoInverso, fontSize: 17, fontWeight: '700' },
  subtitulo: { color: cores.textoInverso, fontSize: 12, opacity: 0.9, marginTop: 2 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: espaco.md },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: cores.fundo,
    borderRadius: raio.md,
    borderWidth: 1,
    borderColor: cores.divisor,
    paddingVertical: espaco.sm,
    paddingHorizontal: 10,
  },
  reservas: { marginHorizontal: espaco.md, marginBottom: espaco.md, gap: 4 },
  topoCard: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  nomeTime: { flex: 1, fontSize: 13, fontWeight: '700', color: cores.texto },
  contagem: { fontSize: 11, fontWeight: '600', color: cores.textoSecundario },
  jogador: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  posicao: { width: 28, fontSize: 10, fontWeight: '700', color: cores.textoSecundario },
  nome: { flex: 1, fontSize: 12, color: cores.texto },
  aviso: { marginTop: 4, fontSize: 10, fontWeight: '600', color: cores.alertaTexto },
  ordem: { marginTop: 2, fontSize: 10, lineHeight: 14, color: cores.alertaTexto },
});

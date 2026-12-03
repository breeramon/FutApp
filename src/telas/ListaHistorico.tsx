import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { listarHistorico, type ItemHistorico } from '@/banco/repositorios/historico';
import { listarPeladas } from '@/banco/repositorios/peladas';
import { Carregando, Chip, EstadoVazio, Etiqueta, ItemLista, TituloSecao, type TomEtiqueta } from '@/componentes';
import { descreverData } from '@/dominio/agenda';
import { agruparPorMes, descreverNumeros, destinoDoDia, ROTULO_STATUS } from '@/dominio/historico';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { espaco } from '@/tema/tema';
import type { StatusDiaDeJogo } from '@/tipos/modelos';
import { useTermo } from '@/hooks/useTermo';

const TOM_STATUS: Record<StatusDiaDeJogo, TomEtiqueta> = {
  presenca: 'alerta',
  sorteado: 'neutra',
  emAndamento: 'sucesso',
  encerrado: 'neutra',
};

interface Props {
  /** Só os dias desta pelada (tela da pelada). Sem ele, mostra todas e os filtros por pelada (aba Histórico). */
  idPelada?: string;
}

/** Lista de dias de jogo agrupada por mês. Usada pela aba Histórico e pelo Histórico de uma pelada. */
export function ListaHistorico({ idPelada }: Props) {
  const t = useTermo();
  // null = todas as peladas.
  const [filtro, setFiltro] = useState<string | null>(null);
  const { dados } = useDadosDaTela(`historico-${idPelada ?? 'todas'}`, async (db) => ({
    dias: await listarHistorico(db, idPelada),
    peladas: idPelada ? [] : await listarPeladas(db),
  }));

  if (!dados) return <Carregando />;

  const { dias, peladas } = dados;
  if (dias.length === 0) {
    return (
      <EstadoVazio
        icone="historico"
        titulo="Nenhum dia de jogo ainda"
        mensagem={
          idPelada
            ? `Os dias de jogo deste ${t.nome} aparecem aqui assim que você criar o primeiro.`
            : `Os dias de jogo de todos os ${t.nomes} aparecem aqui assim que você criar o primeiro.`
        }
      />
    );
  }

  // Só mostra filtros das peladas que têm algum dia de jogo.
  const peladasComDias = peladas.filter((p) => dias.some((d) => d.idPelada === p.idPelada));
  const filtroValido = filtro && peladasComDias.some((p) => p.idPelada === filtro) ? filtro : null;
  const visiveis = filtroValido ? dias.filter((d) => d.idPelada === filtroValido) : dias;
  const mostrarPelada = !idPelada && !filtroValido;
  const hoje = new Date();

  return (
    <View style={styles.conteudo}>
      {peladasComDias.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtros}>
          <Chip rotulo="Todas" ativo={!filtroValido} onPress={() => setFiltro(null)} />
          {peladasComDias.map((p) => (
            <Chip key={p.idPelada} rotulo={p.nome} ativo={filtroValido === p.idPelada} onPress={() => setFiltro(p.idPelada)} />
          ))}
        </ScrollView>
      ) : null}

      {agruparPorMes(visiveis).map((grupo) => (
        <View key={grupo.titulo}>
          <TituloSecao titulo={grupo.titulo} />
          {grupo.itens.map((d) => (
            <ItemLista
              key={d.idDiaDeJogo}
              titulo={mostrarPelada ? `${d.nomePelada} · ${descreverData(d.data, hoje)}` : descreverData(d.data, hoje)}
              subtitulo={`${d.nomeModalidade} · ${descreverNumeros(d)}`}
              fim={d.status === 'encerrado' ? undefined : <Etiqueta rotulo={ROTULO_STATUS[d.status]} tom={TOM_STATUS[d.status]} />}
              seta
              onPress={() => abrirDia(d)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function abrirDia(d: ItemHistorico) {
  const params = { idDiaDeJogo: d.idDiaDeJogo };
  const destino = destinoDoDia(d);
  if (destino === 'presenca') router.push({ pathname: '/jogo/[idDiaDeJogo]/presenca', params });
  else if (destino === 'resumo') router.push({ pathname: '/jogo/[idDiaDeJogo]/resumo', params });
  else router.push({ pathname: '/jogo/[idDiaDeJogo]/times', params });
}

const styles = StyleSheet.create({
  conteudo: { gap: espaco.xl },
  filtros: { gap: espaco.sm, paddingRight: espaco.lg },
});

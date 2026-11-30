import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { dataDeHoje, dataParaTexto, type DadosDiaDeJogo } from '@/banco/repositorios/diasDeJogo';
import { listarModalidades } from '@/banco/repositorios/peladas';
import { Aviso, Botao, Cabecalho, Carregando, Seletor, Tela } from '@/componentes';
import { descreverData, proximaData, textoParaData } from '@/dominio/agenda';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { previsaoDosTimes } from '@/sorteio/sorteio';
import { espaco, texto } from '@/tema/tema';
import { registrarErroInesperado } from '@/diagnostico/erros';

const QUANTIDADES = [2, 3, 4, 5, 6].map((n) => ({ valor: n, rotulo: String(n) }));

interface Props {
  titulo: string;
  textoBotao: string;
  /** Valores iniciais (modalidade padrão da pelada, ou o dia já criado). */
  inicial: DadosDiaDeJogo;
  /** Para sugerir a data do próximo jogo da pelada. */
  diaSemana: number | null;
  horario: string | null;
  /** Quantos estão confirmados (presentes) ou cadastrados, para prever os times. */
  totalJogadores: number;
  rotuloTotal: string;
  onSalvar: (dados: DadosDiaDeJogo) => Promise<void>;
  onVoltar: () => void;
}

/** Modalidade, quantidade de times e data do dia de jogo (tela 3 dos mockups). Serve para criar e alterar. */
export function FormularioDiaDeJogo(props: Props) {
  const { dados: modalidades } = useDadosDaTela('modalidades', listarModalidades);
  const [idModalidade, setIdModalidade] = useState(props.inicial.idModalidade);
  const [quantidade, setQuantidade] = useState(props.inicial.quantidadeTimes);
  const [data, setData] = useState(props.inicial.data);
  const [erro, setErro] = useState<string>();
  const [salvando, setSalvando] = useState(false);
  // No iPhone o calendário aparece dentro da tela; no Android ele abre numa janela própria.
  const [calendarioIos, setCalendarioIos] = useState(false);

  const agora = new Date();
  const hoje = dataDeHoje(agora);
  const amanha = dataParaTexto(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1));
  const proxima = props.diaSemana !== null ? dataParaTexto(proximaData(props.diaSemana, props.horario, agora)) : null;
  // Hoje, amanhã, o próximo dia da pelada e a data atual (se for outra), sem repetir.
  const opcoesData = [...new Set([hoje, amanha, proxima, data].filter((d): d is string => !!d))]
    .sort()
    .map((d) => ({ valor: d, rotulo: descreverData(d, agora) }));

  function aoEscolherData(evento: DateTimePickerEvent, escolhida?: Date) {
    setCalendarioIos(false);
    if (evento.type === 'set' && escolhida) setData(dataParaTexto(escolhida));
  }

  /** Abre o calendário nativo do celular. */
  function abrirCalendario() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: textoParaData(data), mode: 'date', onChange: aoEscolherData });
    } else {
      setCalendarioIos((aberto) => !aberto);
    }
  }

  async function salvar() {
    setSalvando(true);
    setErro(undefined);
    try {
      await props.onSalvar({ idModalidade, quantidadeTimes: quantidade, data });
    } catch (e) {
      registrarErroInesperado('Salvar dia de jogo', e);
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      setSalvando(false);
    }
  }

  const modalidade = modalidades?.find((m) => m.idModalidade === idModalidade);

  return (
    <Tela rodape={<Botao titulo={props.textoBotao} onPress={salvar} carregando={salvando} />}>
      <Cabecalho titulo={props.titulo} onVoltar={props.onVoltar} />

      {!modalidades || !modalidade ? (
        <Carregando />
      ) : (
        <View style={styles.campos}>
          <View style={styles.grupo}>
            <Text style={texto.rotulo}>Modalidade</Text>
            <Seletor
              rotulo="Modalidade"
              opcoes={modalidades.map((m) => ({ valor: m.idModalidade, rotulo: m.nome }))}
              valor={idModalidade}
              onChange={setIdModalidade}
            />
          </View>

          <View style={styles.grupo}>
            <Text style={texto.rotulo}>Quantidade de times</Text>
            <Seletor rotulo="Quantidade de times" formato="circulo" opcoes={QUANTIDADES} valor={quantidade} onChange={setQuantidade} />
          </View>

          <View style={styles.grupo}>
            <Text style={texto.rotulo}>Data</Text>
            <Seletor rotulo="Data" opcoes={opcoesData} valor={data} onChange={setData} colunas={2} />
            <Botao titulo="Outra data" icone="calendario" variante="secundario" compacto onPress={abrirCalendario} />
            {calendarioIos ? (
              <DateTimePicker value={textoParaData(data)} mode="date" display="inline" onChange={aoEscolherData} />
            ) : null}
          </View>

          <Aviso mensagem={explicarVagas(modalidade.nome, modalidade.jogadoresPorTime, quantidade, props.totalJogadores, props.rotuloTotal)} />

          {erro ? <Aviso tom="alerta" mensagem={erro} /> : null}
        </View>
      )}
    </Tela>
  );
}

function explicarVagas(nome: string, porTime: number, times: number, total: number, rotuloTotal: string): string {
  const p = previsaoDosTimes(total, times, porTime);
  const base = `${nome} tem ${porTime} por time, com 1 goleiro. Com ${times} times, são ${p.vagas} vagas.`;
  if (total === 0) return base;
  if (p.reservas > 0) return `${base} Com ${total} ${rotuloTotal}, ${p.reservas} ficam de reserva.`;
  if (p.incompletos > 0) {
    return `${base} Com ${total} ${rotuloTotal}, ${p.incompletos === 1 ? '1 time fica' : `${p.incompletos} times ficam`} com menos gente, e o sorteio acontece mesmo assim.`;
  }
  return `${base} Com ${total} ${rotuloTotal}, todos os times ficam completos.`;
}

const styles = StyleSheet.create({
  campos: { gap: espaco.xxl },
  grupo: { gap: espaco.sm },
});

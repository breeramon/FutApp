import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { ID_MODALIDADE } from '@/banco/migracoes';
import { ErroValidacao } from '@/banco/repositorios/comum';
import { listarModalidades, type DadosPelada, type ResumoPelada } from '@/banco/repositorios/peladas';
import { Aviso, Botao, Cabecalho, CampoTexto, Carregando, Seletor, Tela } from '@/componentes';
import { dataParaHorario, DIAS_SEMANA_CURTO, horarioParaData, mascararHorario, normalizarHorario } from '@/dominio/agenda';
import { useDadosDaTela } from '@/hooks/useDadosDaTela';
import { tentar } from '@/hooks/tentar';
import { cores, espaco, texto } from '@/tema/tema';
import { registrarErroInesperado } from '@/diagnostico/erros';
import { useTermo } from '@/hooks/useTermo';

const SEM_DIA = -1;
const OPCOES_DIA = [
  { valor: SEM_DIA, rotulo: 'Sem dia' },
  ...DIAS_SEMANA_CURTO.map((rotulo, valor) => ({ valor, rotulo })),
];

interface Props {
  /** Pelada sendo editada; sem ela, o formulário cria uma nova. */
  inicial?: ResumoPelada;
  onSalvar: (dados: DadosPelada) => Promise<void>;
  onVoltar: () => void;
  onExcluir?: () => Promise<void>;
}

/** O mesmo formulário serve para criar e para editar a pelada (tela 7 dos mockups). */
export function FormularioPelada({ inicial, onSalvar, onVoltar, onExcluir }: Props) {
  const t = useTermo();
  const { dados: modalidades } = useDadosDaTela('modalidades', listarModalidades);
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [idModalidade, setIdModalidade] = useState<string>(inicial?.idModalidadePadrao ?? ID_MODALIDADE.futsal);
  const [dia, setDia] = useState(inicial?.diaSemana ?? SEM_DIA);
  const [horario, setHorario] = useState(inicial?.horario ?? '');
  const [erros, setErros] = useState<{ nome?: string; horario?: string; geral?: string }>({});
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const horarioNormalizado = dia === SEM_DIA ? null : normalizarHorario(horario);
    if (dia !== SEM_DIA && horario.trim() && !horarioNormalizado) {
      setErros({ horario: 'Complete o horário, por exemplo 19:30.' });
      return;
    }
    setSalvando(true);
    setErros({});
    try {
      await onSalvar({
        nome,
        idModalidadePadrao: idModalidade,
        diaSemana: dia === SEM_DIA ? null : dia,
        horario: horarioNormalizado,
      });
    } catch (e) {
      registrarErroInesperado(`Salvar ${t.nome}`, e);
      if (e instanceof ErroValidacao && e.campo === 'nome') setErros({ nome: e.message });
      else setErros({ geral: e instanceof Error ? e.message : 'Não foi possível salvar.' });
      setSalvando(false);
    }
  }

  function confirmarExclusao() {
    Alert.alert(
      `Excluir ${t.nome}?`,
      `"${inicial?.nome}" some da lista. Os jogadores continuam cadastrados nos outros ${t.nomes}.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => tentar(`Excluir ${t.nome}`, async () => onExcluir?.()) },
      ],
    );
  }

  return (
    <Tela
      rodape={
        <Botao titulo={inicial ? 'Salvar' : `Criar ${t.nome}`} onPress={salvar} carregando={salvando} />
      }
    >
      <Cabecalho
        titulo={inicial ? `Editar ${t.nome}` : `Novo ${t.nome}`}
        subtitulo={inicial ? undefined : 'Depois você cadastra os jogadores.'}
        onVoltar={onVoltar}
      />

      {!modalidades ? (
        <Carregando />
      ) : (
        <View style={styles.campos}>
          <CampoTexto
            rotulo={`Nome do ${t.nome}`}
            placeholder="Ex.: Fut de quinta"
            value={nome}
            onChangeText={setNome}
            erro={erros.nome}
            autoFocus={!inicial}
            autoCapitalize="sentences"
            maxLength={60}
          />

          <View style={styles.grupo}>
            <Text style={texto.rotulo}>Modalidade padrão</Text>
            <Seletor
              rotulo="Modalidade padrão"
              opcoes={modalidades.map((m) => ({ valor: m.idModalidade, rotulo: m.nome }))}
              valor={idModalidade}
              onChange={setIdModalidade}
            />
            <Text style={texto.apoio}>Dá para trocar a modalidade em cada dia de jogo.</Text>
          </View>

          <View style={styles.grupo}>
            <Text style={texto.rotulo}>
              Dia da semana <Text style={styles.opcional}>(opcional)</Text>
            </Text>
            <Seletor rotulo="Dia da semana" opcoes={OPCOES_DIA} valor={dia} onChange={setDia} colunas={4} />
          </View>

          {dia !== SEM_DIA ? (
            <CampoHorario
              valor={horario}
              onChange={(v) => {
                setHorario(v);
                setErros((e) => ({ ...e, horario: undefined }));
              }}
              erro={erros.horario}
            />
          ) : null}

          {erros.geral ? <Aviso tom="alerta" mensagem={erros.geral} /> : null}

          {inicial && onExcluir ? <Botao titulo={`Excluir ${t.nome}`} icone="excluir" variante="perigo" onPress={confirmarExclusao} /> : null}
        </View>
      )}
    </Tela>
  );
}

interface CampoHorarioProps {
  valor: string;
  onChange: (horario: string) => void;
  erro?: string;
}

/**
 * Horário da pelada: digitado com máscara (só números, os ":" entram sozinhos, hora até 23 e minuto até 59)
 * ou escolhido no relógio do próprio celular, como o calendário do dia de jogo.
 */
function CampoHorario({ valor, onChange, erro }: CampoHorarioProps) {
  const [relogioIos, setRelogioIos] = useState(false);

  function aoEscolher(evento: DateTimePickerEvent, escolhido?: Date) {
    if (Platform.OS !== 'ios') setRelogioIos(false);
    if (evento.type === 'set' && escolhido) onChange(dataParaHorario(escolhido));
  }

  function abrirRelogio() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: horarioParaData(valor), mode: 'time', is24Hour: true, onChange: aoEscolher });
    } else {
      setRelogioIos((aberto) => !aberto);
    }
  }

  return (
    <View style={styles.grupo}>
      <View style={styles.linhaHorario}>
        <View style={styles.flex}>
          <CampoTexto
            rotulo="Horário"
            placeholder="00:00"
            value={valor}
            onChangeText={(t) => onChange(mascararHorario(t))}
            keyboardType="number-pad"
            maxLength={5}
          />
        </View>
        <Botao titulo="Relógio" icone="relogio" variante="secundario" onPress={abrirRelogio} />
      </View>
      {erro ? <Text style={styles.erro}>{erro}</Text> : null}
      {Platform.OS === 'ios' && relogioIos ? (
        <DateTimePicker value={horarioParaData(valor)} mode="time" display="spinner" locale="pt-BR" onChange={aoEscolher} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  linhaHorario: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco.sm },
  flex: { flex: 1 },
  erro: { fontSize: 13, color: cores.perigo },
  campos: { gap: espaco.xxl },
  grupo: { gap: espaco.sm },
  opcional: { fontWeight: '400', color: cores.textoSecundario },
});

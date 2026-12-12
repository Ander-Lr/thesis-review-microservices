import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { ESTADOS } from '../api/textos';
import type { Persona } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Estado } from '../componentes/Estado';
import { Modal } from '../componentes/Modal';

type Fila = { id: number; titulo: string; estado: string; periodo: string; estudiantes: Persona[]; tutor: Persona | null };

// La búsqueda usa GraphQL para pedir solo los campos que muestra la tabla
const CONSULTA = `query Buscar($estado: String, $titulo: String, $estudiante: String, $tutor: String) {
  trabajos(estado: $estado, titulo: $titulo, estudiante: $estudiante, tutor: $tutor) {
    id titulo estado periodo estudiantes { id nombre } tutor { id nombre }
  }
}`;

export function Trabajos({ usuario }: { usuario: Usuario }) {
  const [filas, setFilas] = useState<Fila[]>([]);
  const [filtros, setFiltros] = useState({ titulo: '', estado: '', estudiante: '', tutor: '' });
  const [error, setError] = useState('');
  const [creando, setCreando] = useState(false);
  const esDirector = usuario.roles.includes('director_carrera');

  const buscar = async (e?: FormEvent) => {
    e?.preventDefault();
    setError('');
    try {
      const variables = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v));
      const r = await http.post<{ data?: { trabajos: Fila[] }; errors?: { message: string }[] }>('/trabajos/graphql', { query: CONSULTA, variables });
      if (r.errors?.length) throw new Error('No se pudo buscar');
      setFilas(r.data?.trabajos ?? []);
    } catch (err) {
      setError(textoDeError(err));
    }
  };

  useEffect(() => { buscar(); }, []);

  return (
    <div className="pagina">
      <section className="tarjeta">
        <div className="tarjeta__cabecera">
          <h2>Trabajos de integración curricular</h2>
          {esDirector && <button className="boton" onClick={() => setCreando(true)}>Nuevo trabajo</button>}
        </div>
        <form className="formulario" onSubmit={buscar}>
          <div className="campo"><label htmlFor="f-titulo">Título</label>
            <input id="f-titulo" value={filtros.titulo} onChange={(e) => setFiltros({ ...filtros, titulo: e.target.value })} /></div>
          <div className="campo"><label htmlFor="f-estudiante">Estudiante</label>
            <input id="f-estudiante" value={filtros.estudiante} onChange={(e) => setFiltros({ ...filtros, estudiante: e.target.value })} /></div>
          <div className="campo"><label htmlFor="f-tutor">Tutor</label>
            <input id="f-tutor" value={filtros.tutor} onChange={(e) => setFiltros({ ...filtros, tutor: e.target.value })} /></div>
          <div className="campo"><label htmlFor="f-estado">Estado</label>
            <select id="f-estado" value={filtros.estado} onChange={(e) => setFiltros({ ...filtros, estado: e.target.value })}>
              <option value="">Todos</option>
              {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></div>
          <div className="formulario__acciones"><button className="boton">Buscar</button></div>
        </form>
        {error && <p className="error">{error}</p>}
        {filas.length === 0 ? <p className="vacio">No hay trabajos para mostrar</p> : (
          <div className="tabla__contenedor">
            <table className="tabla">
              <thead><tr><th>Título</th><th>Estudiantes</th><th>Tutor</th><th>Periodo</th><th>Estado</th></tr></thead>
              <tbody>
                {filas.map((t) => (
                  <tr key={t.id}>
                    <td><a href={`#/trabajos/${t.id}`}>{t.titulo}</a></td>
                    <td>{t.estudiantes.map((e) => e.nombre).join(', ')}</td>
                    <td>{t.tutor?.nombre ?? 'Sin asignar'}</td>
                    <td>{t.periodo}</td>
                    <td><Estado valor={t.estado} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {creando && <NuevoTrabajo alCerrar={() => setCreando(false)} alCrear={() => { setCreando(false); buscar(); }} />}
    </div>
  );
}

function NuevoTrabajo({ alCerrar, alCrear }: { alCerrar: () => void; alCrear: () => void }) {
  const avisar = useAvisos();
  const [estudiantes, setEstudiantes] = useState<Persona[]>([]);
  const [datos, setDatos] = useState({ titulo: '', periodo: '2026 II', nrc: '' });
  const [elegidos, setElegidos] = useState<number[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    http.get<Persona[]>('/usuarios?tipo=estudiante').then(setEstudiantes).catch((e) => setError(textoDeError(e)));
  }, []);

  const alternar = (id: number) =>
    setElegidos((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id].slice(-2)));

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.post('/trabajos', { ...datos, nrc: datos.nrc || undefined, estudiantes: elegidos });
      avisar('Trabajo creado');
      alCrear();
    } catch (err) {
      setError(textoDeError(err));
    }
  };

  return (
    <Modal titulo="Nuevo trabajo con perfil aprobado" alCerrar={alCerrar}>
      <form className="formulario" onSubmit={crear}>
        <div className="campo campo--ancho"><label htmlFor="n-titulo">Título</label>
          <input id="n-titulo" required minLength={10} value={datos.titulo} onChange={(e) => setDatos({ ...datos, titulo: e.target.value })} /></div>
        <div className="campo"><label htmlFor="n-periodo">Periodo</label>
          <input id="n-periodo" required value={datos.periodo} onChange={(e) => setDatos({ ...datos, periodo: e.target.value })} /></div>
        <div className="campo"><label htmlFor="n-nrc">NRC</label>
          <input id="n-nrc" value={datos.nrc} onChange={(e) => setDatos({ ...datos, nrc: e.target.value })} /></div>
        <fieldset className="campo campo--ancho">
          <legend>Estudiantes, uno o dos</legend>
          {estudiantes.map((p) => (
            <label key={p.id} className="casilla">
              <input type="checkbox" checked={elegidos.includes(p.id)} onChange={() => alternar(p.id)} /> {p.nombre}
            </label>
          ))}
        </fieldset>
        {error && <p className="error campo--ancho">{error}</p>}
        <div className="formulario__acciones"><button className="boton" disabled={elegidos.length === 0}>Crear trabajo</button></div>
      </form>
    </Modal>
  );
}

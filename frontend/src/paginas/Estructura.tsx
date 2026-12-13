import { useEffect, useState } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import type { Carrera } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';

type Sede = { id: number; nombre: string };
type Departamento = { id: number; nombre: string; sede_id: number };

// Consulta de sedes y carreras, el administrador además ajusta los parámetros
export function Estructura({ usuario }: { usuario: Usuario }) {
  const avisar = useAvisos();
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const esAdmin = usuario.roles.includes('administrador');

  const cargar = () => {
    http.get<Sede[]>('/sedes').then(setSedes).catch(() => {});
    http.get<Departamento[]>('/departamentos').then(setDepartamentos).catch(() => {});
    http.get<Carrera[]>('/carreras').then(setCarreras).catch(() => {});
  };
  useEffect(cargar, []);

  const guardar = async (c: Carrera) => {
    try {
      const { norma_citacion, paginas_min, paginas_max, umbral_similitud, requiere_oponente } = c;
      await http.put(`/carreras/${c.id}/parametros`, { norma_citacion, paginas_min, paginas_max, umbral_similitud, requiere_oponente });
      avisar(`Parámetros de ${c.nombre} guardados`);
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };

  const editar = (id: number, cambio: Partial<Carrera>) => setCarreras((lista) => lista.map((c) => (c.id === id ? { ...c, ...cambio } : c)));

  return (
    <section className="tarjeta">
      <h2>Estructura académica</h2>
      {sedes.map((s) => (
        <div key={s.id}>
          <h3>{s.nombre}</h3>
          {departamentos.filter((d) => d.sede_id === s.id).map((d) => (
            <div key={d.id} className="departamento">
              <h4>{d.nombre}</h4>
              <div className="tabla__contenedor">
                <table className="tabla">
                  <thead><tr><th>Carrera</th><th>Modalidad</th><th>Citación</th><th>Páginas mínimo</th><th>Páginas máximo</th><th>Similitud máxima</th><th>Oponente</th>{esAdmin && <th />}</tr></thead>
                  <tbody>
                    {carreras.filter((c) => c.departamento_id === d.id).map((c) => (
                      <tr key={c.id}>
                        <td>{c.nombre}</td>
                        <td>{c.modalidad}</td>
                        <td>{esAdmin ? (
                          <select aria-label="Norma de citación" value={c.norma_citacion} onChange={(e) => editar(c.id, { norma_citacion: e.target.value })}>
                            <option>APA 7</option><option>IEEE</option>
                          </select>) : c.norma_citacion}</td>
                        <td>{esAdmin ? <input aria-label="Páginas mínimo" type="number" value={c.paginas_min} onChange={(e) => editar(c.id, { paginas_min: Number(e.target.value) })} /> : c.paginas_min}</td>
                        <td>{esAdmin ? <input aria-label="Páginas máximo" type="number" value={c.paginas_max} onChange={(e) => editar(c.id, { paginas_max: Number(e.target.value) })} /> : c.paginas_max}</td>
                        <td>{esAdmin ? <input aria-label="Similitud máxima" type="number" value={c.umbral_similitud} onChange={(e) => editar(c.id, { umbral_similitud: Number(e.target.value) })} /> : `${c.umbral_similitud}%`}</td>
                        <td>{esAdmin ? <input aria-label="Requiere oponente" type="checkbox" checked={c.requiere_oponente} onChange={(e) => editar(c.id, { requiere_oponente: e.target.checked })} /> : (c.requiere_oponente ? 'Sí' : 'No')}</td>
                        {esAdmin && <td><button className="boton boton--secundario" onClick={() => guardar(c)}>Guardar</button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

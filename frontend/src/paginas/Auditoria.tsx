import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError } from '../api/http';
import { fecha } from '../api/textos';

type Registro = { id: number; tipo: string; trabajo_id: number | null; actor: string | null; fecha: string; hash: string };

export function Auditoria() {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [trabajo, setTrabajo] = useState('');
  const [error, setError] = useState('');

  const cargar = async (e?: FormEvent) => {
    e?.preventDefault();
    try {
      setRegistros(await http.get<Registro[]>(`/auditoria?limite=200${trabajo ? `&trabajo_id=${trabajo}` : ''}`));
      setError('');
    } catch (err) {
      setError(textoDeError(err));
    }
  };

  useEffect(() => { cargar(); }, []);

  return (
    <section className="tarjeta">
      <h2>Bitácora de auditoría</h2>
      <p className="suave">Registro inmutable de todas las acciones, encadenado con hashes</p>
      <form className="formulario" onSubmit={cargar}>
        <div className="campo campo--corto"><label htmlFor="a-trabajo">Trabajo</label>
          <input id="a-trabajo" type="number" min={1} value={trabajo} onChange={(e) => setTrabajo(e.target.value)} /></div>
        <div className="formulario__acciones"><button className="boton">Filtrar</button></div>
      </form>
      {error && <p className="error">{error}</p>}
      <div className="tabla__contenedor">
        <table className="tabla">
          <thead><tr><th>Fecha</th><th>Evento</th><th>Trabajo</th><th>Persona</th><th>Hash</th></tr></thead>
          <tbody>
            {registros.map((r) => (
              <tr key={r.id}>
                <td>{fecha(r.fecha)}</td><td>{r.tipo}</td><td>{r.trabajo_id}</td><td>{r.actor}</td>
                <td><code>{r.hash.slice(0, 12)}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

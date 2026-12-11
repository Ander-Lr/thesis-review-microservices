import { useEffect, useState } from 'react';
import { http, textoDeError } from '../api/http';
import { ROLES } from '../api/textos';
import type { Carrera } from '../api/tipos';
import type { Contexto } from './Login';

export function ElegirContexto({ contextos, alElegir }: { contextos: Contexto[]; alElegir: (carreraId: number | null) => void }) {
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    http.get<Carrera[]>('/carreras').then(setCarreras).catch((e) => setError(textoDeError(e)));
  }, []);

  const nombre = (id: number | null) => (id === null ? 'Todas las carreras' : carreras.find((c) => c.id === id)?.nombre ?? `Carrera ${id}`);

  return (
    <main className="acceso">
      <section className="tarjeta acceso__tarjeta">
        <h1>Elija dónde va a trabajar</h1>
        <p className="suave">Solo verá la información de la carrera que seleccione</p>
        {error && <p className="error">{error}</p>}
        {contextos.length === 0 && <p>No tiene roles asignados en el periodo actual</p>}
        {contextos.map((c) => (
          <button key={String(c.carrera_id)} className="opcion" onClick={() => alElegir(c.carrera_id)}>
            <strong>{nombre(c.carrera_id)}</strong>
            <span className="suave">{c.roles.map((r) => ROLES[r] ?? r).join(', ')}</span>
          </button>
        ))}
      </section>
    </main>
  );
}

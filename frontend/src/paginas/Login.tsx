import { useState, type FormEvent } from 'react';
import { http, sesion, textoDeError } from '../api/http';

export type Contexto = { carrera_id: number | null; roles: string[] };
type Respuesta = { token: string; contextos: Contexto[]; usuario: { nombre: string } };

const DEMO = [
  ['atorres@espe.edu.ec', 'Estudiante'],
  ['lparedes@espe.edu.ec', 'Estudiante'],
  ['cvega@espe.edu.ec', 'Docente y directora en otra carrera'],
  ['rmora@espe.edu.ec', 'Docente'],
  ['dsalazar@espe.edu.ec', 'Directora de carrera'],
  ['biblioteca@espe.edu.ec', 'Biblioteca'],
  ['admin@espe.edu.ec', 'Administrador'],
];

export function Login({ alIngresar }: { alIngresar: (contextos: Contexto[]) => void }) {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const r = await http.post<Respuesta>('/auth/login', { correo, clave, codigo_otp: otp || null });
      sesion.guardar(r.token);
      alIngresar(r.contextos);
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className="acceso">
      <form className="tarjeta acceso__tarjeta" onSubmit={enviar}>
        <h1>Revisión de tesis ESPE</h1>
        <p className="suave">Ingrese con su cuenta institucional</p>
        <div className="campo">
          <label htmlFor="correo">Correo institucional</label>
          <input id="correo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="clave">Contraseña</label>
          <input id="clave" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="otp">Código de segundo factor</label>
          <input id="otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} />
          <small className="suave">Obligatorio para docentes y personal administrativo</small>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton" disabled={cargando}>{cargando ? 'Ingresando' : 'Ingresar'}</button>
      </form>

      <section className="tarjeta acceso__demo">
        <h2>Cuentas de demostración</h2>
        <p className="suave">Contraseña Espe2026 y código 123456</p>
        <ul>
          {DEMO.map(([c, rol]) => (
            <li key={c}><button type="button" className="boton boton--texto" onClick={() => setCorreo(c)}>{c}</button> {rol}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}

import { useState, type FormEvent } from 'react';
import { http, sesion as almacen, textoDeError } from '../api/http';
import type { Sesion } from '../api/tipos';
import { CampoCodigo } from '../componentes/CampoCodigo';
import { MarcoAcceso } from '../componentes/MarcoAcceso';

type Desafio = { requiere_segundo_factor: true; desafio: string };

// Inicio de sesión en dos pasos: contraseña institucional y, si está activa, código de la app autenticadora
export function Login({ alIngresar }: { alIngresar: (sesion: Sesion) => void }) {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [desafio, setDesafio] = useState<string | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const completar = (respuesta: Sesion) => {
    almacen.guardar(respuesta.token);
    alIngresar(respuesta);
  };

  const enviarClave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const r = await http.post<Sesion | Desafio>('/auth/login', { correo, clave });
      if ('desafio' in r) setDesafio(r.desafio);
      else completar(r);
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setCargando(false);
    }
  };

  const enviarCodigo = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      completar(await http.post<Sesion>('/auth/login/segundo-factor', { desafio, codigo }));
    } catch (err) {
      setError(textoDeError(err));
      setCodigo('');
    } finally {
      setCargando(false);
    }
  };

  const volver = () => { setDesafio(null); setCodigo(''); setClave(''); setError(''); };

  if (desafio) {
    return (
      <MarcoAcceso titulo="Verificación en dos pasos" subtitulo={`Abra su app autenticadora e ingrese el código de 6 dígitos de ${correo}`}>
        <form onSubmit={enviarCodigo} className="d-grid gap-3">
          <div className="text-center"><span className="avtar avtar-xl bg-light-primary"><i className="ph ph-device-mobile f-28" /></span></div>
          <CampoCodigo id="codigo" valor={codigo} alCambiar={setCodigo} />
          {error && <div className="alert alert-danger py-2 mb-0" role="alert">{error}</div>}
          <button className="btn btn-primary" disabled={cargando || codigo.length !== 6}>{cargando ? 'Verificando…' : 'Verificar e ingresar'}</button>
          <button type="button" className="btn btn-link" onClick={volver}><i className="ph ph-arrow-left me-1" />Usar otra cuenta</button>
          <p className="text-muted small text-center mb-0">El código cambia cada 30 segundos. Si perdió su teléfono, pida al administrador que reinicie su verificación.</p>
        </form>
      </MarcoAcceso>
    );
  }

  return (
    <MarcoAcceso titulo="Iniciar sesión" subtitulo="Use su cuenta institucional de la ESPE">
      <form onSubmit={enviarClave} className="d-grid gap-3">
        <div>
          <label htmlFor="correo" className="form-label">Correo institucional</label>
          <input id="correo" type="email" className="form-control" autoComplete="username" placeholder="usuario@espe.edu.ec"
            required autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </div>
        <div>
          <label htmlFor="clave" className="form-label">Contraseña</label>
          <div className="input-group">
            <input id="clave" type={verClave ? 'text' : 'password'} className="form-control" autoComplete="current-password"
              required value={clave} onChange={(e) => setClave(e.target.value)} />
            <button type="button" className="btn btn-light-secondary" onClick={() => setVerClave(!verClave)} aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
              <i className={`ph ${verClave ? 'ph-eye-slash' : 'ph-eye'}`} />
            </button>
          </div>
        </div>
        {error && <div className="alert alert-danger py-2 mb-0" role="alert">{error}</div>}
        <button className="btn btn-primary" disabled={cargando}>{cargando ? 'Ingresando…' : 'Continuar'}</button>
        <div className="alert bg-light-primary border-0 small mb-0 d-flex gap-2">
          <i className="ph ph-shield-check f-20" />
          <span>Docentes, directores y personal administrativo deben usar verificación en dos pasos con una app como Google Authenticator o Microsoft Authenticator.</span>
        </div>
      </form>
    </MarcoAcceso>
  );
}

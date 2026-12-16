import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { ROLES } from '../api/textos';
import type { Carrera, Perfil as DatosPerfil, Persona } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { CampoCodigo } from '../componentes/CampoCodigo';
import { ConfigurarSegundoFactor } from '../componentes/ConfigurarSegundoFactor';
import { Modal } from '../componentes/Modal';

type Props = { usuario: Usuario; alRenovarToken: (token: string) => void };

export function Perfil({ usuario, alRenovarToken }: Props) {
  const [perfil, setPerfil] = useState<DatosPerfil | null>(null);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [error, setError] = useState('');

  const cargar = useCallback(() => {
    http.get<DatosPerfil>('/auth/perfil').then(setPerfil).catch((e) => setError(textoDeError(e)));
  }, []);

  useEffect(() => {
    cargar();
    http.get<Carrera[]>('/carreras').then(setCarreras).catch(() => {});
  }, [cargar]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!perfil) return <p className="text-muted"><span className="spinner-border spinner-border-sm me-2" />Cargando su perfil</p>;

  const carrera = (id: number | null) => (id === null ? 'Todas las carreras' : carreras.find((c) => c.id === id)?.nombre ?? `Carrera ${id}`);
  const iniciales = perfil.nombre.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

  return (
    <div className="row">
      <div className="col-lg-4">
        <div className="card">
          <div className="card-body text-center">
            <span className="avtar avtar-xl bg-grd-primary text-white mb-3 rounded-circle">{iniciales}</span>
            <h5 className="mb-0">{perfil.nombre}</h5>
            <p className="text-muted">{perfil.correo}</p>
            <span className={`badge ${perfil.segundo_factor_activo ? 'bg-light-success' : 'bg-light-warning'}`}>
              <i className={`ph ${perfil.segundo_factor_activo ? 'ph-shield-check' : 'ph-shield-warning'} me-1`} />
              {perfil.segundo_factor_activo ? 'Verificación en dos pasos activa' : 'Sin verificación en dos pasos'}
            </span>
          </div>
          <div className="card-body border-top">
            <h6 className="mb-3">Mis roles en el periodo</h6>
            <ul className="list-unstyled mb-0 d-grid gap-2">
              {perfil.roles.map((r) => (
                <li key={`${r.rol}-${r.carrera_id}`} className="d-flex align-items-center gap-2">
                  <span className="avtar avtar-s bg-light-primary"><i className="ph ph-identification-badge" /></span>
                  <div>
                    <p className="mb-0 f-w-500">{ROLES[r.rol] ?? r.rol}</p>
                    <small className="text-muted">{carrera(r.carrera_id)} · {r.periodo}</small>
                  </div>
                </li>
              ))}
            </ul>
            <p className="small text-muted mt-3 mb-0">Los roles los asigna su director de carrera o el administrador.</p>
          </div>
        </div>
      </div>

      <div className="col-lg-8">
        <DatosPersonales perfil={perfil} alGuardar={(p, token) => { setPerfil(p); alRenovarToken(token); }} />
        <SegundoFactor perfil={perfil} alCambiar={cargar} />
        <AvisosCorreo />
        {usuario.roles.includes('administrador') && <ReiniciarVerificacion />}
      </div>
    </div>
  );
}

function DatosPersonales({ perfil, alGuardar }: { perfil: DatosPerfil; alGuardar: (p: DatosPerfil, token: string) => void }) {
  const avisar = useAvisos();
  const [nombre, setNombre] = useState(perfil.nombre);
  const [telefono, setTelefono] = useState(perfil.telefono ?? '');
  const [guardando, setGuardando] = useState(false);
  const cambio = nombre.trim() !== perfil.nombre || telefono.trim() !== (perfil.telefono ?? '');

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const r = await http.patch<{ perfil: DatosPerfil; token: string }>('/auth/perfil', { nombre: nombre.trim(), telefono: telefono.trim() });
      alGuardar(r.perfil, r.token);
      avisar('Perfil actualizado');
    } catch (err) {
      avisar(textoDeError(err), 'error');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="card">
      <div className="card-header"><h5>Datos personales</h5></div>
      <div className="card-body">
        <form className="row g-3" onSubmit={guardar}>
          <div className="col-md-6">
            <label className="form-label" htmlFor="p-nombre">Nombre para mostrar</label>
            <input id="p-nombre" className="form-control" required minLength={3} maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="p-telefono">Teléfono de contacto <span className="text-muted">(opcional)</span></label>
            <input id="p-telefono" className="form-control" inputMode="tel" placeholder="+593 99 123 4567" pattern="\+?[0-9 ]{7,20}"
              title="Solo números y espacios, con + opcional" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="p-correo">Correo institucional</label>
            <input id="p-correo" className="form-control" value={perfil.correo} disabled />
            <small className="text-muted">Lo administra la ESPE y no se puede cambiar aquí.</small>
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="p-tipo">Tipo de cuenta</label>
            <input id="p-tipo" className="form-control text-capitalize" value={perfil.tipo} disabled />
          </div>
          <div className="col-12 d-flex justify-content-end">
            <button className="btn btn-primary" disabled={!cambio || guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SegundoFactor({ perfil, alCambiar }: { perfil: DatosPerfil; alCambiar: () => void }) {
  const avisar = useAvisos();
  const [desactivando, setDesactivando] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');

  const desactivar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await http.post('/auth/segundo-factor/desactivar', { codigo });
      avisar('Verificación en dos pasos desactivada', 'advertencia');
      setDesactivando(false);
      alCambiar();
    } catch (err) {
      setError(textoDeError(err));
      setCodigo('');
    }
  };

  return (
    <div className="card">
      <div className="card-header d-flex align-items-center justify-content-between gap-2">
        <div>
          <h5>Verificación en dos pasos</h5>
          <small className="text-muted">Además de su contraseña, se pedirá un código de su teléfono al ingresar.</small>
        </div>
        <span className={`badge ${perfil.segundo_factor_activo ? 'bg-light-success' : 'bg-light-warning'}`}>
          {perfil.segundo_factor_activo ? 'Activa' : 'Inactiva'}
        </span>
      </div>
      <div className="card-body">
        {perfil.segundo_factor_activo ? (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <p className="mb-0 d-flex gap-2"><i className="ph ph-check-circle text-success f-20" />
              Su cuenta está protegida. Si cambia de teléfono, desactívela y configúrela otra vez.</p>
            {perfil.segundo_factor_obligatorio
              ? <small className="text-muted">Su rol la exige, por eso no se puede desactivar.</small>
              : <button className="btn btn-outline-danger" onClick={() => setDesactivando(true)}>Desactivar</button>}
          </div>
        ) : (
          <>
            {perfil.segundo_factor_obligatorio && <div className="alert alert-warning">Su rol exige esta verificación para trabajar en el sistema.</div>}
            <ConfigurarSegundoFactor alActivar={alCambiar} />
          </>
        )}
      </div>
      {desactivando && (
        <Modal titulo="Desactivar verificación en dos pasos" alCerrar={() => setDesactivando(false)}>
          <form className="d-grid gap-3" onSubmit={desactivar}>
            <p className="mb-0">Para confirmar que es usted, ingrese el código actual de su app autenticadora.</p>
            <CampoCodigo id="codigo-desactivar" valor={codigo} alCambiar={setCodigo} />
            {error && <div className="alert alert-danger py-2 mb-0">{error}</div>}
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-light-secondary" onClick={() => setDesactivando(false)}>Cancelar</button>
              <button className="btn btn-danger" disabled={codigo.length !== 6}>Desactivar</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function AvisosCorreo() {
  const avisar = useAvisos();
  const [modo, setModo] = useState<string | null>(null);

  useEffect(() => {
    http.get<{ modo: string }>('/notificaciones/preferencias').then((r) => setModo(r.modo)).catch(() => setModo('inmediato'));
  }, []);

  const cambiar = async (valor: string) => {
    const anterior = modo;
    setModo(valor);
    try {
      await http.put('/notificaciones/preferencias', { modo: valor });
      avisar('Preferencia de avisos guardada');
    } catch (err) {
      setModo(anterior);
      avisar(textoDeError(err), 'error');
    }
  };

  return (
    <div className="card">
      <div className="card-header"><h5>Avisos por correo</h5></div>
      <div className="card-body">
        <div className="row g-3">
          {[
            ['inmediato', 'Inmediatos', 'Un correo por cada comentario o cambio de estado.'],
            ['resumen_diario', 'Resumen diario', 'Un solo correo al día con todo lo nuevo.'],
          ].map(([valor, titulo, detalle]) => (
            <div key={valor} className="col-md-6">
              <label className={`opcion-aviso ${modo === valor ? 'activa' : ''}`}>
                <input type="radio" name="modo-aviso" className="form-check-input" checked={modo === valor} disabled={modo === null} onChange={() => cambiar(valor!)} />
                <span><strong className="d-block">{titulo}</strong><small className="text-muted">{detalle}</small></span>
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ReiniciarVerificacion() {
  const avisar = useAvisos();
  const [usuarios, setUsuarios] = useState<Persona[]>([]);
  const [elegido, setElegido] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    http.get<Persona[]>('/usuarios').then(setUsuarios).catch(() => {});
  }, []);

  const reiniciar = async () => {
    try {
      await http.delete(`/usuarios/${elegido}/segundo-factor`);
      avisar('Verificación reiniciada; se le pedirá configurarla al ingresar');
      setElegido('');
    } catch (err) {
      avisar(textoDeError(err), 'error');
    } finally {
      setConfirmando(false);
    }
  };

  const nombre = usuarios.find((u) => String(u.id) === elegido)?.nombre;

  return (
    <div className="card">
      <div className="card-header">
        <h5>Reiniciar la verificación de un usuario</h5>
        <small className="text-muted">Úselo cuando alguien pierda o cambie su teléfono.</small>
      </div>
      <div className="card-body">
        <div className="row g-3 align-items-end">
          <div className="col-md-8">
            <label className="form-label" htmlFor="u-reinicio">Usuario</label>
            <select id="u-reinicio" className="form-select" value={elegido} onChange={(e) => setElegido(e.target.value)}>
              <option value="">Seleccione un usuario</option>
              {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre} · {u.correo}</option>)}
            </select>
          </div>
          <div className="col-md-4 d-grid">
            <button className="btn btn-outline-danger" disabled={!elegido} onClick={() => setConfirmando(true)}>Reiniciar</button>
          </div>
        </div>
      </div>
      {confirmando && (
        <Modal titulo="¿Reiniciar la verificación?" alCerrar={() => setConfirmando(false)}>
          <p className="mb-0">{nombre} tendrá que configurar su app autenticadora la próxima vez que ingrese.</p>
          <div className="d-flex justify-content-end gap-2">
            <button className="btn btn-light-secondary" onClick={() => setConfirmando(false)}>Cancelar</button>
            <button className="btn btn-danger" onClick={reiniciar}>Sí, reiniciar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

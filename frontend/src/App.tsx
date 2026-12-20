import { useCallback, useEffect, useState } from 'react';
import { cuandoExpire, http, leerToken, sesion, type Usuario } from './api/http';
import { alCambiarRuta, interceptarEnlaces, navegar, rutaActual } from './api/ruta';
import { ROLES } from './api/textos';
import type { Carrera, Contexto, Sesion } from './api/tipos';
import { ProveedorAvisos } from './componentes/Avisos';
import { MenuUsuario } from './componentes/MenuUsuario';
import { Notificaciones } from './componentes/Notificaciones';
import { ActivarSegundoFactor } from './paginas/ActivarSegundoFactor';
import { Auditoria } from './paginas/Auditoria';
import { ElegirContexto } from './paginas/ElegirContexto';
import { CargaDocente } from './paginas/CargaDocente';
import { Docentes } from './paginas/Docentes';
import { Estructura } from './paginas/Estructura';
import { Login } from './paginas/Login';
import { Perfil } from './paginas/Perfil';
import { TrabajoDetalle } from './paginas/TrabajoDetalle';
import { Trabajos } from './paginas/Trabajos';

// Igual que script.js de la plantilla: debajo de este ancho el menú es flotante
const ANCHO_MENU_FLOTANTE = 1025;

// Pasos entre la contraseña y el panel: activar la verificación (si el rol la exige) y elegir carrera
type Ingreso = { contextos: Contexto[]; activarSegundoFactor: boolean };

const TITULOS: Record<string, string> = { trabajos: 'Trabajos', auditoria: 'Auditoría', estructura: 'Estructura académica', docentes: 'Docentes', carga: 'Carga docente', perfil: 'Mi perfil' };

const inicialesDe = (nombre: string) => nombre.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => {
    const token = sesion.token();
    return token ? leerToken(token) : null;
  });
  const [ingreso, setIngreso] = useState<Ingreso | null>(null);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [ruta, setRuta] = useState(rutaActual);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [menuOculto, setMenuOculto] = useState(false);

  const salir = useCallback(() => {
    sesion.cerrar();
    setUsuario(null);
    setIngreso(null);
    navegar('/', true);
  }, []);

  useEffect(() => {
    cuandoExpire(salir);
    // La pantalla activa vive en la URL para poder recargar, compartir el enlace y usar atrás y adelante
    const dejarDeEscuchar = alCambiarRuta(() => { setRuta(rutaActual()); setMenuAbierto(false); });
    const dejarDeInterceptar = interceptarEnlaces();
    return () => { dejarDeEscuchar(); dejarDeInterceptar(); };
  }, [salir]);

  const enContexto = !!usuario && usuario.roles.length > 0;

  // Título de la pestaña según la página, como en cualquier SPA
  useEffect(() => {
    const pagina = !enContexto ? 'Iniciar sesión' : ruta.startsWith('trabajos/') ? `Trabajo #${ruta.split('/')[1]}` : TITULOS[ruta] ?? 'Trabajos';
    document.title = `${pagina} · TesisReview`;
  }, [ruta, enContexto]);

  // Al recargar a mitad del ingreso se perdieron los contextos: se vuelve a iniciar sesión
  useEffect(() => {
    if (usuario && !enContexto && !ingreso) salir();
  }, [usuario, enContexto, ingreso, salir]);

  useEffect(() => {
    if (enContexto) http.get<Carrera[]>('/carreras').then(setCarreras).catch(() => {});
  }, [enContexto]);

  const renovarToken = (token: string) => {
    sesion.guardar(token);
    setUsuario(leerToken(token));
  };

  const elegir = async (carreraId: number | null) => {
    const { token } = await http.post<{ token: string }>('/auth/contexto', { carrera_id: carreraId });
    renovarToken(token);
    setIngreso(null);
    navegar('/trabajos');
  };

  const continuar = (contextos: Contexto[]) => {
    setIngreso({ contextos, activarSegundoFactor: false });
    // Con una sola carrera no hay nada que elegir; si falla, se ve la lista con el error
    if (contextos.length === 1) elegir(contextos[0]!.carrera_id).catch(() => {});
  };

  const ingresar = (datos: Sesion) => {
    setUsuario(leerToken(datos.token));
    if (datos.debe_activar_segundo_factor) setIngreso({ contextos: datos.contextos, activarSegundoFactor: true });
    else continuar(datos.contextos);
  };

  if (!usuario) return <ProveedorAvisos><Login alIngresar={ingresar} /></ProveedorAvisos>;
  if (!enContexto) {
    return (
      <ProveedorAvisos>
        {ingreso?.activarSegundoFactor
          ? <ActivarSegundoFactor alActivar={() => continuar(ingreso.contextos)} alSalir={salir} />
          : <ElegirContexto contextos={ingreso?.contextos ?? []} alElegir={elegir} alSalir={salir} />}
      </ProveedorAvisos>
    );
  }

  const roles = usuario.roles;
  // Quien organiza la carrera ve docentes y carga; los demás solo lo que usan a diario
  const gestiona = roles.some((r) => ['director_carrera', 'director_departamento', 'administrador'].includes(r));
  const secciones = [
    { clave: 'trabajos', titulo: 'Trabajos', icono: 'ph-books', visible: true },
    { clave: 'auditoria', titulo: 'Auditoría', icono: 'ph-list-magnifying-glass', visible: roles.includes('director_carrera') || roles.includes('administrador') },
  ].filter((s) => s.visible);
  const academico = [
    { clave: 'docentes', titulo: 'Docentes', icono: 'ph-chalkboard-teacher', visible: gestiona },
    { clave: 'carga', titulo: 'Carga docente', icono: 'ph-calendar-check', visible: gestiona },
    { clave: 'estructura', titulo: 'Estructura académica', icono: 'ph-buildings', visible: true },
  ].filter((s) => s.visible);
  const cuenta = { clave: 'perfil', titulo: 'Mi perfil', icono: 'ph-user-circle' };

  const idTrabajo = ruta.startsWith('trabajos/') ? Number(ruta.split('/')[1]) : null;
  const actual = [...secciones, ...academico, cuenta].find((s) => ruta.startsWith(s.clave)) ?? secciones[0]!;
  const titulo = idTrabajo ? 'Detalle del trabajo' : actual.titulo;
  const carreraActual = usuario.carrera_id === null ? 'Todas las carreras' : carreras.find((c) => c.id === usuario.carrera_id)?.nombre;

  const alternarMenu = () => (window.innerWidth < ANCHO_MENU_FLOTANTE ? setMenuAbierto(!menuAbierto) : setMenuOculto(!menuOculto));

  const enlace = (s: { clave: string; titulo: string; icono: string }) => (
    <li key={s.clave} className={`pc-item ${actual.clave === s.clave ? 'active' : ''}`}>
      <a href={`/${s.clave}`} className="pc-link" aria-current={actual.clave === s.clave ? 'page' : undefined}>
        <span className="pc-micon"><i className={`ph ${s.icono}`} /></span>
        <span className="pc-mtext">{s.titulo}</span>
      </a>
    </li>
  );

  return (
    <ProveedorAvisos>
      {/* [ Sidebar Menu ] — estructura de Gradient Able */}
      <nav className={`pc-sidebar ${menuOculto ? 'pc-sidebar-hide' : ''} ${menuAbierto ? 'mob-sidebar-active' : ''}`}>
        <div className="navbar-wrapper">
          <div className="m-header">
            <a href="/trabajos" className="b-brand text-primary">
              <img src="/logo-completo.png" alt="TesisReview" className="logo-lg" height={34} />
            </a>
          </div>
          <div className="navbar-content">
            <ul className="pc-navbar">
              <li className="pc-item pc-caption"><label>Navegación</label></li>
              {secciones.map(enlace)}
              <li className="pc-item pc-caption"><label>Académico</label></li>
              {academico.map(enlace)}
              <li className="pc-item pc-caption"><label>Cuenta</label></li>
              {enlace(cuenta)}
            </ul>
            <div className="card nav-action-card bg-brand-color-1">
              <div className="card-body">
                <p className="text-white text-opacity-75 small mb-1">Está trabajando en</p>
                <h5 className="text-white mb-2">{carreraActual ?? '…'}</h5>
                <div className="d-flex flex-wrap gap-1">
                  {roles.map((r) => <span key={r} className="badge bg-white text-primary">{ROLES[r] ?? r}</span>)}
                </div>
              </div>
            </div>
          </div>
        </div>
        {menuAbierto && <div className="pc-menu-overlay" onClick={() => setMenuAbierto(false)} />}
      </nav>

      {/* [ Header Topbar ] */}
      <header className="pc-header">
        <div className="m-header">
          <a href="/trabajos" className="b-brand marca">
            <img src="/icono-192.png" alt="" width={34} height={34} />
            <span>TesisReview</span>
          </a>
        </div>
        <div className="header-wrapper">
          <div className="me-auto pc-mob-drp">
            <ul className="list-unstyled">
              <li className="pc-h-item">
                <a href="#" role="button" className="pc-head-link ms-0" onClick={(e) => { e.preventDefault(); alternarMenu(); }} aria-label="Mostrar u ocultar menú">
                  <i className="ph ph-list" />
                </a>
              </li>
            </ul>
          </div>
          <div className="ms-auto">
            <ul className="list-unstyled">
              <Notificaciones />
              <MenuUsuario usuario={usuario} iniciales={inicialesDe(usuario.nombre)} alSalir={salir} />
            </ul>
          </div>
        </div>
      </header>

      {/* [ Main Content ] */}
      <div className="pc-container">
        <div className="pc-content">
          <div className="page-header">
            <div className="page-block">
              <div className="page-header-title"><h5 className="m-b-10">{titulo}</h5></div>
              <ul className="breadcrumb">
                <li className="breadcrumb-item"><a href="/trabajos">Inicio</a></li>
                {idTrabajo ? <><li className="breadcrumb-item"><a href="/trabajos">Trabajos</a></li><li className="breadcrumb-item">#{idTrabajo}</li></>
                  : <li className="breadcrumb-item">{actual.titulo}</li>}
              </ul>
            </div>
          </div>
          {idTrabajo ? <TrabajoDetalle id={idTrabajo} usuario={usuario} />
            : ruta === 'auditoria' ? <Auditoria />
            : ruta === 'estructura' ? <Estructura usuario={usuario} />
            : ruta === 'docentes' && gestiona ? <Docentes usuario={usuario} />
            : ruta === 'carga' && gestiona ? <CargaDocente usuario={usuario} />
            : ruta === 'perfil' ? <Perfil usuario={usuario} alRenovarToken={renovarToken} />
            : <Trabajos usuario={usuario} />}
        </div>
      </div>
    </ProveedorAvisos>
  );
}

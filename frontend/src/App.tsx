import { useCallback, useEffect, useState } from 'react';
import { cuandoExpire, http, leerToken, sesion, type Usuario } from './api/http';
import { ROLES } from './api/textos';
import { ProveedorAvisos } from './componentes/Avisos';
import { Notificaciones } from './componentes/Notificaciones';
import { Auditoria } from './paginas/Auditoria';
import { ElegirContexto } from './paginas/ElegirContexto';
import { Estructura } from './paginas/Estructura';
import { Login, type Contexto } from './paginas/Login';
import { TrabajoDetalle } from './paginas/TrabajoDetalle';
import { Trabajos } from './paginas/Trabajos';

// La pantalla activa vive en la URL para poder recargar o compartir el enlace
const leerRuta = () => window.location.hash.replace(/^#\/?/, '') || 'trabajos';

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => {
    const token = sesion.token();
    return token ? leerToken(token) : null;
  });
  const [contextos, setContextos] = useState<Contexto[] | null>(null);
  const [ruta, setRuta] = useState(leerRuta);

  const salir = useCallback(() => {
    sesion.cerrar();
    setUsuario(null);
    setContextos(null);
    window.location.hash = '';
  }, []);

  useEffect(() => {
    cuandoExpire(salir);
    const alCambiar = () => setRuta(leerRuta());
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, [salir]);

  const elegir = async (carreraId: number | null) => {
    const { token } = await http.post<{ token: string }>('/auth/contexto', { carrera_id: carreraId });
    sesion.guardar(token);
    setUsuario(leerToken(token));
    setContextos(null);
    window.location.hash = '#/trabajos';
  };

  const ingresar = (lista: Contexto[]) => {
    setUsuario(leerToken(sesion.token()!));
    if (lista.length === 1) elegir(lista[0]!.carrera_id);
    else setContextos(lista);
  };

  // Un token sin carrera ni roles solo sirve para elegir el contexto
  const enContexto = usuario && (usuario.roles.length > 0);
  if (!usuario) return <ProveedorAvisos><Login alIngresar={ingresar} /></ProveedorAvisos>;
  if (!enContexto) {
    return (
      <ProveedorAvisos>
        <ElegirContexto contextos={contextos ?? []} alElegir={elegir} />
        <p className="centrado"><button className="boton boton--texto" onClick={salir}>Salir</button></p>
      </ProveedorAvisos>
    );
  }

  const roles = usuario.roles;
  const secciones = [
    { clave: 'trabajos', titulo: 'Trabajos', visible: true },
    { clave: 'auditoria', titulo: 'Auditoría', visible: roles.includes('director_carrera') || roles.includes('administrador') },
    { clave: 'estructura', titulo: 'Estructura académica', visible: true },
  ].filter((s) => s.visible);

  const idTrabajo = ruta.startsWith('trabajos/') ? Number(ruta.split('/')[1]) : null;

  return (
    <ProveedorAvisos>
      <header className="cabecera">
        <div className="cabecera__contenido">
          <h1 className="cabecera__titulo">Revisión de tesis ESPE</h1>
          <nav className="navegacion" aria-label="Secciones">
            {secciones.map((s) => (
              <a key={s.clave} href={`#/${s.clave}`} className="navegacion__enlace" aria-current={ruta.startsWith(s.clave) ? 'page' : undefined}>
                {s.titulo}
              </a>
            ))}
          </nav>
          <div className="cabecera__usuario">
            <Notificaciones />
            <span title={usuario.correo}>{usuario.nombre} · {roles.map((r) => ROLES[r] ?? r).join(', ')}</span>
            <button className="boton boton--claro" onClick={salir}>Salir</button>
          </div>
        </div>
      </header>
      <main className="contenido">
        {idTrabajo ? <TrabajoDetalle id={idTrabajo} usuario={usuario} />
          : ruta === 'auditoria' ? <Auditoria />
          : ruta === 'estructura' ? <Estructura usuario={usuario} />
          : <Trabajos usuario={usuario} />}
      </main>
    </ProveedorAvisos>
  );
}

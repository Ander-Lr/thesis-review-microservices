import { useCallback, useState } from 'react';
import type { Usuario } from '../api/http';
import { ROLES } from '../api/textos';
import { useCierreExterno } from './useCierreExterno';

type Props = { usuario: Usuario; iniciales: string; alSalir: () => void };

// Menú del avatar en la cabecera: el único lugar para cerrar sesión
export function MenuUsuario({ usuario, iniciales, alSalir }: Props) {
  const [abierto, setAbierto] = useState(false);
  const caja = useCierreExterno<HTMLLIElement>(abierto, useCallback(() => setAbierto(false), []));

  return (
    <li className={`dropdown pc-h-item header-user-profile ${abierto ? 'show' : ''}`} ref={caja}>
      <a href="#" role="button" className="pc-head-link dropdown-toggle arrow-none me-0" aria-expanded={abierto} aria-label="Menú de usuario"
        onClick={(e) => { e.preventDefault(); setAbierto(!abierto); }}>
        <span className="user-avtar avatar-iniciales">{iniciales}</span>
      </a>
      {abierto && (
        <div className="dropdown-menu dropdown-user-profile dropdown-menu-end pc-h-dropdown show">
          <div className="dropdown-header">
            <h6 className="mb-0">{usuario.nombre}</h6>
            <small className="text-muted">{usuario.correo}</small>
            <div className="mt-2 d-flex flex-wrap gap-1">
              {usuario.roles.map((r) => <span key={r} className="badge bg-light-primary">{ROLES[r] ?? r}</span>)}
            </div>
          </div>
          <div className="dropdown-divider" />
          <a href="/perfil" className="dropdown-item" onClick={() => setAbierto(false)}><span className="d-flex align-items-center gap-2"><i className="ph ph-user-circle" />Mi perfil</span></a>
          <a href="/perfil" className="dropdown-item" onClick={() => setAbierto(false)}><span className="d-flex align-items-center gap-2"><i className="ph ph-shield-check" />Seguridad y verificación</span></a>
          <div className="dropdown-divider" />
          <button className="dropdown-item text-danger" onClick={alSalir}><span className="d-flex align-items-center gap-2"><i className="ph ph-sign-out" />Cerrar sesión</span></button>
        </div>
      )}
    </li>
  );
}

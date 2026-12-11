import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Aviso = { id: number; texto: string; tipo: 'exito' | 'error' };
const Contexto = createContext<(texto: string, tipo?: Aviso['tipo']) => void>(() => {});

// Mensajes breves de confirmación o error en la esquina de la pantalla
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'exito') => {
    const id = Date.now() + Math.random();
    setAvisos((lista) => [...lista, { id, texto, tipo }]);
    setTimeout(() => setAvisos((lista) => lista.filter((a) => a.id !== id)), 5000);
  }, []);
  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => <div key={a.id} className={`aviso aviso--${a.tipo}`}>{a.texto}</div>)}
      </div>
    </Contexto.Provider>
  );
}

export const useAvisos = () => useContext(Contexto);

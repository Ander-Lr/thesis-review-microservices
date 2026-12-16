type Props = { icono: string; titulo: string; texto?: string };

// Estado vacío con la misma forma en todas las pantallas
export function Vacio({ icono, titulo, texto }: Props) {
  return (
    <div className="text-center py-4">
      <span className="avtar avtar-l bg-light-primary mb-3"><i className={`ph ${icono} f-24`} /></span>
      <h6 className="mb-1">{titulo}</h6>
      {texto && <p className="text-muted mb-0 small">{texto}</p>}
    </div>
  );
}

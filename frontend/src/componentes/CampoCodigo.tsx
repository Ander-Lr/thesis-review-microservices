type Props = { id: string; valor: string; alCambiar: (valor: string) => void; etiqueta?: string };

// Código de 6 dígitos de la app autenticadora; acepta pegar el código con espacios
export function CampoCodigo({ id, valor, alCambiar, etiqueta = 'Código de verificación' }: Props) {
  return (
    <div>
      <label htmlFor={id} className="form-label">{etiqueta}</label>
      <input id={id} className="form-control campo-codigo" inputMode="numeric" autoComplete="one-time-code" autoFocus
        placeholder="000000" maxLength={7} required value={valor}
        onChange={(e) => alCambiar(e.target.value.replace(/\D/g, '').slice(0, 6))} />
    </div>
  );
}

import { ESTADOS } from '../api/textos';

export function Estado({ valor }: { valor: string }) {
  return <span className={`insignia insignia--${valor}`}>{ESTADOS[valor] ?? valor}</span>;
}

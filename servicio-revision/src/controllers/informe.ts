// Informe de revision en HTML listo para imprimir o guardar como PDF desde el navegador
const escapar = (texto: unknown) =>
    String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const RESULTADOS: Record<string, string> = {
    aprobado: "Aprobado",
    aprobado_con_cambios_menores: "Aprobado con cambios menores",
    requiere_cambios: "Requiere cambios",
};

export function informeHtml(trabajo: { titulo: string; estudiantes: { nombre: string }[] }, dictamen: any, lista: any[]) {
    const filas = lista.map((o) => `
        <tr><td>${escapar(o.tipo)}</td><td>${escapar(o.severidad)}</td><td>${escapar(o.descripcion)}</td><td>${escapar(o.estado)}</td></tr>`).join("");
    return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Informe de revisión</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;color:#1d2530}table{border-collapse:collapse;width:100%}
td,th{border:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}h1{font-size:1.3rem}</style></head>
<body>
<h1>Informe de revisión</h1>
<p><strong>Trabajo</strong> ${escapar(trabajo.titulo)}</p>
<p><strong>Estudiantes</strong> ${escapar(trabajo.estudiantes.map((e) => e.nombre).join(", "))}</p>
<p><strong>Versión</strong> ${escapar(dictamen.version_numero)}</p>
<p><strong>Revisor</strong> ${escapar(dictamen.autor.nombre)} como ${escapar(dictamen.autor.rol)}</p>
<p><strong>Dictamen</strong> ${escapar(RESULTADOS[dictamen.resultado] ?? dictamen.resultado)}</p>
<p><strong>Fecha</strong> ${escapar(new Date(dictamen.fecha).toLocaleString("es-EC"))}</p>
<p>${escapar(dictamen.comentario)}</p>
<h2>Observaciones</h2>
<table><thead><tr><th>Tipo</th><th>Severidad</th><th>Descripción</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table>
</body></html>`;
}

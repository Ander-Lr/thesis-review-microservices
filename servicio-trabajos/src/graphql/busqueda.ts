import { buildSchema, graphql } from "graphql";
import type { Usuario } from "../config/seguridad";
import { listar, type Filtros, type Trabajo } from "../controllers/trabajo.controller";

// GraphQL permite pedir solo los campos que necesita cada pantalla de busqueda
const schema = buildSchema(`
    type Persona {
        id: Int
        nombre: String
    }
    type Trabajo {
        id: Int
        titulo: String
        estado: String
        periodo: String
        nrc: String
        carrera_id: Int
        estudiantes: [Persona]
        tutor: Persona
        oponente: Persona
    }
    type Query {
        trabajos(estado: String, titulo: String, estudiante: String, tutor: String, periodo: String): [Trabajo]
    }
`);

function docente(trabajo: Trabajo, rol: string) {
    const asignacion = trabajo.asignaciones.find((a) => a.rol === rol);
    return asignacion ? { id: asignacion.docente_id, nombre: asignacion.docente_nombre } : null;
}

export function ejecutarGraphql(usuario: Usuario, query: string, variables?: Record<string, unknown>) {
    const rootValue = {
        trabajos: async (filtros: Filtros) =>
            (await listar(usuario, filtros)).map((t) => ({ ...t, tutor: docente(t, "tutor"), oponente: docente(t, "oponente") })),
    };
    return graphql({ schema, source: query, rootValue, variableValues: variables });
}

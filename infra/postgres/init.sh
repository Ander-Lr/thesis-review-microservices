#!/bin/bash
# Crea una base y un usuario propio por microservicio
# Cada usuario solo puede conectarse a su base y no ve las de los demas
set -e

crear_base() {
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<SQL
CREATE USER $1 WITH PASSWORD '$2';
CREATE DATABASE $1 OWNER $1;
REVOKE ALL ON DATABASE $1 FROM PUBLIC;
GRANT CONNECT ON DATABASE $1 TO $1;
SQL
}

crear_base identidad "$IDENTIDAD_DB_CLAVE"
crear_base academico "$ACADEMICO_DB_CLAVE"
crear_base trabajos "$TRABAJOS_DB_CLAVE"
crear_base documentos "$DOCUMENTOS_DB_CLAVE"
crear_base notificaciones "$NOTIFICACIONES_DB_CLAVE"
crear_base auditoria "$AUDITORIA_DB_CLAVE"

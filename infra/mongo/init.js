// Usuario propio del servicio de revision con permisos solo sobre su base
db = db.getSiblingDB("revision");
db.createUser({
    user: "revision",
    pwd: process.env.REVISION_DB_CLAVE,
    roles: [{ role: "readWrite", db: "revision" }],
});

-- Canastas (sin login) e IPC del INDEC.

-- Sin cuentas todavía: el id es un UUID aleatorio que el navegador guarda en localStorage.
-- Quien tiene el id puede ver y editar la canasta (como un link compartido). `usuario_id`
-- queda para cuando haya login (etapa 5).
CREATE TABLE canastas (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id  uuid,
    nombre      text        NOT NULL DEFAULT 'Mi canasta',
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE canasta_items (
    canasta_id   uuid    NOT NULL REFERENCES canastas (id) ON DELETE CASCADE,
    producto_id  integer NOT NULL REFERENCES productos (id),
    cantidad     numeric(8, 2) NOT NULL CHECK (cantidad > 0),
    agregado_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (canasta_id, producto_id)
);

-- Series del IPC (índice base dic 2016 = 100), una fila por serie y mes.
CREATE TABLE ipc_series (
    id      text PRIMARY KEY,        -- id de la API de series de tiempo de datos.gob.ar
    clave   text NOT NULL UNIQUE,    -- nombre corto para la API: general, alimentos, ...
    nombre  text NOT NULL
);

CREATE TABLE ipc (
    serie_id  text    NOT NULL REFERENCES ipc_series (id),
    mes       date    NOT NULL CHECK (extract(day FROM mes) = 1),
    indice    numeric(14, 4) NOT NULL,
    PRIMARY KEY (serie_id, mes)
);

INSERT INTO ipc_series (id, clave, nombre) VALUES
    ('148.3_INIVELGBA_DICI_M_21', 'general',   'IPC nivel general GBA'),
    ('146.3_IALIMENGBA_DICI_M_40', 'alimentos', 'IPC alimentos y bebidas no alcohólicas GBA'),
    ('148.3_INIVELNAL_DICI_M_26', 'nacional',  'IPC nivel general nacional');

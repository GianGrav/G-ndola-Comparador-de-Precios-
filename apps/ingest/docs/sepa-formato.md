# Formato real de SEPA (inspeccionado el 2026-11-27)

Fuente: dataset `sepa-precios` en datos.produccion.gob.ar (CKAN). Especificación oficial:
Anexo II, IF-2020-84644898-APN-SSADYC#MDP. Muestra analizada: `sepa_jueves.zip` del 2026-11-26.

## Publicación

- El dataset es una **ventana móvil de 7 días**: un recurso por día de la semana (`sepa_lunes.zip` …
  `sepa_domingo.zip`), y cada uno se pisa a la semana siguiente. **No hay histórico oficial**: el
  historial lo construimos nosotros guardando cada día. Al arrancar se pueden cargar los 7 días
  disponibles.
- Se actualiza ~16:20 ART. El ZIP del jueves pesó **336 MB** comprimido y **1,9 GB** descomprimido.
- La API CKAN (`/api/3/action/package_show?id=sepa-precios`) da las URLs y `last_modified` de cada día.

## Estructura del ZIP

```
sepa_jueves.zip
└── 2026-11-26/                                         ← fecha de vigencia de los precios
    ├── sepa_1_comercio-sepa-15_2026-11-26_09-05-10.zip ← un ZIP por comercio
    ├── sepa_2_comercio-sepa-10_2026-11-26_01-05-08.zip
    └── ...                                             (18 ZIPs, uno vacío de 0 bytes)
        ├── comercio.csv
        ├── sucursales.csv
        └── productos.csv
```

- Un ZIP interno puede venir **vacío (0 bytes)**: hay que saltearlo y registrarlo.
- El sufijo `comercio-sepa-N` coincide con `id_comercio`.

## Formato de los CSV

| Regla de la spec | Realidad |
|---|---|
| Separador `\|` | Sí |
| UTF-8 | Sí, pero 10 de 17 archivos traen **BOM** |
| Fin de línea `\r\n` | Sí |
| Comillas `"` envuelven valores con `\|` o `"` | **No se usan así**: las comillas son literales (`LED TV 55"`). Ningún valor contiene `\|`. Hay que leer con `quote_char=None` |
| Header exacto | Un archivo trae **espacios al final** del header |
| Pie: línea vacía + `Última actualización: <ISO>` | Sí, a veces **sin tilde** (`Ultima actualizacion`) |

## Volumen (día 2026-11-26)

- 17 comercios con datos, 30 banderas, **3.023 sucursales**, **15,0 M filas** de precios.
- Filtrando por zona:

| Zona (bbox lat/lng) | Sucursales | Filas/día | ~Filas/año |
|---|---:|---:|---:|
| Gran La Plata | 36 | 190 k | 70 M |
| AMBA | 1.785 | 8,0 M | 2.900 M |
| Provincias AR-B + AR-C | 2.122 | 9,6 M | 3.500 M |

Leer y filtrar los 1,9 GB con polars lazy (`scan_csv` + semi-join) tarda ~5 s.

## Comercios y banderas presentes

`id_comercio`/`id_bandera` → bandera: 2 La Anónima/Topsy/Bomba · 3 Deheza · 4 Estación Lima ·
5 California · 6 Comodín/Maxi Comodín · 8 Mariano Max · 9 **Vea/Disco/Jumbo** · 10 **Carrefour**
(Hiper/Market/Express/Maxi) · 11 **Changomas** · 12 **Coto** · 13 Cooperativa Obrera · 15 **DIA** ·
20 La Agrícola Regional · 21 Toledo · 23 Axion · 24 Farmacity/Simplicity · 47 Unicoop.

La "cadena" que ve el usuario es la **bandera** (`id_comercio`, `id_bandera`), no el comercio:
Disco, Jumbo y Vea son el mismo comercio (9).

## Campos y problemas de calidad

### comercio.csv
`id_comercio, id_bandera, comercio_cuit, comercio_razon_social, comercio_bandera_nombre,
comercio_bandera_url, comercio_ultima_actualizacion, comercio_version_sepa`

- Nombres con espacios de relleno (`"Sup. Unicoop        "`) → trim.
- `comercio_version_sepa` viene como `1.0` o `1.00`.

### sucursales.csv
`id_comercio, id_bandera, id_sucursal, sucursales_nombre, sucursales_tipo, sucursales_calle,
sucursales_numero, sucursales_latitud, sucursales_longitud, sucursales_observaciones,
sucursales_barrio, sucursales_codigo_postal, sucursales_localidad, sucursales_provincia,
sucursales_{lunes..domingo}_horario_atencion`

- `(id_comercio, id_bandera, id_sucursal)` es único: 0 duplicados.
- **`sucursales_localidad` no sirve para filtrar**: DIA pone `BUENOS AIRES` en sus 419 sucursales
  de provincia, y hay variantes de mayúsculas (`LA PLATA` / `La Plata`). **Filtrar por lat/lng.**
- `sucursales_provincia`: código ISO (`AR-B`), salvo 62 nulos y un `Buenos Aires`.
- `sucursales_tipo`: mayúsculas inconsistentes (`supermercado`) → normalizar.
- Horarios fuera de formato (`8:30 a 22:00`, `07:00 A 21:30`, `Cerrado`) → guardar como texto.
- 1 sucursal sin coordenadas.

### productos.csv (una fila = un producto en una sucursal ese día)
`id_comercio, id_bandera, id_sucursal, id_producto, productos_ean, productos_descripcion,
productos_cantidad_presentacion, productos_unidad_medida_presentacion, productos_marca,
productos_precio_lista, productos_precio_referencia, productos_cantidad_referencia,
productos_unidad_medida_referencia, productos_precio_unitario_promo1, productos_leyenda_promo1,
productos_precio_unitario_promo2, productos_leyenda_promo2`

- `id_producto` siempre tiene 13 dígitos (EAN-8/12 con ceros a la izquierda).
- `productos_ean = 1` → es un EAN real (~98%). `= 0` → **código interno del comercio** (~2%,
  sobre todo productos frescos o por peso): solo es único dentro de ese comercio.
- Hay EAN compartidos entre comercios: en la muestra, 13,4 k de 46,6 k aparecen en más de una
  cadena. Es lo que hace posible comparar.
- Precios: punto decimal. A veces con **ceros a la izquierda** (`01080.00`). En La Plata no hay
  precios en 0, pero sí 7 de más de $5 M (electrodomésticos).
- Promos: promo1 (alcance general) está en ~3% de las filas, promo2 (con condiciones: tarjeta,
  medio de pago) es más rara. La leyenda es texto libre con la vigencia adentro.
- Unidades muy sucias (`gr`, `GR`, `gr.`, `grm`, `CC`, `cm3`, `UNI`, `EA`, `uni.`,
  `Precio x Unidad`…) → mapear a un conjunto canónico (g, kg, ml, l, unidad).
- `productos_marca`: ~7,6% vacía o `S/D`.
- Puede haber filas duplicadas con la misma clave (sucursal, producto): en la muestra nacional
  hubo 49 de 280 k, y ninguna en La Plata. Regla: quedarse con la de menor `precio_lista`.

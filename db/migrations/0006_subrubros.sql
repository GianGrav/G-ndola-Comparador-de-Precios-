-- Rubros nuevos y subrubros.
--
-- Con datos reales, "otros" era mayormente ropa, libros, juguetes, jardín y ferretería: las
-- cadenas grandes (Carrefour, Coto) informan todo su catálogo. Se suman esos rubros (fuera del
-- súper) y cada rubro se divide en subrubros para poder filtrar adentro.
--
-- Rubro y subrubro se calculan solos al insertar un producto (trigger), así la ingesta no
-- necesita saber nada de esto.

INSERT INTO categorias (slug, nombre, orden, super) VALUES
    ('ropa',                 'Ropa y calzado',         15, false),
    ('libreria-jugueteria',  'Librería y juguetería',  16, false),
    ('jardin-ferreteria',    'Jardín, ferretería y auto', 17, false);
UPDATE categorias SET orden = 14 WHERE slug = 'hogar';
UPDATE categorias SET orden = 18 WHERE slug = 'electro';
UPDATE categorias SET orden = 19 WHERE slug = 'tecnologia';
UPDATE categorias SET orden = 20 WHERE slug = 'otros';

CREATE OR REPLACE FUNCTION categorizar(nombre text, unidad text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE
        -- Lo que no es súper, primero.
        WHEN n ~ '\m(celular|cel|smartphone|notebook|tablet|auricular(es)?|parlante|smart ?tv|led ?tv|televisor|monitor|consola|joystick|cargador|pendrive|impresora|galaxy|iphone|redmi|xiaomi|motorola|moto g|tv led|airpods|smartwatch|camara digital|power ?bank|mouse|teclado|soporte tv|cable usb|hdmi|router|smart band|parlantes|tv)\M' THEN 'tecnologia'
        WHEN n ~ '\m(heladera|lavarropas|secarr|secarropas|microondas|micro dig|horno electrico|aire acond|aire acon|ventilador|estufa|calefactor|caloventor|cafetera|licuadora|batidora|pava electrica|plancha|aspiradora|freezer|anafe|tostadora|termotanque|calefon|minipimer|procesadora|secador de pelo|secador(?! de piso)|planchita|multiprocesadora|extractor|exprimidor|cepillo alisador|multi groom|rotomart|tower|sandwichera|waflera|freidora|air fryer|yogurtera|depiladora|afeitadora electrica|corta ?pelo|purificador|atma|oster|liliana|peabody)\M' THEN 'electro'
        WHEN n ~ '\m(perro|perros|perr|gato|gatos|mascota|cachorro|sabrositos|dog chow|cat chow|pedigree|whiskas|excellent|old prince|piedras sanitarias|vital can|eukanuba|pro plan|raza|mordillo|can cat)\M' THEN 'mascotas'
        WHEN n ~ '\m(panal|panales|toallitas humedas|bebe|bebes|baby|mamadera|biberon|chupete|leche infantil|leche inf|nutrilon|nutribaby|nestum|cereal infantil|huggies|pampers|babysec|estrella baby)\M' THEN 'bebes'
        -- Ropa antes que hogar y perfumería ("toallon con capucha" es hogar; "remera", "pijama"...).
        WHEN n ~ '(^(hg|tyl) |\m(remera|remeron|pijama|short|bermuda|buzo|campera|pantalon|vestido|camisa|chomba|pollera|calza|jean|jogger|medias|soquete|boxer|slip|bombacha|corpino|top bra|musculosa|sweater|cardigan|chaleco|chale|ojota|ojotas|zapatilla|zapatillas|sandalia|sandalias|botas|pantufla|pantuflas|gorro|gorra|bufanda|guantes|body|enterito|malla|bikini|cinturon|tex|everlast|bandolera|antiparras|turbante)\M)' AND n !~ '\m(toallon|toalla|sabana|sabanas|acolchado|almohada|cortina|repasador|mantel|wash)\M' THEN 'ropa'
        WHEN n ~ '(^lb |\m(libro|cuaderno|cuadernos|lapiz|lapices|boligrafo|boligrafos|birome|resma|notas adhesivas|compas|regla|cartuchera|marcador|marcadores|resaltador|crayones|plasticola|tijera escolar|carpeta|repuesto hojas|juguete|juguetes|muneca|mu eca|barbie|peluche|pelota|globo|globos|disfraz|robot|rompecabezas|juego de mesa|juego inflable|inflable|pistola de agua|lego|auto metalico|hot wheels|playmobil|stickers|figuritas|maquina registradora|pileta inflable)\M)' THEN 'libreria-jugueteria'
        WHEN n ~ '\m(cerveza|cerv|vino|fernet|vodka|whisky|gin|ron|aperitivo|sidra|champagne|espumante|licor|malbec|cabernet|aperol|gancia|campari|torrontes|chardonnay|syrah|merlot|anis|sambuca|grappa|tequila|vermouth|cynar|habano|habanos|champana|coctel alco)\M' THEN 'bebidas-alcohol'
        WHEN n ~ '(\magua (mineral|saborizada|con gas|sin gas|de mesa)|\m(gaseosa|jugo|soda|coca ?cola|pepsi|sprite|fanta|seven up|7up|levite|baggio|cepita|ades|energizante|isotonica|gatorade|powerade|tonica|schweppes|aquarius|cunnington|manaos|pritty|amargo|terma|villavicencio|villa del sur|glaciar|eco de los andes|speed|monster|red bull|cold brew)\M)' THEN 'bebidas'
        WHEN n ~ '\m(detergente|lavandina|suavizante|limpiador|desinfectante|lustramuebles|esponja|trapo|residuos|insecticida|raid|cif|musculo|ayudin|skip|ariel|querubin|vivere|aromatizante|aromatizador|glade|papel higienico|rollo de cocina|servilleta|servilletas|jabon en polvo|jabon liquido para ropa|quitamanchas|limpiavidrios|virulana|escoba|escobilla|secador de piso|balde|odex|procenex|harpic|lysoform|poett|cloro|microfibra|bolsa recolectora|bolsas recolectoras|bolsa residuos|rollo cocina|pano|panos|vileda|bolsa hermetica|ziploc|film|papel aluminio|broche|broches|suaviz|antihumedad|aromati|cuca|cucarachas)\M' THEN 'limpieza'
        WHEN n ~ '\m(sh|shamp|shampoo|champu|johnson|johnsons|depilatoria|veet|acondicionador|acondic|acond|crema dental|pasta dental|cepillo dental|desodorante|desod|antitranspirante|antitransp|jabon|jab|crema corporal|cre corp|crema facial|crema de manos|protector solar|toallas femeninas|toallitas femeninas|toall fem|toallas siempre libre|siempre libre|ladysoft|kotex|tampones|afeitar|afeitadora|enjuague|perfume|colonia|hilo dental|algodon|apositos|preservativos|skyn|tintura|coloracion|esmalte|maquillaje|gel de ducha|talco|repelente|alcohol en gel|tena|nivea|dove|rexona|colgate|sedal|pantene|axe|gillette|oral b|sensodyne|plusbelle|head shoulders|elvive|fructis|loreal|garnier|lrp|cetaphil|eucerin|keratin|lima para unas|limas|peine|cepillo de pelo|delineador|labial|mascara de pestanas|polvo fijador|polv fijador|deo|deso|solar|bloqueador|fps|edp|edt|crema p peinar|fijador|dentilac|gum|prot sol|bialcohol)\M' THEN 'perfumeria'
        WHEN n ~ '\m(papas fritas|snack|snacks|nachos|chizitos|palitos|mani|pochoclo|lays|pringles|doritos|cheetos|twistos|saladix)\M' THEN 'golosinas'
        -- Chocolates y golosinas antes que lácteos ("chocolate con leche").
        WHEN n ~ '\m(alfajor|alfajores|chocolate|chocolates|bombon|bombones|caramelo|caramelos|kinder|milka|cofler|bon o bon|skittles|confites)\M' THEN 'golosinas'
        WHEN n ~ '\m(leche|chocolatada|cindor|yogur|yogurt|yoghurt|yog|queso|quesos|manteca|crema de leche|dulce de leche|ricota|postre|flan|casancrem|mozzarella|muzzarella|reggianito|cremoso|danonino|serenisima|actimel|uat|tregar|milkaut|sancor|la paulina|ilolay|babybel|margarina|yogurisimo)\M' THEN 'lacteos'
        -- Conservas y básicos de almacén (antes que frutas: "yerba mate pomelo").
        WHEN n ~ '\m(almibar|lata|lat|conserva|atun|caballa|sardina|pure de tomate|tomate triturado|extracto de tomate|yerba|mate cocido|cafe|azucar|harina|arroz|fideos|tallarines|spaghetti|tirabuzon|mostachol|aceite|aceit|vinagre|mayonesa|ketchup|mostaza|polenta|lentejas|garbanzos|arvejas|porotos|poroto|maiz|trigo|mermelada|caldo|sopa|edulcorante|cacao|avena|cereal|cereales|te|saquitos|infusion|sal fina|sal gruesa|pimienta|pimenton|oregano|condimento|especias|levadura|gelatina|bizcochuelo preparado|premezcla|miel|dulce de membrillo|dulce de batata|nueces|almendras|pasas|frutos secos|pickles|salsa|tuco|aceitunas|ravioles|raviolis|sorrentinos|noquis|tapa p pascualina|tapas de empanada)\M' THEN 'almacen'
        WHEN n ~ '\m(congelado|congelada|congelados|congeladas|helado|helados|patitas|nuggets|bocaditos|medallon|medallones|rebozado|rebozados|rebozada|pizza|empanada|empanadas|tapas|papas noisette|mccain|swift|granja del sol|paty|frizzata)\M' THEN 'congelados'
        WHEN n ~ '\m(pan|panes|lactal|galletitas|galletita|galletas|galleta|gall|bizcochos|bizcochuelo|tostadas|budin|budines|magdalenas|madalenas|vainillas|grisines|criollitas|crackers|fargo|bimbo|medialunas|prepizza|pionono|pan dulce|scon|scones)\M' THEN 'panaderia'
        WHEN n ~ '\m(alfajor|alfajores|chocolate|chocolates|caramelo|caramelos|chicle|chicles|golosina|turron|bombon|bombones|barra de cereal|barritas|oblea|obleas|bon o bon|mantecol|mogul|beldent|topline|halls|milka|cofler|georgalos|tita|rhodesia|oreo|pepitos|tentaciones|cubanito)\M' THEN 'golosinas'
        WHEN n ~ '\m(carne|asado|vacio|nalga|bife|lomo|cuadril|peceto|matambre|roast beef|churrasco|osobuco|pollo|cerdo|bondiola|pechuga|suprema|milanesa|hamburguesa|hamburguesas|salchicha|salchichas|chorizo|choripan|morcilla|pescado|merluza|salmon|jamon|salame|salamin|mortadela|salchichon|panceta|fiambre|lomito|leberwurst|picada|carre|entrecot|ciervo)\M' THEN 'carnes'
        WHEN n ~ '\m(papa|papas|batata|cebolla|tomate|tomates|lechuga|zanahoria|zapallo|zapallito|choclo|banana|bananas|manzana|manzanas|naranja|naranjas|limon|limones|mandarina|pera|peras|uva|frutilla|frutillas|palta|ajo|morron|pepino|acelga|espinaca|puerro|apio|brocoli|kiwi|anana|durazno|ciruela|pomelo|berenjena|remolacha|rucula|repollo|champinones|champignon|hongos|verdeo|perejil|albahaca)\M' THEN 'frutas-verduras'
        WHEN n ~ '\m(maceta|macetas|macetero|fertilizante|abono|tierra|sustrato|semillas|manguera|regadera|parasol|reposera|pileta|cortadora de cesped|bordeadora|herramienta|herramientas|destornillador|martillo|taladro|llave|cinta aisladora|cinta adhesiva|poxipol|poxiran|pegamento|adhesivo|pintura|latex|esmalte sintetico|barniz|rodillo|pincel|soga|cadena|candado|lena|carbon|briquetas|aceite motor|lub|lubricante|5w30|20w50|10w40|lavado coche|auto|limpia parabrisas|silicona|tornillos|clavos|alargue|zapatilla electrica|protector tension|titanio|buzon|linterna)\M' THEN 'jardin-ferreteria'
        WHEN n ~ '\m(sarten|olla|cacerola|flanera|budinera|asadera|fuente|vaso|vasos|copa|copas|taza|tazas|jarro|jarra|plato|platos|cubiertos|cuchillo|tenedor|cuchara|espatula|colador|ensaladera|bowl|vinagrera|toalla|toallon|sabana|sabanas|acolchado|frazada|manta|mant|almohada|almohadon|cortina|alfombra|repasador|individual|mantel|silla|mesa|mecedora|colchon|lampara|foco|pila|pilas|termo|tupper|hermetico|herm|organizador|caja|baul|cesta|canasto|percha|perchas|perchita|vela|velas|portarretrato|difusor|esencia|encendedor|fosforos|carro compra|bolsa eco|mochila|valija|botella|botellas|bote|portarollo|porta rollo|escurridor|tabla de picar|abrelatas|rallador|pinza de cocina|durax|ilko|tramontina|hudson|carrefour home)\M' THEN 'hogar'
        WHEN unidad IN ('g', 'ml') THEN 'almacen'
        ELSE 'otros'
    END
    FROM (SELECT regexp_replace(f_unaccent(lower(nombre)), '[^a-z0-9ñ ]', ' ', 'g') AS n) t
$$;

-- ---------- Subrubros ----------

CREATE TABLE subcategorias (
    slug       text PRIMARY KEY,
    categoria  text NOT NULL REFERENCES categorias (slug),
    nombre     text NOT NULL,
    orden      int  NOT NULL
);

INSERT INTO subcategorias (slug, categoria, nombre, orden) VALUES
    ('almacen-infusiones',      'almacen', 'Yerba, café y té', 1),
    ('almacen-pastas-arroz',    'almacen', 'Fideos, arroz y pastas', 2),
    ('almacen-aceites',         'almacen', 'Aceites y vinagres', 3),
    ('almacen-salsas',          'almacen', 'Salsas y aderezos', 4),
    ('almacen-conservas',       'almacen', 'Conservas y legumbres', 5),
    ('almacen-reposteria',      'almacen', 'Harinas, azúcar y repostería', 6),
    ('almacen-desayuno',        'almacen', 'Desayuno y dulces', 7),
    ('almacen-condimentos',     'almacen', 'Sal, especias y caldos', 8),
    ('almacen-frutos-secos',    'almacen', 'Frutos secos', 9),
    ('almacen-otros',           'almacen', 'Otros de almacén', 99),

    ('bebidas-aguas',           'bebidas', 'Aguas', 1),
    ('bebidas-gaseosas',        'bebidas', 'Gaseosas', 2),
    ('bebidas-jugos',           'bebidas', 'Jugos', 3),
    ('bebidas-energizantes',    'bebidas', 'Energizantes e isotónicas', 4),
    ('bebidas-otros',           'bebidas', 'Otras bebidas', 99),

    ('bebidas-alcohol-vinos',       'bebidas-alcohol', 'Vinos', 1),
    ('bebidas-alcohol-cervezas',    'bebidas-alcohol', 'Cervezas', 2),
    ('bebidas-alcohol-espumantes',  'bebidas-alcohol', 'Espumantes y sidras', 3),
    ('bebidas-alcohol-aperitivos',  'bebidas-alcohol', 'Aperitivos y fernet', 4),
    ('bebidas-alcohol-destilados',  'bebidas-alcohol', 'Whisky, gin, vodka y licores', 5),
    ('bebidas-alcohol-otros',       'bebidas-alcohol', 'Otras', 99),

    ('lacteos-leches',          'lacteos', 'Leches', 1),
    ('lacteos-yogures',         'lacteos', 'Yogures', 2),
    ('lacteos-quesos',          'lacteos', 'Quesos', 3),
    ('lacteos-manteca-crema',   'lacteos', 'Manteca y crema', 4),
    ('lacteos-dulce-de-leche',  'lacteos', 'Dulce de leche', 5),
    ('lacteos-postres',         'lacteos', 'Postres y flanes', 6),
    ('lacteos-otros',           'lacteos', 'Otros lácteos', 99),

    ('carnes-vacuna',           'carnes', 'Carne vacuna', 1),
    ('carnes-pollo',            'carnes', 'Pollo', 2),
    ('carnes-cerdo',            'carnes', 'Cerdo', 3),
    ('carnes-pescados',         'carnes', 'Pescados', 4),
    ('carnes-embutidos',        'carnes', 'Hamburguesas y embutidos', 5),
    ('carnes-fiambres',         'carnes', 'Fiambres', 6),
    ('carnes-otros',            'carnes', 'Otras carnes', 99),

    ('frutas-verduras-frutas',   'frutas-verduras', 'Frutas', 1),
    ('frutas-verduras-verduras', 'frutas-verduras', 'Verduras', 2),

    ('panaderia-panes',         'panaderia', 'Panes', 1),
    ('panaderia-galletitas',    'panaderia', 'Galletitas', 2),
    ('panaderia-tostadas',      'panaderia', 'Tostadas y crackers', 3),
    ('panaderia-budines',       'panaderia', 'Budines y bizcochuelos', 4),
    ('panaderia-otros',         'panaderia', 'Otros de panadería', 99),

    ('golosinas-chocolates',    'golosinas', 'Chocolates y bombones', 1),
    ('golosinas-alfajores',     'golosinas', 'Alfajores', 2),
    ('golosinas-caramelos',     'golosinas', 'Caramelos y chicles', 3),
    ('golosinas-snacks',        'golosinas', 'Snacks salados', 4),
    ('golosinas-galletitas',    'golosinas', 'Galletitas dulces y barritas', 5),
    ('golosinas-otros',         'golosinas', 'Otras golosinas', 99),

    ('congelados-helados',      'congelados', 'Helados', 1),
    ('congelados-rebozados',    'congelados', 'Rebozados y medallones', 2),
    ('congelados-pizzas',       'congelados', 'Pizzas y empanadas', 3),
    ('congelados-vegetales',    'congelados', 'Papas y vegetales', 4),
    ('congelados-otros',        'congelados', 'Otros congelados', 99),

    ('limpieza-ropa',           'limpieza', 'Cuidado de la ropa', 1),
    ('limpieza-cocina',         'limpieza', 'Cocina y vajilla', 2),
    ('limpieza-superficies',    'limpieza', 'Baño, pisos y superficies', 3),
    ('limpieza-papeles',        'limpieza', 'Papeles y servilletas', 4),
    ('limpieza-bolsas',         'limpieza', 'Bolsas y film', 5),
    ('limpieza-insecticidas',   'limpieza', 'Insecticidas y aromatizantes', 6),
    ('limpieza-accesorios',     'limpieza', 'Esponjas, trapos y escobas', 7),
    ('limpieza-otros',          'limpieza', 'Otros de limpieza', 99),

    ('perfumeria-cabello',      'perfumeria', 'Cabello', 1),
    ('perfumeria-oral',         'perfumeria', 'Cuidado bucal', 2),
    ('perfumeria-desodorantes', 'perfumeria', 'Desodorantes', 3),
    ('perfumeria-jabones',      'perfumeria', 'Jabones y ducha', 4),
    ('perfumeria-piel',         'perfumeria', 'Cremas y protector solar', 5),
    ('perfumeria-femenino',     'perfumeria', 'Cuidado femenino', 6),
    ('perfumeria-afeitado',     'perfumeria', 'Afeitado y depilación', 7),
    ('perfumeria-maquillaje',   'perfumeria', 'Maquillaje y fragancias', 8),
    ('perfumeria-otros',        'perfumeria', 'Otros de perfumería', 99),

    ('bebes-panales',           'bebes', 'Pañales', 1),
    ('bebes-alimentos',         'bebes', 'Leches y alimentos', 2),
    ('bebes-higiene',           'bebes', 'Higiene y toallitas', 3),
    ('bebes-accesorios',        'bebes', 'Mamaderas y accesorios', 4),
    ('bebes-otros',             'bebes', 'Otros para bebés', 99),

    ('mascotas-perros',         'mascotas', 'Perros', 1),
    ('mascotas-gatos',          'mascotas', 'Gatos', 2),
    ('mascotas-otros',          'mascotas', 'Otros para mascotas', 99),

    ('hogar-cocina',            'hogar', 'Cocina y bazar', 1),
    ('hogar-textiles',          'hogar', 'Blanco y textiles', 2),
    ('hogar-organizacion',      'hogar', 'Organización y muebles', 3),
    ('hogar-deco',              'hogar', 'Velas y decoración', 4),
    ('hogar-iluminacion',       'hogar', 'Iluminación y pilas', 5),
    ('hogar-otros',             'hogar', 'Otros de hogar', 99),

    ('ropa-mujer-hombre',       'ropa', 'Ropa', 1),
    ('ropa-interior',           'ropa', 'Ropa interior y pijamas', 2),
    ('ropa-calzado',            'ropa', 'Calzado', 3),
    ('ropa-accesorios',         'ropa', 'Accesorios', 4),

    ('libreria-jugueteria-libreria', 'libreria-jugueteria', 'Librería escolar', 1),
    ('libreria-jugueteria-libros',   'libreria-jugueteria', 'Libros', 2),
    ('libreria-jugueteria-juguetes', 'libreria-jugueteria', 'Juguetes', 3),

    ('jardin-ferreteria-jardin',     'jardin-ferreteria', 'Jardín y pileta', 1),
    ('jardin-ferreteria-ferreteria', 'jardin-ferreteria', 'Ferretería y pintura', 2),
    ('jardin-ferreteria-auto',       'jardin-ferreteria', 'Auto', 3),
    ('jardin-ferreteria-otros',      'jardin-ferreteria', 'Otros', 99),

    ('electro-grandes',         'electro', 'Heladeras, lavarropas y aire', 1),
    ('electro-cocina',          'electro', 'Pequeños de cocina', 2),
    ('electro-cuidado',         'electro', 'Cuidado personal', 3),
    ('electro-climatizacion',   'electro', 'Ventiladores y estufas', 4),
    ('electro-otros',           'electro', 'Otros electro', 99),

    ('tecnologia-celulares',    'tecnologia', 'Celulares', 1),
    ('tecnologia-tv-audio',     'tecnologia', 'TV y audio', 2),
    ('tecnologia-computacion',  'tecnologia', 'Computación', 3),
    ('tecnologia-accesorios',   'tecnologia', 'Accesorios y cargadores', 4),
    ('tecnologia-otros',        'tecnologia', 'Otros de tecnología', 99);

CREATE OR REPLACE FUNCTION subcategorizar(nombre text, categoria text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE categoria
    WHEN 'almacen' THEN CASE
        WHEN n ~ '\m(yerba|mate cocido|cafe|te|saquitos|infusion|capuchino|cappuccino|nescafe|la virginia|taragui|playadito|rosamonte|amanda|cbse|cruz de malta|union|green hills|saint gottard|hierbas|caf|caps|capsulas|inf|boldo)\M' THEN 'almacen-infusiones'
        WHEN n ~ '\m(fideos|fideo|tallarines|spaghetti|tirabuzon|mostachol|tirabuzones|mono|monos|penne|rigatti|codito|coditos|ravioles|raviolis|sorrentinos|noquis|lasagna|arroz|polenta|cous ?cous|quinoa|pure instantaneo)\M' THEN 'almacen-pastas-arroz'
        WHEN n ~ '\m(aceite|aceit|oliva|oliov|vinagre|aceto)\M' THEN 'almacen-aceites'
        WHEN n ~ '\m(mayonesa|ketchup|mostaza|salsa|tuco|pure de tomate|tomate triturado|extracto de tomate|pulpa|aderezo|savora|hellmanns|natura|chimichurri|provenzal)\M' THEN 'almacen-salsas'
        WHEN n ~ '\m(almibar|lata|lat|conserva|atun|caballa|sardina|lentejas|garbanzos|arvejas|porotos|choclo|champignon|pickles|aceitunas|palmitos|duraznos|anchoas|jardinera|lomitos)\M' THEN 'almacen-conservas'
        WHEN n ~ '\m(harina|azucar|edulcorante|levadura|gelatina|bizcochuelo|premezcla|polvo de hornear|polvo para hornear|premez|fecula|maizena|chips|cobertura|esencia|reposteria|stevia|sacarina)\M' THEN 'almacen-reposteria'
        WHEN n ~ '\m(cacao|mermelada|merm|miel|dulce de membrillo|dulce de batata|cereal|cereales|avena|granola|copos|corn flakes|zucaritas|nesquik|choco krispis|untable|pasta de mani)\M' THEN 'almacen-desayuno'
        WHEN n ~ '\m(sal|pimienta|pimenton|oregano|condimento|especias|comino|aji|curry|nuez moscada|caldo|caldos|sopa|sopas|knorr|maggi|saborizador)\M' THEN 'almacen-condimentos'
        WHEN n ~ '\m(nueces|almendras|pasas|frutos secos|mix|castanas|avellanas|pistachos|semillas|chia|lino)\M' THEN 'almacen-frutos-secos'
        ELSE 'almacen-otros' END
    WHEN 'bebidas' THEN CASE
        WHEN n ~ '\m(agua|villavicencio|villa del sur|glaciar|eco de los andes|bonaqua|kin|nestle pureza|soda)\M' AND n !~ '\msaborizada\M' THEN 'bebidas-aguas'
        WHEN n ~ '\m(gaseosa|coca ?cola|pepsi|sprite|fanta|seven up|7up|schweppes|tonica|cunnington|manaos|pritty|paso de los toros|mirinda|cola|lima limon|pomelo|naranja)\M' AND n !~ '\mjugo\M' THEN 'bebidas-gaseosas'
        WHEN n ~ '\m(jugo|cepita|baggio|ades|tang|clight|zuko|arcor|citric|saborizada|levite|aquarius|ser)\M' THEN 'bebidas-jugos'
        WHEN n ~ '\m(energizante|isotonica|gatorade|powerade|speed|monster|red bull)\M' THEN 'bebidas-energizantes'
        ELSE 'bebidas-otros' END
    WHEN 'bebidas-alcohol' THEN CASE
        WHEN n ~ '\m(champagne|espumante|sidra|extra brut|brut|prosecco|moscato|frizze)\M' THEN 'bebidas-alcohol-espumantes'
        WHEN n ~ '\m(vino|malbec|cabernet|torrontes|chardonnay|syrah|merlot|blend|tinto|blanco|rosado|bonarda|sauvignon|pinot|tempranillo)\M' THEN 'bebidas-alcohol-vinos'
        WHEN n ~ '\m(cerveza|cerv|ipa|lager|stout|quilmes|brahma|stella|heineken|corona|andes|patagonia|imperial|budweiser|schneider)\M' THEN 'bebidas-alcohol-cervezas'
        WHEN n ~ '\m(fernet|aperitivo|aperol|gancia|campari|cynar|vermouth|amargo|branca|cinzano|martini)\M' THEN 'bebidas-alcohol-aperitivos'
        WHEN n ~ '\m(whisky|gin|vodka|ron|licor|tequila|anis|sambuca|grappa|cognac|brandy|caña|cachaca|pisco|smirnoff|absolut|johnnie|baileys)\M' THEN 'bebidas-alcohol-destilados'
        ELSE 'bebidas-alcohol-otros' END
    WHEN 'lacteos' THEN CASE
        WHEN n ~ '\m(dulce de leche)\M' THEN 'lacteos-dulce-de-leche'
        WHEN n ~ '\m(yogur|yogurt|yoghurt|yog|actimel|danonino|yogurisimo|ser|activia)\M' THEN 'lacteos-yogures'
        WHEN n ~ '\m(queso|quesos|ricota|mozzarella|muzzarella|reggianito|cremoso|casancrem|port salut|tybo|sardo|rallado|untable|babybel|provoleta|fymbo|holanda|azul|brie|parmesano)\M' THEN 'lacteos-quesos'
        WHEN n ~ '\m(manteca|crema de leche|crema|margarina)\M' THEN 'lacteos-manteca-crema'
        WHEN n ~ '\m(postre|flan|budin|mousse|serenito|shimy)\M' THEN 'lacteos-postres'
        WHEN n ~ '\m(leche|chocolatada|cindor|uat)\M' THEN 'lacteos-leches'
        ELSE 'lacteos-otros' END
    WHEN 'carnes' THEN CASE
        WHEN n ~ '\m(jamon|salame|salamin|mortadela|salchichon|fiambre|lomito|leberwurst|picada|bondiola feteada|queso de cerdo|matambre arrollado|pastron)\M' THEN 'carnes-fiambres'
        WHEN n ~ '\m(hamburguesa|hamburguesas|salchicha|salchichas|chorizo|choripan|morcilla|medallon|paty|swift|vienissima)\M' THEN 'carnes-embutidos'
        WHEN n ~ '\m(pollo|pechuga|suprema|muslo|pata|alitas|patamuslo)\M' THEN 'carnes-pollo'
        WHEN n ~ '\m(cerdo|bondiola|carre|panceta|costilla de cerdo|pechito)\M' THEN 'carnes-cerdo'
        WHEN n ~ '\m(pescado|merluza|salmon|atun|filet|langostinos|mariscos|abadejo|trucha)\M' THEN 'carnes-pescados'
        WHEN n ~ '\m(carne|asado|vacio|nalga|bife|lomo|cuadril|peceto|matambre|roast beef|churrasco|osobuco|picada comun|milanesa|entrecot|tapa de asado|colita|bola de lomo|ciervo)\M' THEN 'carnes-vacuna'
        ELSE 'carnes-otros' END
    WHEN 'frutas-verduras' THEN CASE
        WHEN n ~ '\m(banana|bananas|manzana|manzanas|naranja|naranjas|limon|limones|mandarina|pera|peras|uva|frutilla|frutillas|kiwi|anana|durazno|ciruela|pomelo|palta|melon|sandia|cereza|arandanos|frambuesa|mango)\M' THEN 'frutas-verduras-frutas'
        ELSE 'frutas-verduras-verduras' END
    WHEN 'panaderia' THEN CASE
        WHEN n ~ '\m(galletitas|galletita|galletas|galleta|gall|criollitas|crackers|cracker|grisines|bizcochos|bizcochitos)\M' AND n ~ '\m(agua|salvado|crackers|cracker|criollitas|grisines|bizcochos|bizcochitos|sal|arroz|integral|express|crackers)\M' THEN 'panaderia-tostadas'
        WHEN n ~ '\m(galletitas|galletita|galletas|galleta|gall|vainillas|obleas)\M' THEN 'panaderia-galletitas'
        WHEN n ~ '\m(tostadas|tostada|grisines|crackers|criollitas|bizcochos)\M' THEN 'panaderia-tostadas'
        WHEN n ~ '\m(budin|budines|bizcochuelo|magdalenas|madalenas|pionono|pan dulce|muffin|muffins|brownie)\M' THEN 'panaderia-budines'
        WHEN n ~ '\m(pan|panes|lactal|fargo|bimbo|baguette|pan de pancho|pan de hamburguesa|prepizza|pre pizza|medialunas|scon|scones|rapiditas|tortillas|wraps)\M' THEN 'panaderia-panes'
        ELSE 'panaderia-otros' END
    WHEN 'golosinas' THEN CASE
        WHEN n ~ '\m(alfajor|alfajores|havanna|guaymallen|jorgito|capitan del espacio)\M' THEN 'golosinas-alfajores'
        WHEN n ~ '\m(papas fritas|snack|snacks|nachos|chizitos|palitos|mani|pochoclo|lays|pringles|doritos|cheetos|twistos|saladix|krachitos)\M' THEN 'golosinas-snacks'
        WHEN n ~ '\m(chocolate|chocolates|bombon|bombones|kinder|milka|cofler|bon o bon|tableta|aguila|shot|block|toblerone)\M' THEN 'golosinas-chocolates'
        WHEN n ~ '\m(caramelo|caramelos|chicle|chicles|beldent|topline|halls|mogul|gomitas|pastillas|confites|skittles|chupetin|chupetines|turron|mantecol)\M' THEN 'golosinas-caramelos'
        WHEN n ~ '\m(galletitas|galletita|barra de cereal|barritas|oblea|obleas|oreo|pepitos|tentaciones|cubanito|rhodesia|tita|georgalos)\M' THEN 'golosinas-galletitas'
        ELSE 'golosinas-otros' END
    WHEN 'congelados' THEN CASE
        WHEN n ~ '\m(helado|helados|palito|bombon helado|frigor|grido)\M' THEN 'congelados-helados'
        WHEN n ~ '\m(pizza|pizzas|empanada|empanadas|tarta|tartas)\M' THEN 'congelados-pizzas'
        WHEN n ~ '\m(papas|noisette|bastones|vegetales|espinaca|brocoli|arvejas|choclo|jardinera|mccain)\M' THEN 'congelados-vegetales'
        WHEN n ~ '\m(patitas|nuggets|bocaditos|medallon|medallones|rebozado|rebozados|rebozada|milanesa|milanesas|hamburguesa|hamburguesas|formitas|swift|paty|granja del sol)\M' THEN 'congelados-rebozados'
        ELSE 'congelados-otros' END
    WHEN 'limpieza' THEN CASE
        WHEN n ~ '\m(detergente|lavavajillas|magistral)\M' AND n !~ '\mropa\M' THEN 'limpieza-cocina'
        WHEN n ~ '\m(jabon en polvo|jabon liquido para ropa|para ropa|suavizante|suaviz|quitamanchas|ariel|skip|ace|ala|drive|vivere|comfort|downy|zorro|ropa|prelavado|almidon)\M' THEN 'limpieza-ropa'
        WHEN n ~ '\m(papel higienico|rollo de cocina|rollo cocina|servilleta|servilletas|panuelos|elite|higienol|campanita|sussex|felpita|scott)\M' THEN 'limpieza-papeles'
        WHEN n ~ '\m(bolsa|bolsas|residuos|film|papel aluminio|ziploc|consorcio)\M' THEN 'limpieza-bolsas'
        WHEN n ~ '\m(insecticida|raid|fuyi|off|mosquitos|cucarachas|aromatizante|aromatizador|glade|poett|desodorante de ambiente|sahumerio)\M' THEN 'limpieza-insecticidas'
        WHEN n ~ '\m(esponja|trapo|trapos|rejilla|escoba|escobilla|secador|balde|virulana|microfibra|pano|panos|vileda|guantes|mopa|broche|broches|cabo)\M' THEN 'limpieza-accesorios'
        WHEN n ~ '\m(detergente|lavavajillas|magistral|ala|cif crema|desengrasante|mister musculo cocina)\M' THEN 'limpieza-cocina'
        WHEN n ~ '\m(lavandina|limpiador|desinfectante|lustramuebles|cif|musculo|ayudin|procenex|harpic|lysoform|cloro|limpiavidrios|odex|pisos|bano|inodoro|sarro|blem|poett)\M' THEN 'limpieza-superficies'
        ELSE 'limpieza-otros' END
    WHEN 'perfumeria' THEN CASE
        WHEN n ~ '\m(toallas femeninas|toallitas femeninas|toall fem|toallas|siempre libre|ladysoft|kotex|tampones|protectores diarios|copa menstrual)\M' THEN 'perfumeria-femenino'
        WHEN n ~ '\m(sh|shamp|shampoo|champu|acondicionador|acondic|acond|crema de enjuague|tintura|coloracion|keratin|gel capilar|fijador|sedal|pantene|head shoulders|elvive|fructis|tresemme|dove men|plusbelle|issue|mascarilla capilar|peine|cepillo de pelo)\M' THEN 'perfumeria-cabello'
        WHEN n ~ '\m(crema dental|pasta dental|cepillo dental|cepillo de dientes|enjuague bucal|enjuague|hilo dental|colgate|oral b|sensodyne|kolynos|listerine)\M' THEN 'perfumeria-oral'
        WHEN n ~ '\m(desodorante|desod|antitranspirante|antitransp|rexona|axe|dove deo|nivea men deo|impulse|lady speed)\M' THEN 'perfumeria-desodorantes'
        WHEN n ~ '\m(afeitar|afeitadora|maquina de afeitar|gillette|prestobarba|espuma de afeitar|depilatoria|veet|cera depilatoria|bic)\M' THEN 'perfumeria-afeitado'
        WHEN n ~ '\m(jabon|jab|gel de ducha|body wash|lux|dove|rexona jabon|plusbelle jabon|alcohol en gel)\M' THEN 'perfumeria-jabones'
        WHEN n ~ '\m(crema|cre corp|protector solar|bronceador|nivea|eucerin|cetaphil|lrp|la roche|garnier|loreal|ponds|hidratante|serum|agua micelar|talco|repelente|algodon|apositos|curitas)\M' THEN 'perfumeria-piel'
        WHEN n ~ '\m(maquillaje|esmalte|labial|delineador|mascara|base|rubor|polvo|polv|perfume|colonia|fragancia|eau de|edt|edp|lima|limas)\M' THEN 'perfumeria-maquillaje'
        ELSE 'perfumeria-otros' END
    WHEN 'bebes' THEN CASE
        WHEN n ~ '\m(panal|panales|huggies|pampers|babysec|estrella baby|pants)\M' THEN 'bebes-panales'
        WHEN n ~ '\m(leche|nutrilon|nutribaby|vital|sancor bebe|papilla|colado|colados|nestum|cereal infantil)\M' THEN 'bebes-alimentos'
        WHEN n ~ '\m(toallitas|shampoo|sh|jabon|crema|aceite|colonia|talco|johnson|johnsons|oleo calcareo|hisopos)\M' THEN 'bebes-higiene'
        WHEN n ~ '\m(mamadera|biberon|chupete|tetina|vaso|plato|babero|sonajero|mordillo)\M' THEN 'bebes-accesorios'
        ELSE 'bebes-otros' END
    WHEN 'mascotas' THEN CASE
        WHEN n ~ '\m(gato|gatos|cat|whiskas|cat chow|piedras sanitarias|gati|felinos|felix)\M' THEN 'mascotas-gatos'
        WHEN n ~ '\m(perro|perros|perr|dog|cachorro|sabrositos|dog chow|pedigree|old prince|vital can|eukanuba|raza|dogui)\M' THEN 'mascotas-perros'
        ELSE 'mascotas-otros' END
    WHEN 'hogar' THEN CASE
        WHEN n ~ '\m(toalla|toallon|sabana|sabanas|acolchado|frazada|manta|mant|almohada|almohadon|cortina|alfombra|repasador|individual|mantel|funda|cubrecama|edredon)\M' THEN 'hogar-textiles'
        WHEN n ~ '\m(lampara|foco|pila|pilas|led|velador|linterna|lampara led|duracell|energizer|eveready)\M' THEN 'hogar-iluminacion'
        WHEN n ~ '\m(vela|velas|portarretrato|difusor|esencia|cuadro|florero|adorno|decoracion|espejo|reloj)\M' THEN 'hogar-deco'
        WHEN n ~ '\m(silla|mesa|mecedora|colchon|organizador|caja|baul|cesta|canasto|percha|perchas|perchita|estante|repisa|zapatero|carro compra|cajonera|banqueta)\M' THEN 'hogar-organizacion'
        WHEN n ~ '\m(sarten|olla|cacerola|flanera|budinera|asadera|fuente|vaso|vasos|copa|copas|taza|tazas|jarro|jarra|plato|platos|cubiertos|cuchillo|tenedor|cuchara|espatula|colador|ensaladera|bowl|vinagrera|termo|tupper|hermetico|herm|botella|escurridor|tabla de picar|abrelatas|rallador|pinza|durax|ilko|tramontina|hudson|bote|mate|bombilla|vianda)\M' THEN 'hogar-cocina'
        ELSE 'hogar-otros' END
    WHEN 'ropa' THEN CASE
        WHEN n ~ '\m(zapatilla|zapatillas|sandalia|sandalias|botas|pantufla|pantuflas|ojota|ojotas|zapato|zapatos|crocs)\M' THEN 'ropa-calzado'
        WHEN n ~ '\m(medias|soquete|boxer|slip|bombacha|corpino|top bra|pijama|camison|bata|ropa interior|calzon|culotte)\M' THEN 'ropa-interior'
        WHEN n ~ '\m(gorro|gorra|bufanda|guantes|cinturon|bandolera|antiparras|turbante|mochila|cartera|billetera|anteojos|paraguas)\M' THEN 'ropa-accesorios'
        ELSE 'ropa-mujer-hombre' END
    WHEN 'libreria-jugueteria' THEN CASE
        WHEN n ~ '(^lb |\m(libro|libros|novela|cuento|cuentos|colorear)\M)' THEN 'libreria-jugueteria-libros'
        WHEN n ~ '\m(cuaderno|cuadernos|lapiz|lapices|boligrafo|boligrafos|birome|resma|notas adhesivas|compas|regla|cartuchera|marcador|marcadores|resaltador|crayones|plasticola|tijera|carpeta|repuesto|goma|sacapuntas|corrector|fibras|stickers|figuritas)\M' THEN 'libreria-jugueteria-libreria'
        ELSE 'libreria-jugueteria-juguetes' END
    WHEN 'jardin-ferreteria' THEN CASE
        WHEN n ~ '\m(maceta|macetas|macetero|fertilizante|abono|tierra|sustrato|semillas|manguera|regadera|parasol|reposera|pileta|cortadora de cesped|bordeadora|cloro granulado|pastillas de cloro|jardin)\M' THEN 'jardin-ferreteria-jardin'
        WHEN n ~ '\m(auto|coche|bateria|aceite motor|limpia parabrisas|lavado coche|cubre volante|parasol auto|aromatizante auto|ah|m20gd)\M' THEN 'jardin-ferreteria-auto'
        WHEN n ~ '\m(herramienta|herramientas|destornillador|martillo|taladro|pinza|llave|cinta|poxipol|poxiran|pegamento|adhesivo|pintura|latex|esmalte|barniz|rodillo|pincel|soga|cadena|candado|silicona|tornillos|clavos|alargue|zapatilla electrica|protector tension|titanio|buzon|linterna)\M' THEN 'jardin-ferreteria-ferreteria'
        ELSE 'jardin-ferreteria-otros' END
    WHEN 'electro' THEN CASE
        WHEN n ~ '\m(heladera|lavarropas|secarr|secarropas|aire acond|aire acon|freezer|lavavajillas|cocina|termotanque|calefon|horno)\M' AND n !~ '\m(horno electrico)\M' THEN 'electro-grandes'
        WHEN n ~ '\m(ventilador|estufa|calefactor|caloventor|turbo|tower|purificador|deshumidificador|panel)\M' THEN 'electro-climatizacion'
        WHEN n ~ '\m(secador|planchita|cepillo alisador|multi groom|afeitadora|depiladora|corta ?pelo|rizador|ondulador|balanza)\M' THEN 'electro-cuidado'
        WHEN n ~ '\m(microondas|micro dig|horno electrico|cafetera|licuadora|batidora|pava|tostadora|tost|minipimer|procesadora|multiprocesadora|exprimidor|sandwichera|waflera|freidora|air fryer|yogurtera|rotomart|anafe|extractor|jarra electrica|fabrica de pastas|mixer)\M' THEN 'electro-cocina'
        ELSE 'electro-otros' END
    WHEN 'tecnologia' THEN CASE
        WHEN n ~ '\m(celular|cel|smartphone|galaxy|iphone|redmi|xiaomi|motorola|moto g|a\d\d|5g|4g)\M' THEN 'tecnologia-celulares'
        WHEN n ~ '\m(smart ?tv|led ?tv|tv|televisor|led|parlante|parlantes|auricular|auriculares|airpods|barra de sonido|soporte tv|equipo de musica|radio)\M' THEN 'tecnologia-tv-audio'
        WHEN n ~ '\m(notebook|tablet|monitor|impresora|pendrive|mouse|teclado|router|disco|computadora|pc|consola|joystick|play)\M' THEN 'tecnologia-computacion'
        WHEN n ~ '\m(cargador|cable|power ?bank|funda|vidrio templado|hdmi|usb|adaptador|smartwatch|smart band|reloj)\M' THEN 'tecnologia-accesorios'
        ELSE 'tecnologia-otros' END
    ELSE NULL
    END
    FROM (SELECT regexp_replace(f_unaccent(lower(nombre)), '[^a-z0-9ñ ]', ' ', 'g') AS n) t
$$;

ALTER TABLE productos ADD COLUMN subcategoria text REFERENCES subcategorias (slug);

-- Rubro y subrubro se derivan solos: al insertar (si no vienen) y si cambian nombre o rubro.
CREATE OR REPLACE FUNCTION productos_clasificar() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.categoria IS NULL THEN
        NEW.categoria := categorizar(NEW.nombre, NEW.unidad);
    END IF;
    NEW.subcategoria := subcategorizar(NEW.nombre, NEW.categoria);
    RETURN NEW;
END $$;

CREATE TRIGGER productos_clasificar
    BEFORE INSERT OR UPDATE OF nombre, unidad, categoria ON productos
    FOR EACH ROW EXECUTE FUNCTION productos_clasificar();

UPDATE productos SET categoria = categorizar(nombre, unidad);
CREATE INDEX productos_subcategoria_idx ON productos (subcategoria);

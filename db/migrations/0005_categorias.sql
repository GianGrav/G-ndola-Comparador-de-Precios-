-- Categorías de producto. SEPA no informa rubro, así que se deriva del nombre con reglas
-- (palabras clave sobre el nombre sin tildes, en minúsculas). El orden importa: la primera regla
-- que matchea gana. Ajustado con datos reales:
-- - los básicos de almacén van antes que frutas ("yerba mate pomelo" no es una fruta);
-- - panadería y golosinas antes que frutas ("galletitas de frutilla");
-- - "agua" solo como bebida ("agua mineral", "agua saborizada"), no "pistola de agua".
-- No es perfecto, pero alcanza para filtrar el inicio (sin celulares ni heladeras) y para
-- explorar por rubro. Se refina agregando palabras sin tocar la app.

CREATE TABLE categorias (
    slug      text PRIMARY KEY,
    nombre    text NOT NULL,
    orden     int  NOT NULL,
    -- ¿Entra en "el súper"? Tecnología, electro, hogar y otros se pueden explorar, pero no
    -- aparecen en los movimientos del inicio por defecto.
    super     bool NOT NULL
);

INSERT INTO categorias (slug, nombre, orden, super) VALUES
    ('almacen',          'Almacén',              1,  true),
    ('bebidas',          'Bebidas',              2,  true),
    ('bebidas-alcohol',  'Bebidas con alcohol',  3,  true),
    ('lacteos',          'Lácteos',              4,  true),
    ('carnes',           'Carnes y fiambres',    5,  true),
    ('frutas-verduras',  'Frutas y verduras',    6,  true),
    ('panaderia',        'Panadería',            7,  true),
    ('golosinas',        'Golosinas y snacks',   8,  true),
    ('congelados',       'Congelados',           9,  true),
    ('limpieza',         'Limpieza',             10, true),
    ('perfumeria',       'Perfumería',           11, true),
    ('bebes',            'Bebés',                12, true),
    ('mascotas',         'Mascotas',             13, true),
    ('hogar',            'Hogar y bazar',        14, false),
    ('electro',          'Electrodomésticos',    15, false),
    ('tecnologia',       'Tecnología',           16, false),
    ('otros',            'Otros',                17, false);

CREATE OR REPLACE FUNCTION categorizar(nombre text, unidad text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE
        -- Lo que no es súper, primero.
        WHEN n ~ '\m(celular|cel|smartphone|notebook|tablet|auricular(es)?|parlante|smart ?tv|led ?tv|televisor|monitor|consola|joystick|cargador|pendrive|impresora|galaxy|iphone|redmi|xiaomi|motorola|moto|tv led|airpods|smartwatch|camara digital)\M' THEN 'tecnologia'
        WHEN n ~ '\m(heladera|lavarropas|secarropas|microondas|horno electrico|aire acond|ventilador|estufa|calefactor|cafetera|licuadora|batidora|pava electrica|plancha|aspiradora|freezer|anafe|tostadora|termotanque|calefon|minipimer|procesadora|secador de pelo|planchita|multiprocesadora|extractor)\M' THEN 'electro'
        -- Mascotas y bebés antes que la comida ("alimento perro con arroz").
        WHEN n ~ '\m(perro|perros|perr|gato|gatos|mascota|cachorro|sabrositos|dog chow|cat chow|pedigree|whiskas|excellent|old prince|piedras sanitarias|vital can|eukanuba|pro plan|raza)\M' THEN 'mascotas'
        WHEN n ~ '\m(panal|panales|toallitas humedas|bebe|bebes|baby|mamadera|chupete|leche infantil|leche inf|nutrilon|nutribaby|huggies|pampers|babysec)\M' THEN 'bebes'
        -- Bebidas, limpieza, perfumería y lácteos antes que almacén: "Coca Cola LAT", "SHAMP.",
        -- "chocolatada" tienen palabras de almacén pero no lo son.
        WHEN n ~ '\m(cerveza|vino|fernet|vodka|whisky|gin|ron|aperitivo|sidra|champagne|espumante|licor|malbec|cabernet|aperol|gancia|campari|torrontes|chardonnay|syrah|merlot)\M' THEN 'bebidas-alcohol'
        WHEN n ~ '(\magua (mineral|saborizada|con gas|sin gas|de mesa)|\m(gaseosa|jugo|soda|coca ?cola|pepsi|sprite|fanta|seven up|7up|levite|baggio|cepita|ades|energizante|isotonica|gatorade|powerade|tonica|schweppes|aquarius|cunnington|manaos|pritty|amargo|terma|villavicencio|villa del sur|glaciar|eco de los andes)\M)' THEN 'bebidas'
        WHEN n ~ '\m(detergente|lavandina|suavizante|limpiador|desinfectante|lustramuebles|esponja|trapo|residuos|insecticida|raid|cif|musculo|ayudin|skip|ariel|querubin|vivere|aromatizante|glade|papel higienico|rollo de cocina|servilleta|servilletas|jabon en polvo|quitamanchas|limpiavidrios|virulana|escoba|odex|procenex|harpic|lysoform|poett|cloro)\M' THEN 'limpieza'
        WHEN n ~ '\m(sh|shamp|shampoo|champu|johnson|johnsons|depilatoria|veet|acondicionador|crema dental|pasta dental|cepillo dental|desodorante|antitranspirante|jabon|crema corporal|crema facial|crema de manos|protector solar|toallas femeninas|toallitas femeninas|tampones|afeitar|afeitadora|enjuague|perfume|colonia|hilo dental|algodon|apositos|preservativos|tintura|coloracion|esmalte|maquillaje|gel de ducha|talco|repelente|alcohol en gel|tena|nivea|dove|rexona|colgate|sedal|pantene|axe|gillette|oral b|sensodyne|plusbelle)\M' THEN 'perfumeria'
        WHEN n ~ '\m(papas fritas|snack|snacks|nachos|chizitos|palitos|mani|pochoclo|lays|pringles|doritos|cheetos|twistos|saladix)\M' THEN 'golosinas'
        -- Chocolates y golosinas antes que lácteos ("chocolate con leche").
        WHEN n ~ '\m(alfajor|alfajores|chocolate|chocolates|bombon|bombones|caramelo|caramelos|kinder|milka|cofler|bon o bon)\M' THEN 'golosinas'
        WHEN n ~ '\m(leche|chocolatada|cindor|yogur|yogurt|yoghurt|queso|quesos|manteca|crema de leche|dulce de leche|ricota|postre|flan|casancrem|mozzarella|muzzarella|reggianito|cremoso|danonino|serenisima|actimel|uat|tregar|milkaut|sancor|la paulina|ilolay)\M' THEN 'lacteos'
        -- Conservas y básicos de almacén (antes que frutas: "yerba mate pomelo").
        WHEN n ~ '\m(almibar|lata|lat|conserva|atun|caballa|sardina|pure de tomate|tomate triturado|extracto de tomate|yerba|mate cocido|cafe|azucar|harina|arroz|fideos|tallarines|spaghetti|tirabuzon|mostachol|aceite|vinagre|mayonesa|ketchup|mostaza|polenta|lentejas|garbanzos|arvejas|porotos|mermelada|caldo|sopa|edulcorante|cacao|avena|cereal|cereales|te|saquitos|sal fina|sal gruesa|pimienta|oregano|condimento|especias|levadura|gelatina|bizcochuelo preparado|premezcla)\M' THEN 'almacen'
        WHEN n ~ '\m(congelado|congelada|congelados|congeladas|helado|helados|patitas|nuggets|bocaditos|medallon|medallones|rebozado|rebozados|rebozada|pizza|empanada|empanadas|tapas|papas noisette|mccain|swift|granja del sol|paty|frizzata)\M' THEN 'congelados'
        WHEN n ~ '\m(pan|panes|lactal|galletitas|galletita|galletas|galleta|gall|bizcochos|bizcochuelo|tostadas|budin|budines|magdalenas|madalenas|vainillas|grisines|criollitas|crackers|fargo|bimbo|medialunas|prepizza|pionono|pan dulce)\M' THEN 'panaderia'
        WHEN n ~ '\m(alfajor|alfajores|chocolate|chocolates|caramelo|caramelos|chicle|chicles|golosina|turron|bombon|bombones|barra de cereal|barritas|oblea|obleas|bon o bon|mantecol|mogul|beldent|topline|halls|milka|cofler|georgalos|tita|rhodesia|oreo|pepitos|tentaciones|cubanito)\M' THEN 'golosinas'
        WHEN n ~ '\m(carne|asado|vacio|nalga|bife|lomo|cuadril|peceto|matambre|roast beef|churrasco|osobuco|pollo|cerdo|bondiola|pechuga|suprema|milanesa|hamburguesa|hamburguesas|salchicha|salchichas|chorizo|morcilla|pescado|merluza|salmon|jamon|salame|salamin|mortadela|salchichon|panceta|fiambre|lomito|leberwurst|picada|carre|entrecot)\M' THEN 'carnes'
        WHEN n ~ '\m(papa|papas|batata|cebolla|tomate|tomates|lechuga|zanahoria|zapallo|zapallito|choclo|banana|bananas|manzana|manzanas|naranja|naranjas|limon|limones|mandarina|pera|peras|uva|frutilla|frutillas|palta|ajo|morron|pepino|acelga|espinaca|puerro|apio|brocoli|kiwi|anana|durazno|ciruela|pomelo|berenjena|remolacha|rucula|repollo|champinones|hongos|verdeo|perejil|albahaca)\M' THEN 'frutas-verduras'
        WHEN n ~ '\m(sarten|olla|vaso|vasos|plato|platos|cubiertos|toalla|toallon|sabana|almohada|lampara|foco|pila|pilas|bateria|cortina|silla|mesa|colchon|herramienta|maceta|jardin|bicicleta|juguete|juguetes|muneca|cuaderno|lapiz|boligrafo|resma|mochila|termo|tupper|individual|repasador|encendedor|fosforos|vela|velas|portarretrato|alfombra|percha|perchas|organizador|bombacha|remera|medias|libro)\M' THEN 'hogar'
        WHEN unidad IN ('g', 'ml') THEN 'almacen'
        ELSE 'otros'
    END
    FROM (SELECT regexp_replace(f_unaccent(lower(nombre)), '[^a-z0-9ñ ]', ' ', 'g') AS n) t
$$;

UPDATE productos SET categoria = categorizar(nombre, unidad);
ALTER TABLE productos ADD CONSTRAINT productos_categoria_fk
    FOREIGN KEY (categoria) REFERENCES categorias (slug);
CREATE INDEX productos_categoria_idx ON productos (categoria);

import {
  Armchair,
  Baby,
  Bread,
  Broom,
  Carrot,
  Cheese,
  Cookie,
  Cow,
  DeviceMobile,
  DotsThreeCircle,
  Drop,
  Grains,
  Hammer,
  BookOpen,
  TShirt,
  PawPrint,
  Snowflake,
  Sparkle,
  SquaresFour,
  WashingMachine,
  Wine,
} from '@phosphor-icons/react/dist/ssr'
import type { Icon } from '@phosphor-icons/react'

/**
 * Un ícono por rubro, del mismo set (Phosphor) y con el mismo trazo que el resto de la app.
 * Se importa de dist/ssr porque lo usan componentes de servidor (la página del rubro) y de
 * cliente: la versión normal usa un contexto de React que no existe en el servidor.
 */
export const ICONOS: Record<string, Icon> = {
  almacen: Grains,
  bebidas: Drop,
  'bebidas-alcohol': Wine,
  lacteos: Cheese,
  carnes: Cow,
  'frutas-verduras': Carrot,
  panaderia: Bread,
  golosinas: Cookie,
  congelados: Snowflake,
  limpieza: Broom,
  perfumeria: Sparkle,
  bebes: Baby,
  mascotas: PawPrint,
  hogar: Armchair,
  electro: WashingMachine,
  tecnologia: DeviceMobile,
  ropa: TShirt,
  'libreria-jugueteria': BookOpen,
  'jardin-ferreteria': Hammer,
  otros: DotsThreeCircle,
  super: SquaresFour,
}

export const iconoCategoria = (slug: string): Icon => ICONOS[slug] ?? DotsThreeCircle

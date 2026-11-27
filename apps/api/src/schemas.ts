import { z } from 'zod'

export const Fecha = z.iso.date()

export const Cadena = z.object({
  id: z.number(),
  nombre: z.string(),
  slug: z.string(),
  logoUrl: z.string().nullable(),
})

export const RespuestaError = z.object({ error: z.string() })

/** Lista de ids separada por coma en query string: "1,2,3". */
export const ListaIds = (max: number) =>
  z
    .string()
    .transform((s, ctx) => {
      const ids = [...new Set(s.split(',').map((x) => Number(x.trim())))]
      if (ids.some((n) => !Number.isInteger(n) || n <= 0)) {
        ctx.addIssue({ code: 'custom', message: 'ids inválidos' })
        return z.NEVER
      }
      return ids
    })
    .pipe(z.array(z.number()).min(1).max(max))

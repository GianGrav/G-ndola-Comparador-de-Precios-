/**
 * Fondo con contenido para que el vidrio tenga algo que desenfocar: formas suaves en arena,
 * piedra y un toque de celeste, derivando muy lento (60–90 s por ciclo).
 */
export function Backdrop() {
  const forma = 'absolute rounded-full blur-[90px] will-change-transform'
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className={`${forma} -top-[15vh] -left-[10vw] h-[60vh] w-[60vw]`}
        style={{ background: 'var(--blob-1)', animation: 'deriva-1 70s ease-in-out infinite' }}
      />
      <div
        className={`${forma} top-[30vh] -right-[15vw] h-[55vh] w-[50vw]`}
        style={{ background: 'var(--blob-3)', animation: 'deriva-2 85s ease-in-out infinite' }}
      />
      <div
        className={`${forma} -bottom-[20vh] left-[15vw] h-[50vh] w-[55vw]`}
        style={{ background: 'var(--blob-2)', animation: 'deriva-3 95s ease-in-out infinite' }}
      />
      <div
        className={`${forma} top-[5vh] left-[45vw] h-[30vh] w-[30vw] opacity-70`}
        style={{
          background: 'var(--blob-4)',
          animation: 'deriva-2 60s ease-in-out infinite reverse',
        }}
      />
    </div>
  )
}

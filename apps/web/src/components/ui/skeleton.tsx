/** Placeholder con brillo sutil mientras carga. */
export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block rounded-chip bg-[linear-gradient(90deg,var(--fill)_0%,var(--fill-2)_50%,var(--fill)_100%)] bg-[length:200%_100%] ${className}`}
      style={{ animation: 'brillo 1.6s linear infinite' }}
    />
  )
}

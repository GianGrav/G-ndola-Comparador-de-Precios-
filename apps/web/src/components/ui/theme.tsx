'use client'

import { Moon, Sun } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'

import { CLAVE_TEMA as CLAVE } from './theme-script'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const [tema, setTema] = useState<'light' | 'dark' | null>(null)
  useEffect(() => {
    setTema(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  }, [])
  const alternar = () => {
    const nuevo = tema === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = nuevo
    localStorage.setItem(CLAVE, nuevo)
    setTema(nuevo)
  }
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={tema === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro'}
      className={`relative glass grid size-10 place-items-center rounded-full text-ink-2 transition-colors hover:text-ink ${className}`}
    >
      {tema === 'dark' ? <Sun size={18} weight="light" /> : <Moon size={18} weight="light" />}
    </button>
  )
}

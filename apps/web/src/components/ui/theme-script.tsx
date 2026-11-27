export const CLAVE_TEMA = 'gondola-tema'

/**
 * Componente de servidor (sin 'use client'): el script queda en el HTML inicial y corre antes
 * del primer pintado. Fija data-theme según la preferencia guardada o la del sistema, para que
 * no haya parpadeo de tema. Si no hay preferencia guardada, sigue los cambios del sistema.
 */
export function ThemeScript() {
  const codigo = `(function(){try{var t=localStorage.getItem('${CLAVE_TEMA}');var m=window.matchMedia('(prefers-color-scheme: dark)');function a(){document.documentElement.dataset.theme=(t||(m.matches?'dark':'light'))}a();if(!t){m.addEventListener('change',a)}}catch(e){}})()`
  return <script dangerouslySetInnerHTML={{ __html: codigo }} />
}

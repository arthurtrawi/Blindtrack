/**
 * Tema da interface: "sistema" (segue o sistema operacional), "claro" ou "escuro".
 * A preferência é só de aparência (localStorage "bt-tema"); o public/tema.js a aplica antes
 * da primeira pintura, e este hook a mantém sincronizada depois.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

const CHAVE = 'bt-tema';
const ouvintes = new Set<() => void>();

function lerPreferencia(): PreferenciaTema {
  try {
    const valor = localStorage.getItem(CHAVE);
    return valor === 'claro' || valor === 'escuro' ? valor : 'sistema';
  } catch {
    return 'sistema';
  }
}

function consultaSistema(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
}

function aplicar(preferencia: PreferenciaTema): void {
  const escuro =
    preferencia === 'escuro' || (preferencia === 'sistema' && consultaSistema()?.matches === true);
  document.documentElement.classList.toggle('escuro', escuro);
}

export function definirPreferenciaTema(preferencia: PreferenciaTema): void {
  try {
    if (preferencia === 'sistema') localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, preferencia);
  } catch {
    /* sem localStorage: vale só nesta página */
  }
  aplicar(preferencia);
  ouvintes.forEach((avisar) => avisar());
}

function assinar(avisar: () => void): () => void {
  ouvintes.add(avisar);
  return () => ouvintes.delete(avisar);
}

export function useTema() {
  const preferencia = useSyncExternalStore(assinar, lerPreferencia, () => 'sistema' as const);

  // Seguindo o sistema: acompanha a troca de tema do sistema operacional em tempo real.
  useEffect(() => {
    const consulta = consultaSistema();
    if (preferencia !== 'sistema' || !consulta) return;
    const aoMudar = () => aplicar('sistema');
    consulta.addEventListener('change', aoMudar);
    return () => consulta.removeEventListener('change', aoMudar);
  }, [preferencia]);

  const definir = useCallback((nova: PreferenciaTema) => definirPreferenciaTema(nova), []);
  return { preferencia, definir };
}

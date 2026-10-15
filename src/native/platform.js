import { useEffect, useState } from 'react';

/* =========================================================
   CAMADA DE PLATAFORMA — versão web
   =========================================================
   Mesmo contrato do guia-react, sem Capacitor. Se o app for
   empacotado no futuro, basta trocar o corpo destas funções.
   ========================================================= */

export const platformService = {
  isNative: () => false,
  os: () => 'web',
  isAndroid: () => false,
  isIOS: () => false,
  isWeb: () => true,
};

export function useAppPlatform() {
  return { nativo: false, os: 'web', isAndroid: false, isIOS: false, isWeb: true };
}

/** Sabe se a aba está visível — o relógio não martela em segundo plano. */
export function useAppActive() {
  const [ativo, setAtivo] = useState(() => (typeof document === 'undefined' ? true : !document.hidden));
  useEffect(() => {
    const ouvir = () => setAtivo(!document.hidden);
    document.addEventListener('visibilitychange', ouvir);
    return () => document.removeEventListener('visibilitychange', ouvir);
  }, []);
  return ativo;
}

import { useEffect, useState } from 'react';
import { apiFetch, clearAdminToken, getAdminToken, setAdminToken } from '../api';

export function useSesion(standaloneChat: boolean, showToast: (type: 'error' | 'success', message: string) => void) {
  const [token, setToken] = useState<string | null>(() => getAdminToken());
  const [password, setPassword] = useState('');
  const [usuario, setUsuario] = useState('');
  const [loginError, setLoginError] = useState('');
  const [passkeyConfig, setPasskeyConfig] = useState<{registered:boolean;require_on_app_open:boolean}>({registered:false,require_on_app_open:false});
  const [passkeyConfigLoaded, setPasskeyConfigLoaded] = useState(false);
  const [appPasskeyUnlocked, setAppPasskeyUnlocked] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void apiFetch<typeof passkeyConfig>('/api/admin/passkeys/config').then(cfg => {
      if (!cancelled) {
        setPasskeyConfig(cfg);
        setPasskeyConfigLoaded(true);
      }
    }).catch(() => {
      // A configuration lookup failure must never erase an existing session
      // or prevent the installed app from rendering.
      if (!cancelled) setPasskeyConfigLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const configureFaceId = async () => {
    setPasskeyBusy(true);
    try {
      const options = await apiFetch<any>('/api/admin/passkeys/registration/options', {method:'POST'}, true);
      const credential = await navigator.credentials.create({publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options)}) as PublicKeyCredential;
      await apiFetch('/api/admin/passkeys/registration/verify', {method:'POST',body:JSON.stringify({credential:credential.toJSON()})}, true);
      const cfg = await apiFetch<typeof passkeyConfig>('/api/admin/passkeys/config'); setPasskeyConfig(cfg);
      const saved = await apiFetch<typeof passkeyConfig>('/api/admin/passkeys/config',{method:'PUT',body:JSON.stringify({require_on_app_open:true})},true); setPasskeyConfig(saved);
    } catch (err) { showToast('error', err instanceof Error ? err.message : 'No se pudo configurar Face ID'); }
    finally { setPasskeyBusy(false); }
  };

  const loginWithPasskey = async () => {
    setPasskeyBusy(true);
    setLoginError('');
    try {
      if (!window.isSecureContext || !('PublicKeyCredential' in window) || !navigator.credentials) {
        throw new Error('Safari necesita una conexión HTTPS y compatibilidad con llaves de acceso.');
      }
      const options = await apiFetch<any>('/api/admin/passkeys/authentication/options', { method: 'POST' });
      const credential = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) }) as PublicKeyCredential | null;
      if (!credential) return;
      const result = await apiFetch<{ token: string }>('/api/admin/passkeys/authentication/verify', {
        method: 'POST', body: JSON.stringify({ credential: credential.toJSON() }),
      });
      setAdminToken(result.token);
      setToken(result.token);
      if (standaloneChat) setAppPasskeyUnlocked(true);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Face ID.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiFetch<{ token: string; role?: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password, name: usuario }),
      });
      setAdminToken(res.token, res.role === 'atencion');
      setToken(res.token);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    }
  };

  const handleLogout = () => {
    clearAdminToken();
    setToken(null);
  };

  return {
    token, setToken, password, setPassword, usuario, setUsuario, loginError, passkeyConfig, passkeyConfigLoaded,
    appPasskeyUnlocked, passkeyBusy, configureFaceId, loginWithPasskey, handleLogin, handleLogout,
  };
}

export type Sesion = ReturnType<typeof useSesion>;

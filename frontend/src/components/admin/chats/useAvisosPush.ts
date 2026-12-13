import { useEffect, useState } from 'react';
import { apiFetch } from '../../../api';

export function useAvisosPush() {
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const enablePush = async () => {
    const iosDevice = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (iosDevice && !standalone) {
      window.alert('Tu iPhone 15 admite notificaciones web, pero solo desde la app instalada. En Safari toca Compartir → Añadir a pantalla de inicio y luego abre la web desde el icono. Requiere iOS 16.4 o posterior y una dirección HTTPS.');
      return;
    }
    if (!window.isSecureContext) {
      window.alert('Las notificaciones necesitan una conexión segura HTTPS. Abre la web desde su dirección HTTPS.');
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      window.alert('Este navegador o versión no expone las APIs de Web Push. En iPhone, usa iOS 16.4 o posterior y abre la app desde el icono de la pantalla de inicio.');
      return;
    }
    setPushBusy(true);
    try {
      const permissionPromise = Notification.requestPermission();
      const permission = await permissionPromise;
      if (permission !== 'granted') throw new Error('No se concedió permiso para notificaciones. Revisa los ajustes del navegador.');
      const cfg = await apiFetch<{ public_key: string }>('/api/admin/push/config', {}, true);
      if (!cfg.public_key) throw new Error('Falta configurar la clave VAPID en el servidor.');
      const registration = await navigator.serviceWorker.register('/service-worker.js');
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(cfg.public_key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
      await apiFetch('/api/admin/push/subscriptions', { method: 'POST', body: JSON.stringify(subscription.toJSON()) }, true);
      setPushEnabled(true);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudieron activar las notificaciones.');
    } finally { setPushBusy(false); }
  };

  const disablePush = async () => {
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await apiFetch('/api/admin/push/subscriptions', { method: 'DELETE', body: JSON.stringify(subscription.toJSON()) }, true);
        await subscription.unsubscribe();
      }
      setPushEnabled(false);
    } catch (err) { window.alert(err instanceof Error ? err.message : 'No se pudo desactivar.'); }
    finally { setPushBusy(false); }
  };

  useEffect(() => {
    navigator.serviceWorker?.getRegistration('/').then((reg) => reg?.pushManager.getSubscription().then((sub) => setPushEnabled(Boolean(sub))));
  }, []);

  return { pushEnabled, pushBusy, enablePush, disablePush };
}

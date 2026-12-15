import { pantallaAcceso } from '../admin/Acceso';
import { AppointmentModal } from '../admin/agenda/AppointmentModal';
import { ClientModal } from '../admin/clientes/ClientModal';
import { Asistente } from '../admin/bienvenida/Asistente';
import { Contenido } from '../admin/Contenido';
import { Header } from '../admin/Header';
import { Shell } from '../admin/Shell';
import { PackageModal } from '../admin/catalogo/PackageModal';
import { Sidebar } from '../admin/Sidebar';
import { Toast } from '../admin/Toast';
import { IncomingCallBanner } from '../admin/llamadas/IncomingCallBanner';
import { useAdminCall } from '../admin/llamadas/useAdminCall';
import { usePanel } from '../admin/usePanel';

export function AdminPage({ standaloneChat = false }: { standaloneChat?: boolean }) {
  const panel = usePanel(standaloneChat);
  const { tab, setTab, mobileMenuOpen, setMobileMenuOpen, avisos, sesion, datos, clientes, paquetes, citas } = panel;

  const acceso = pantallaAcceso(standaloneChat, sesion);
  const adminCall = useAdminCall(!acceso);
  if (acceso) return acceso;

  const renderSidebarContent = () => (
    <Sidebar
      studioName={datos.siteSettings.studio_name}
      stats={datos.stats}
      citas={datos.appointments.length}
      sinLeer={datos.inboxCounts.unread}
      driveCfg={datos.driveCfg}
      tab={tab}
      setTab={setTab}
      setMobileMenuOpen={setMobileMenuOpen}
      handleLogout={sesion.handleLogout}
    />
  );

  return (
    <>
      <Shell
        standaloneChat={standaloneChat} tab={tab} setTab={setTab}
        menuOpen={mobileMenuOpen} setMenuOpen={setMobileMenuOpen}
        sidebar={!standaloneChat && renderSidebarContent()}
        header={<Header standaloneChat={standaloneChat} tab={tab} stats={datos.stats} sesion={sesion} />}
      >
        <Contenido
          panel={panel}
          llamar={{ ocupado: Boolean(adminCall.active || adminCall.incoming), llamar: adminCall.callVisitor }}
        />
      </Shell>

      {!standaloneChat && <Asistente />}
      <Toast toast={avisos.toast} setToast={avisos.setToast} />
      <IncomingCallBanner
        incoming={adminCall.incoming}
        active={adminCall.active}
        muted={adminCall.muted}
        elapsed={adminCall.elapsed}
        notice={adminCall.notice}
        onAccept={() => void adminCall.accept()}
        onReject={adminCall.reject}
        onHangup={adminCall.hangup}
        onToggleMute={adminCall.toggleMute}
        onDismissNotice={adminCall.dismissNotice}
      />
      <audio ref={adminCall.remoteAudioRef} autoPlay playsInline className="hidden" />
      <ClientModal clientes={clientes} packages={datos.packages} />
      <PackageModal paquetes={paquetes} />
      <AppointmentModal citas={citas} clients={datos.clients} appointments={datos.appointments} />
    </>
  );
}

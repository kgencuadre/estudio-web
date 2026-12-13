import { pantallaAcceso } from '../admin/Acceso';
import { AppointmentModal } from '../admin/agenda/AppointmentModal';
import { ClientModal } from '../admin/clientes/ClientModal';
import { Contenido } from '../admin/Contenido';
import { Header } from '../admin/Header';
import { PackageModal } from '../admin/paquetes/PackageModal';
import { Sidebar } from '../admin/Sidebar';
import { Toast } from '../admin/Toast';
import { usePanel } from '../admin/usePanel';

export function AdminPage({ standaloneChat = false }: { standaloneChat?: boolean }) {
  const panel = usePanel(standaloneChat);
  const { tab, setTab, mobileMenuOpen, setMobileMenuOpen, avisos, sesion, datos, clientes, paquetes, citas } = panel;

  const acceso = pantallaAcceso(standaloneChat, sesion);
  if (acceso) return acceso;

  const renderSidebarContent = () => (
    <Sidebar
      studioName={datos.siteSettings.studio_name}
      stats={datos.stats}
      citas={datos.appointments.length}
      driveCfg={datos.driveCfg}
      tab={tab}
      setTab={setTab}
      setMobileMenuOpen={setMobileMenuOpen}
      handleLogout={sesion.handleLogout}
    />
  );

  return (
    <div className={`flex bg-zinc-950 text-zinc-100 ${standaloneChat || tab === 'chats' ? 'h-screen h-[100dvh] overflow-hidden' : 'min-h-screen'}`}>
      {/* Desktop Sidebar */}
      {!standaloneChat && <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-zinc-800/80 bg-zinc-900/60 lg:block">
        {renderSidebarContent()}
      </aside>}

      {/* Mobile Sidebar Drawer */}
      {!standaloneChat && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div aria-hidden="true" className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <aside id="admin-mobile-nav" className="relative z-10 h-full w-60 overflow-y-auto border-r border-zinc-800 bg-zinc-900">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className={`flex min-w-0 flex-1 flex-col overflow-x-clip ${standaloneChat || tab === 'chats' ? 'min-h-0' : ''}`}>
        <Header standaloneChat={standaloneChat} tab={tab} stats={datos.stats} sesion={sesion} mobileMenuOpen={mobileMenuOpen} setMobileMenuOpen={setMobileMenuOpen} />

        <main className={`mx-auto w-full flex-1 ${standaloneChat || tab === 'chats' ? 'min-h-0 overflow-hidden p-0' : tab === 'emails' || tab === 'ai' ? 'max-w-[1600px] px-5 py-6' : 'max-w-6xl px-5 py-6'}`}>

          <Contenido panel={panel} />
        </main>
      </div>

      <Toast toast={avisos.toast} setToast={avisos.setToast} />
      <ClientModal clientes={clientes} packages={datos.packages} />
      <PackageModal paquetes={paquetes} />
      <AppointmentModal citas={citas} clients={datos.clients} />
    </div>
  );
}

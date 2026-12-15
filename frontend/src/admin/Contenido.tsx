import { useNavigate } from 'react-router-dom';
import { AgendaTab } from '../components/admin/AgendaTab';
import { AiTrainingTab } from '../components/admin/AiTrainingTab';
import { AutomationsTab } from '../components/admin/AutomationsTab';
import { ChatsTab } from '../components/admin/ChatsTab';
import { ClientesTab } from './clientes/ClientesTab';
import { InicioTab } from './inicio/InicioTab';
import { SolicitudesTab } from './solicitudes/SolicitudesTab';
import { EmailsTab } from '../components/admin/EmailsTab';
import { GalleriesTab } from '../components/admin/GalleriesTab';
import { MessageContentTab } from '../components/admin/MessageContentTab';
import { PackagesTab } from './catalogo/PackagesTab';
import { WebsiteContentTab } from '../components/admin/WebsiteContentTab';
import { LlamadasTab } from './llamadas/LlamadasTab';
import { AjustesTab } from './ajustes/AjustesTab';
import { PedidosTab } from './pedidos/PedidosTab';
import { SeguimientoTab } from './seguimiento/SeguimientoTab';
import TableroTab from './tablero/TableroTab';
import { EstadisticasTab } from './estadisticas/EstadisticasTab';
import { COLOR_OPTIONS } from './comun';
import type { Panel } from './usePanel';
import type { LlamarCliente } from './llamadas/LlamadasRegistro';

/** La pantalla del módulo abierto. */
export function Contenido({ panel, llamar }: { panel: Panel; llamar: LlamarCliente }) {
  const navigate = useNavigate();
  const { standaloneChat, tab, setTab, sesion, datos, clientes, paquetes, citas, galerias, chats, ia, automatizaciones, correos, web } = panel;
  const {
    stats, siteSettings, siteSettingsDraft, clients, galleries, bookings, packages, conversations, appointments, workflows,
    automationRuns, driveCfg, setDriveCfg, emailCfg, setEmailCfg, emailLogs, messageContent, setMessageContent, aiCfg, setAiCfg,
    providerStatus, selectedClient, setSelectedClient, refreshAppointments, refreshClients, refreshGalleries,
  } = datos;
  const { openNewClient, openEditClient, handleDeleteClient, handleConvertBooking } = clientes;
  const { openNewPackage, openEditPackage, handleDeletePackage } = paquetes;
  const { openNewAppt, openEditAppt, handleDeleteAppt, handleQuickApptStatus } = citas;
  const {
    driveSecret, setDriveSecret, driveSaved, copiedSlug, copyGalleryLink, handleCreateGallery, handleUpdateGalleryDownloads,
    handlePatchGallery, handleUpdateGalleryExpiry, handleUpdateGalleryPin, handleToggleFeatured, handleDeletePhoto, handleDeleteGallery,
    handleEnsurePortfolio, handleSyncGalleryDrive, handleSaveDriveConfig, handleConnectDrive, handleDisconnectDrive,
  } = galerias;
  const {
    waSim, setWaSim, waLoading, igSim, setIgSim, igLoading, handleToggleConvAi, handleManualReply, handleRenameConversation,
    handleSaveConversationClient, handleToggleArchive, handleOrganize, handleToggleStar, handleUpdateLabels, handleDeleteConversation,
    handleSimulateWhatsApp, handleSimulateInstagram, handleDraftReply,
  } = chats;
  const {
    apiKeysDraft, setApiKeysDraft, checkingStatus, applyingAi, aiSaved, aiTestMsg, setAiTestMsg, aiTestLog, aiTestLoading,
    handleResetAiTest, handleSaveAiConfig, handleRefreshAiStatus, handleApplyAiProviders, handleQuickSaveAiRouting, handleTestAi,
  } = ia;
  const {
    autoTesting, handleToggleWorkflow, handleToggleNode, handleUpdateNodeConfig, handleTestAutomation, handleCreateWorkflow,
    handleDeleteWorkflow, handleUpdateWorkflowNodes,
  } = automatizaciones;
  const {
    savingMessageContent, messageContentSaved, handleConnectGmail, handleDisconnectGmail, handleSaveEmailConfig,
    handleSaveMessageContent, handleTestEmail, handleSendEmail,
  } = correos;
  const { saveSiteContent } = web;

  return (
    <>
        {tab === 'dashboard' && <InicioTab
          clients={clients} bookings={bookings} conversations={conversations} appointments={appointments}
          galleries={galleries} automationRuns={automationRuns} stats={stats} studioName={siteSettings.studio_name}
          onNavigate={setTab} onEditClient={openEditClient} onConvertBooking={handleConvertBooking}
        />}

        {tab === 'pedidos' && <PedidosTab clients={clients} products={packages.filter((p) => p.is_active)} onChanged={refreshClients} />}

        {tab === 'settings' && <AjustesTab sesion={sesion} onNavigate={setTab} />}


        {tab === 'website' && <WebsiteContentTab content={siteSettingsDraft} cambios={panel.web.cambios} setCambios={panel.web.setCambios} onSave={saveSiteContent} galleries={galleries} />}

        {/* TAB: CLIENTS */}
        {tab === 'clients' && (
          <ClientesTab
            appointments={appointments}
            clients={clients}
            selectedClient={selectedClient}
            onSelectClient={setSelectedClient}
            onNewClient={openNewClient}
            onEdit={openEditClient}
            onDelete={handleDeleteClient}
            onPaid={refreshClients}
            copiedSlug={copiedSlug}
            onCopyGalleryLink={copyGalleryLink}
          />
        )}

        {/* TAB: AGENDA INTERNA */}
        {tab === 'agenda' && (
          <AgendaTab
            appointments={appointments}
            onNewAppt={openNewAppt}
            onEditAppt={openEditAppt}
            onDeleteAppt={handleDeleteAppt}
            onQuickStatus={handleQuickApptStatus}
            onImportComplete={refreshAppointments}
          />
        )}

        {/* TAB: AUTOMATIONS */}
        {tab === 'automations' && (
          <AutomationsTab
            workflows={workflows}
            automationRuns={automationRuns}
            colorOptions={COLOR_OPTIONS}
            messageTemplates={messageContent.email_templates}
            autoTesting={autoTesting}
            onToggleWorkflow={handleToggleWorkflow}
            onTestAutomation={handleTestAutomation}
            onToggleNode={handleToggleNode}
            onUpdateNodeConfig={handleUpdateNodeConfig}
            onCreateWorkflow={handleCreateWorkflow}
            onDeleteWorkflow={handleDeleteWorkflow}
            onUpdateWorkflowNodes={handleUpdateWorkflowNodes}
          />
        )}

        {/* TAB: GALLERIES */}
        {tab === 'galleries' && (
          <GalleriesTab
            galleries={galleries}
            clients={clients}
            driveCfg={driveCfg}
            setDriveCfg={setDriveCfg}
            driveSecret={driveSecret}
            setDriveSecret={setDriveSecret}
            driveSaved={driveSaved}
            onSaveDriveConfig={handleSaveDriveConfig}
            onConnectDrive={handleConnectDrive}
            onDisconnectDrive={handleDisconnectDrive}
            onCreateGallery={handleCreateGallery}
            onUpdateGalleryDownloads={handleUpdateGalleryDownloads}
            onPatchGallery={handlePatchGallery}
            onUpdateGalleryExpiry={handleUpdateGalleryExpiry}
            onUpdateGalleryPin={handleUpdateGalleryPin}
            onEnsurePortfolio={handleEnsurePortfolio}
            onSyncGalleryDrive={handleSyncGalleryDrive}
            subida={panel.subida}
            onToggleFeatured={handleToggleFeatured}
            onDeletePhoto={handleDeletePhoto}
            onDeleteGallery={handleDeleteGallery}
            copiedSlug={copiedSlug}
            onCopyLink={copyGalleryLink}
          />
        )}

        {/* TAB: BOOKINGS */}
        {tab === 'bookings' && (
          <SolicitudesTab bookings={bookings} onConvertBooking={handleConvertBooking} />
        )}

        {/* TAB: PACKAGES */}
        {tab === 'packages' && (
          <PackagesTab
            packages={packages}
            onNewPackage={openNewPackage}
            onEditPackage={openEditPackage}
            onDeletePackage={handleDeletePackage}
          />
        )}

        {/* TAB: CHATS & WHATSAPP */}
        {tab === 'chats' && (
          <ChatsTab
            standalone={standaloneChat}
            fullSpace={!standaloneChat}
            conversations={conversations}
            counts={datos.inboxCounts}
            onOrganize={handleOrganize}
            connected={datos.connected}
            onLoadMoreChats={datos.hasMoreChats ? () => void datos.loadMoreChats() : undefined}
            waSim={waSim}
            setWaSim={setWaSim}
            waLoading={waLoading}
            onSimulateWhatsApp={handleSimulateWhatsApp}
            igSim={igSim}
            setIgSim={setIgSim}
            igLoading={igLoading}
            onSimulateInstagram={handleSimulateInstagram}
            onToggleAi={handleToggleConvAi}
            onManualReply={handleManualReply}
            onDraftReply={handleDraftReply}
            onRenameConversation={handleRenameConversation}
            onSaveConversationClient={handleSaveConversationClient}
            onToggleArchive={handleToggleArchive}
            onToggleStar={handleToggleStar}
            onUpdateLabels={handleUpdateLabels}
            onDeleteConversation={handleDeleteConversation}
          />
        )}

        {tab === 'calls' && <LlamadasTab llamar={llamar} />}

        {/* TAB: EMAILS */}
        {tab === 'emails' && (
          <EmailsTab
            clients={clients}
            emailCfg={emailCfg}
            setEmailCfg={setEmailCfg}
            emailLogs={emailLogs}
            messageSettings={messageContent}
            onSaveEmailConfig={handleSaveEmailConfig}
            onTestEmail={handleTestEmail}
            onConnectGmail={handleConnectGmail}
            onDisconnectGmail={handleDisconnectGmail}
            onSendEmail={handleSendEmail}
          />
        )}

        {tab === 'estadisticas' && <EstadisticasTab />}

        {tab === 'seguimiento' && (
          <SeguimientoTab
            onOpenChat={() => {
              setTab('chats');
            }}
          />
        )}

        {tab === 'tablero' && (
          <TableroTab
            onOpenChat={(conversationId) => {
              navigate(`/admin?tab=chats&conversation=${conversationId}`);
            }}
            onOpenClient={(clientId) => {
              const found = clients.find((c) => c.id === clientId);
              if (found) setSelectedClient(found);
              setTab('clients');
            }}
          />
        )}

        {tab === 'messages' && <MessageContentTab
          settings={messageContent}
          setSettings={setMessageContent}
          onSave={handleSaveMessageContent}
          saving={savingMessageContent}
          saved={messageContentSaved}
        />}

        {/* TAB: ENTRAIN AI */}
        {tab === 'ai' && (
          <AiTrainingTab
            aiCfg={aiCfg}
            setAiCfg={setAiCfg}
            apiKeysDraft={apiKeysDraft}
            setApiKeysDraft={setApiKeysDraft}
            providerStatus={providerStatus}
            checkingStatus={checkingStatus}
            applyingAi={applyingAi}
            onRefreshStatus={handleRefreshAiStatus}
            onApplyAiProviders={handleApplyAiProviders}
            onQuickSaveRouting={handleQuickSaveAiRouting}
            aiSaved={aiSaved}
            onSaveAiConfig={handleSaveAiConfig}
            aiTestMsg={aiTestMsg}
            setAiTestMsg={setAiTestMsg}
            aiTestLog={aiTestLog}
            aiTestLoading={aiTestLoading}
            onTestAi={handleTestAi}
            onResetAiTest={handleResetAiTest}
          />
        )}
    </>
  );
}

import { Suspense, lazy, useEffect, useState } from 'react';
import { ApplianceGrid } from './components/ApplianceGrid';
import { BillingSummaryBar, type DrawerTab } from './components/BillingSummaryBar';
import { ConfirmationDialog } from './components/ConfirmationDialog';
import { SimHero } from './components/SimHero';
import { SiteFooter } from './components/SiteFooter';
import { MeterDisplays } from './components/MeterDisplays';
import { PaymentModal } from './components/PaymentModal';
import { SiteNav, type PageView } from './components/SiteNav';
import { SettingsDialog } from './components/SettingsDialog';
import { VisualDemoPage } from './components/VisualDemoPage';
import { PayPage } from './components/pay/PayPage';
import { BillingArchiveTab } from './components/panels/BillingArchiveTab';
import { BudgetsTab } from './components/panels/BudgetsTab';
import { ExpandableDrawer } from './components/panels/ExpandableDrawer';
import { IotReadinessTab } from './components/panels/IotReadinessTab';
import { ReportsTab } from './components/panels/ReportsTab';
import { TariffTab } from './components/panels/TariffTab';
import { meterIdFromHash } from './engines/meterBill';
import { useMeterSimulation } from './store/useMeterSimulation';

const AnalyticsTab = lazy(() =>
  import('./components/panels/AnalyticsTab').then((m) => ({ default: m.AnalyticsTab }))
);

function viewFromHash(hash: string): PageView {
  if (hash === '#demo') return 'visual_demo';
  if (hash === '#dashboard') return 'dashboard';
  return 'pay';
}

export function App() {
  const [hash, setHash] = useState(window.location.hash);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const view = viewFromHash(hash);
  return (
    <>
      <SiteNav current={view} />
      {view === 'pay' ? (
        <PayPage meterId={meterIdFromHash(hash)} />
      ) : (
        <MeterWorkspace pageView={view} />
      )}
      <SiteFooter />
    </>
  );
}

function MeterWorkspace({ pageView }: { pageView: 'visual_demo' | 'dashboard' }) {
  const meter = useMeterSimulation();
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const handleDrawerToggle = (tab: DrawerTab) => {
    setActiveDrawer((prev) => (prev === tab ? null : tab));
  };

  const resetDialog = (
    <ConfirmationDialog
      open={resetDialogOpen}
      title={
        meter.mode === 'demo'
          ? 'Reset Accelerated Demo Data?'
          : 'Reset Real-Time Virtual Meter?'
      }
      description={
        meter.mode === 'demo'
          ? 'This will clear all accumulated units, daily archives, and billing-cycle totals in the Accelerated Demo store. Your Real-Time virtual meter records remain untouched.'
          : 'This will clear all accumulated units, daily archives, and billing-cycle totals in the Real-Time virtual meter store. Your Accelerated Demo records remain untouched.'
      }
      confirmLabel={meter.mode === 'demo' ? 'Reset Demo Store' : 'Reset Real-Time Store'}
      onCancel={() => setResetDialogOpen(false)}
      onConfirm={() => {
        meter.resetSimulation(meter.mode);
        setResetDialogOpen(false);
      }}
    />
  );

  const paymentModal = (
    <PaymentModal
      open={paymentModalOpen}
      activeDeviceId={meter.activeDeviceId}
      deviceList={meter.deviceList}
      paymentConfig={meter.state.settings.paymentConfig}
      paymentHistory={meter.state.paymentHistory ?? []}
      lookupDeviceBill={meter.getDeviceBill}
      onRegisterDevice={meter.registerDevice}
      onSwitchActiveDevice={meter.switchDevice}
      onClose={() => setPaymentModalOpen(false)}
      onUpdatePaymentConfig={meter.updatePaymentConfig}
      onRecordPayment={meter.recordSimulatedPayment}
    />
  );

  if (pageView === 'visual_demo') {
    return (
      <>
        <VisualDemoPage
          mode={meter.mode}
          activeDeviceId={meter.activeDeviceId}
          deviceList={meter.deviceList}
          speedMultiplier={meter.state.speedMultiplier}
          isPaused={meter.state.isPaused}
          simTimeMs={meter.state.simTimeMs}
          appliances={meter.state.appliances}
          instantLoadW={meter.instantLoadW}
          todayKwh={meter.effectiveTodayKwh}
          cycleKwh={meter.effectiveCycleKwh}
          cumulativeKwh={meter.effectiveCumulativeKwh}
          todayCostInr={meter.todayCostInfo.todayTotalEnergyCostInr}
          dueTodayInr={meter.dueTodayInr}
          dueCycleInr={meter.dueCycleInr}
          bill={meter.bill}
          tariffStatus={meter.resolvedTariff.effectiveStatus}
          financialYear={meter.resolvedTariff.dataset.financialYear}
          paymentConfig={meter.state.settings.paymentConfig}
          onSwitchDevice={meter.switchDevice}
          onToggleAppliance={meter.toggleAppliance}
          onSetAllAppliances={meter.setAllAppliances}
          onSwitchMode={meter.switchMode}
          onSetDemoSpeed={meter.setDemoSpeed}
          onTogglePause={meter.togglePause}
          onRequestReset={() => setResetDialogOpen(true)}
          onOpenPaymentModal={() => setPaymentModalOpen(true)}
          onRecordPayment={meter.recordSimulatedPayment}
        />
        {paymentModal}
        {resetDialog}
      </>
    );
  }

  return (
    <main>
      <SimHero
        title="Home dashboard"
        intro="Everything this home is using, what it costs, and how the bill adds up."
        mode={meter.mode}
        simTimeMs={meter.state.simTimeMs}
        isPaused={meter.state.isPaused}
        speedMultiplier={meter.state.speedMultiplier}
        noMeterConnected={
          meter.hardwareFeed.dataSourceMode === 'hardware_live' && !meter.hardwareFeed.lastPacket
        }
        activeDeviceId={meter.activeDeviceId}
        deviceList={meter.deviceList}
        onSwitchDevice={meter.switchDevice}
        onSwitchMode={meter.switchMode}
        onTogglePause={meter.togglePause}
        onSetDemoSpeed={meter.setDemoSpeed}
        onRequestReset={() => setResetDialogOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:py-10">
      {/* Primary Display 1 & Display 2 */}
      <MeterDisplays
        todayKwh={meter.effectiveTodayKwh}
        instantLoadW={meter.instantLoadW}
        cumulativeKwh={meter.effectiveCumulativeKwh}
        sanctionedLoadKw={meter.state.settings.billingOptions.sanctionedLoadKw}
        activeAppliancesCount={meter.activeAppliancesCount}
        totalAppliancesCount={meter.state.appliances.length}
        isPaused={meter.state.isPaused}
        todayCostInr={meter.todayCostInfo.todayTotalEnergyCostInr}
        todayPureUsageCostInr={meter.todayCostInfo.todayPureUsageCostInr}
        repricingDeltaInr={meter.todayCostInfo.repricingDeltaInr}
        dueCycleInr={meter.dueCycleInr}
        bill={meter.bill}
        tariffStatus={meter.resolvedTariff.effectiveStatus}
        tariffStatusLabel={meter.resolvedTariff.statusLabel}
        datasetVersion={meter.resolvedTariff.dataset.datasetVersion}
        financialYear={meter.resolvedTariff.dataset.financialYear}
        hardwareFeed={meter.hardwareFeed}
        onOpenTariffPanel={() => setActiveDrawer('tariff')}
        onOpenPaymentModal={() => setPaymentModalOpen(true)}
      />

      {/* Virtual Household Appliances Workspace */}
      <ApplianceGrid
        appliances={meter.state.appliances}
        marginalRatePerUnitInr={meter.bill.marginalRatePerUnitInr}
        disabled={meter.hardwareFeed.dataSourceMode === 'hardware_live'}
        onToggle={meter.toggleAppliance}
        onUpdateWatts={meter.updateApplianceWatts}
        onAddCustom={meter.addCustomAppliance}
        onRemoveCustom={meter.removeAppliance}
        onSetAll={meter.setAllAppliances}
      />

      {/* Bottom Billing Summary & Expandable Panel Triggers */}
      <BillingSummaryBar
        bill={meter.bill}
        projectedBill={meter.projection.projectedBill}
        projectedUnits={meter.projection.projectedUnits}
        cycleStartDateIst={meter.state.settings.billingCycleStartDateIst}
        cycleEndDateIst={meter.state.settings.billingCycleEndDateIst}
        remainingDays={meter.cycleDayStats.remainingDays}
        alerts={meter.alerts}
        activeDrawer={activeDrawer}
        onOpenDrawer={handleDrawerToggle}
      />

      </div>

      {/* In-Place Expandable Secondary Features Drawer */}
      <ExpandableDrawer
        activeTab={activeDrawer}
        onSelectTab={setActiveDrawer}
        onClose={() => setActiveDrawer(null)}
      >
        {activeDrawer === 'billing' && (
          <BillingArchiveTab
            bill={meter.bill}
            projectedBill={meter.projection.projectedBill}
            projectedUnits={meter.projection.projectedUnits}
            cycleStartDateIst={meter.state.settings.billingCycleStartDateIst}
            cycleEndDateIst={meter.state.settings.billingCycleEndDateIst}
            remainingDays={meter.cycleDayStats.remainingDays}
            elapsedDays={meter.cycleDayStats.elapsedDays}
            totalDays={meter.cycleDayStats.totalDays}
            sanctionedLoadKw={meter.state.settings.billingOptions.sanctionedLoadKw}
            reconciliation={meter.reconciliation}
            cycleHistory={meter.state.cycleHistory}
          />
        )}

        {activeDrawer === 'analytics' && (
          <Suspense
            fallback={
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500">
                Loading analytics charts...
              </div>
            }
          >
            <AnalyticsTab
              todayHourlyKwh={meter.state.todayHourlyKwh}
              todayKwh={meter.effectiveTodayKwh}
              currentDateIst={meter.state.currentDateIst}
              dailyHistory={meter.state.dailyHistory}
              cycleHistory={meter.state.cycleHistory}
              appliances={meter.state.appliances}
              bill={meter.bill}
              insights={meter.insights}
            />
          </Suspense>
        )}

        {activeDrawer === 'tariff' && (
          <TariffTab
            dataset={meter.resolvedTariff.dataset}
            effectiveStatus={meter.resolvedTariff.effectiveStatus}
            statusLabel={meter.resolvedTariff.statusLabel}
            verification={meter.verification}
            isVerifying={meter.isVerifyingTariff}
            settings={meter.state.settings}
            onTriggerVerification={meter.triggerTariffVerification}
            onUpdateSettings={meter.updateSettings}
          />
        )}

        {activeDrawer === 'budgets' && (
          <BudgetsTab
            todayKwh={meter.effectiveTodayKwh}
            todayCostInr={meter.todayCostInfo.todayTotalEnergyCostInr}
            bill={meter.bill}
            projectedBill={meter.projection.projectedBill}
            settings={meter.state.settings}
            alerts={meter.alerts}
            onUpdateSettings={meter.updateSettings}
          />
        )}

        {activeDrawer === 'reports' && (
          <ReportsTab
            context={{
              state: meter.state,
              bill: meter.bill,
              projectedBill: meter.projection.projectedBill,
              dataset: meter.resolvedTariff.dataset,
              tariffStatusLabel: meter.resolvedTariff.statusLabel,
            }}
          />
        )}

        {activeDrawer === 'iot' && (
          <IotReadinessTab
            hardwareFeed={meter.hardwareFeed}
            instantLoadW={meter.instantLoadW}
            cumulativeKwh={meter.effectiveCumulativeKwh}
            onSetDataSourceMode={meter.setDataSourceMode}
            onIngestPacket={meter.ingestHardwarePacket}
          />
        )}
      </ExpandableDrawer>

      {/* In-Place Settings Dialog */}
      <SettingsDialog
        open={settingsOpen}
        settings={meter.state.settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={meter.updateSettings}
      />

      {/* Live UPI / Bharat Connect Payment Modal */}
      {paymentModal}

      {/* Destructive Reset Confirmation Dialog */}
      {resetDialog}
    </main>
  );
}

export default App;

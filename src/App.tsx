import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsSitesPage } from './pages/ClientsSitesPage';
import { GuardsPage } from './pages/GuardsPage';
import { RosterPage } from './pages/RosterPage';
import { AttendancePage } from './pages/AttendancePage';
import { IncidentsPage } from './pages/IncidentsPage';
import { BillingPage } from './pages/BillingPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/clients-sites" element={<ClientsSitesPage />} />
          <Route path="/clients-sites/:id" element={<ClientsSitesPage />} />
          <Route path="/guards" element={<GuardsPage />} />
          <Route path="/guards/:id" element={<GuardsPage />} />
          <Route path="/roster" element={<RosterPage />} />
          <Route path="/attendance" element={<AttendancePage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/incidents/:id" element={<IncidentsPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/billing/:id" element={<BillingPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

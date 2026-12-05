import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { SiteSettingsProvider } from './contexts/SiteSettingsContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLayout } from './components/layouts/PublicLayout';
import { AdminLayout } from './components/layouts/AdminLayout';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/public/HomePage';
import { InventoryPage } from './pages/public/InventoryPage';
import { VehicleDetailPage } from './pages/public/VehicleDetailPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { FinancingPage } from './pages/public/FinancingPage';
import { TradeInPage } from './pages/public/TradeInPage';
import { InquiryPage } from './pages/public/InquiryPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminInventoryPage } from './pages/admin/AdminInventoryPage';
import { AdminVehicleFormPage } from './pages/admin/AdminVehicleFormPage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminCrmPage } from './pages/admin/AdminCrmPage';
import { AdminLeadsPage } from './pages/admin/AdminLeadsPage';
import { AdminTradeInPage } from './pages/admin/AdminTradeInPage';
import { AdminFinancingPage } from './pages/admin/AdminFinancingPage';
import { AdminDealsPage } from './pages/admin/AdminDealsPage';
import { AdminPublicationsPage } from './pages/admin/AdminPublicationsPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminContactSettingsPage } from './pages/admin/AdminContactSettingsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SiteSettingsProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Customer Website (Obsidian Dark Luxury) */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/inventory/:id" element={<VehicleDetailPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/financing" element={<FinancingPage />} />
                <Route path="/trade-in" element={<TradeInPage />} />
                <Route path="/inquiry" element={<InquiryPage />} />
                <Route path="/account" element={<Navigate to="/" replace />} />
              </Route>

              {/* Admin/Staff Authentication Route */}
              <Route path="/login" element={<Navigate to="/admin/login" replace />} />
              <Route path="/admin/login" element={<LoginPage />} />

              {/* Secure Admin & Staff Management Portal (Clean Light Workspace) */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="inventory" element={<AdminInventoryPage />} />
                <Route path="vehicles/new" element={<AdminVehicleFormPage />} />
                <Route path="vehicles/:id/edit" element={<AdminVehicleFormPage />} />
                <Route path="customers" element={<AdminCustomersPage />} />
                <Route path="crm" element={<AdminCrmPage />} />
                <Route path="leads" element={<AdminLeadsPage />} />
                <Route path="trade-in" element={<AdminTradeInPage />} />
                <Route path="financing" element={<AdminFinancingPage />} />
                <Route path="deals" element={<AdminDealsPage />} />
                <Route path="publications" element={<AdminPublicationsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="contact-settings" element={<AdminContactSettingsPage />} />
                <Route path="users" element={<AdminUsersPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </SiteSettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

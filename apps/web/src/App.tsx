import { lazy, Suspense, type ComponentType } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { LoadingState } from "@/components/common";
import { FixTraceProvider } from "@/lib/store";
import { DashboardPage } from "@/pages/Dashboard";

/** Route-level code splitting for named page exports. */
function page<K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => loader().then((m) => ({ default: m[name] })));
}

const AssetsPage = page(() => import("@/pages/Assets"), "AssetsPage");
const PassportPage = page(() => import("@/pages/Passport"), "PassportPage");
const MaintenancePage = page(() => import("@/pages/Maintenance"), "MaintenancePage");
const DiagnosticsPage = page(() => import("@/pages/Diagnostics"), "DiagnosticsPage");
const GatewayPage = page(() => import("@/pages/Gateway"), "GatewayPage");
const TransfersPage = page(() => import("@/pages/Transfers"), "TransfersPage");
const TeamPage = page(() => import("@/pages/Team"), "TeamPage");
const SettingsPage = page(() => import("@/pages/Settings"), "SettingsPage");
const VerifyPage = page(() => import("@/pages/Verify"), "VerifyPage");
const NotFoundPage = page(() => import("@/pages/NotFound"), "NotFoundPage");

export default function App() {
  return (
    <FixTraceProvider>
      <BrowserRouter>
        <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="/verify/:id" element={<VerifyPage />} />
            <Route element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="assets" element={<AssetsPage />} />
              <Route path="assets/:id" element={<PassportPage />} />
              <Route path="maintenance" element={<MaintenancePage />} />
              <Route path="diagnostics" element={<DiagnosticsPage />} />
              <Route path="gateway" element={<GatewayPage />} />
              <Route path="transfers" element={<TransfersPage />} />
              <Route path="team" element={<TeamPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="bottom-right" richColors closeButton />
    </FixTraceProvider>
  );
}

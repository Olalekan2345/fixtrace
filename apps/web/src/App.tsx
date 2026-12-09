import { lazy, type ComponentType } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AppLayout, PublicLayout } from "@/components/Layout";
import { EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { AppProvider } from "@/lib/app";
import { LandingLayout } from "@/components/landing/LandingLayout";
import { LandingPage } from "@/pages/Landing";

function page<K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => loader().then((m) => ({ default: m[name] })));
}

const DashboardPage = page(() => import("@/pages/Dashboard"), "DashboardPage");
const AssetsPage = page(() => import("@/pages/Assets"), "AssetsPage");
const RegisterAssetPage = page(() => import("@/pages/RegisterAsset"), "RegisterAssetPage");
const AssetDetailPage = page(() => import("@/pages/AssetDetail"), "AssetDetailPage");
const WorkQueuePage = page(() => import("@/pages/WorkQueue"), "WorkQueuePage");
const ImportPage = page(() => import("@/pages/Import"), "ImportPage");
const VerifyPage = page(() => import("@/pages/Verify"), "VerifyPage");
const SettingsPage = page(() => import("@/pages/Settings"), "SettingsPage");
const HelpPage = page(() => import("@/pages/Help"), "HelpPage");
const CreditsPage = page(() => import("@/pages/Credits"), "CreditsPage");

function NotFound() {
  return (
    <EmptyState
      title="Page not found"
      action={
        <Button asChild variant="outline">
          <Link to="/">Go home</Link>
        </Button>
      }
    />
  );
}

export default function App({ rpcFetch }: { rpcFetch?: typeof fetch }) {
  return (
    <AppProvider rpcFetch={rpcFetch}>
      <BrowserRouter>
        <Routes>
          <Route element={<LandingLayout />}>
            <Route index element={<LandingPage />} />
            <Route path="credits" element={<CreditsPage />} />
          </Route>
          <Route element={<PublicLayout />}>
            <Route path="verify" element={<VerifyPage />} />
            <Route path="verify/:id" element={<VerifyPage />} />
            <Route path="help" element={<HelpPage />} />
          </Route>
          <Route path="app" element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="assets" element={<AssetsPage />} />
            <Route path="assets/new" element={<RegisterAssetPage />} />
            <Route path="assets/:id" element={<AssetDetailPage />} />
            <Route path="work" element={<WorkQueuePage />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route element={<PublicLayout />}>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AccuracyDashboardPage } from "./pages/AccuracyDashboardPage";
import { ApprovalsPage } from "./pages/ApprovalsPage";
import { AuditLogPage } from "./pages/AuditLogPage";
import { CaseDetailPage } from "./pages/CaseDetailPage";
import { ClientPoliciesPage } from "./pages/ClientPoliciesPage";
import { ClientPortalPage } from "./pages/ClientPortalPage";
import { ConnectorsPage } from "./pages/ConnectorsPage";
import { LoginPage } from "./pages/LoginPage";
import { MspOverviewPage } from "./pages/MspOverviewPage";
import { QueuePage } from "./pages/QueuePage";
import { ReportEditorPage } from "./pages/ReportEditorPage";

function ProtectedRoute({
  children,
  mspOnly = false,
}: {
  children: React.ReactNode;
  mspOnly?: boolean;
}) {
  const { user, isMsp } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (mspOnly && !isMsp) return <Navigate to="/portal" replace />;
  return <Layout>{children}</Layout>;
}

function HomeRedirect() {
  const { user, isMsp } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return isMsp ? (
    <Layout>
      <MspOverviewPage />
    </Layout>
  ) : (
    <Navigate to="/portal" replace />
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/overview" element={<Navigate to="/" replace />} />
            <Route
              path="/queue"
              element={
                <ProtectedRoute>
                  <QueuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cases/:caseId"
              element={
                <ProtectedRoute>
                  <CaseDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/approvals"
              element={
                <ProtectedRoute mspOnly>
                  <ApprovalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/policies"
              element={
                <ProtectedRoute mspOnly>
                  <ClientPoliciesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute>
                  <ReportEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal"
              element={
                <ProtectedRoute>
                  <ClientPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/audit"
              element={
                <ProtectedRoute>
                  <AuditLogPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accuracy"
              element={
                <ProtectedRoute mspOnly>
                  <AccuracyDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/connectors"
              element={
                <ProtectedRoute mspOnly>
                  <ConnectorsPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

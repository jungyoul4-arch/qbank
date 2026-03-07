import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { useAuthStore } from "./stores/authStore";
import AppShell from "./components/layout/AppShell";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import NotFoundPage from "./pages/NotFoundPage";
import WorkbookListPage from "./pages/admin/WorkbookListPage";
import WorkbookFormPage from "./pages/admin/WorkbookFormPage";
import UnitManagePage from "./pages/admin/UnitManagePage";
import QuestionListPage from "./pages/admin/QuestionListPage";
import QuestionFormPage from "./pages/admin/QuestionFormPage";
import QuestionBulkUploadPage from "./pages/admin/QuestionBulkUploadPage";
import ExamAutoPage from "./pages/ExamAutoPage";
import ExamManualPage from "./pages/ExamManualPage";
import WorksheetListPage from "./pages/WorksheetListPage";
import WorksheetEditorPage from "./pages/WorksheetEditorPage";

function AuthGuard({ children }: { children: React.ReactNode }) {
  const teacher = useAuthStore((s) => s.teacher);
  const isLoading = useAuthStore((s) => s.isLoading);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!teacher) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function GuestGuard({ children }: { children: React.ReactNode }) {
  const teacher = useAuthStore((s) => s.teacher);
  const isLoading = useAuthStore((s) => s.isLoading);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (teacher) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  const loadUser = useAuthStore((s) => s.loadUser);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestGuard>
              <LoginPage />
            </GuestGuard>
          }
        />

        <Route
          element={
            <AuthGuard>
              <AppShell />
            </AuthGuard>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="exam/auto" element={<ExamAutoPage />} />
          <Route path="exam/manual" element={<ExamManualPage />} />
          <Route path="worksheets" element={<WorksheetListPage />} />
          <Route path="worksheet/edit/:id" element={<WorksheetEditorPage />} />
          <Route path="admin/workbooks" element={<WorkbookListPage />} />
          <Route path="admin/workbooks/new" element={<WorkbookFormPage />} />
          <Route path="admin/workbooks/:id/edit" element={<WorkbookFormPage />} />
          <Route path="admin/questions" element={<QuestionListPage />} />
          <Route path="admin/questions/new" element={<QuestionFormPage />} />
          <Route path="admin/questions/:id/edit" element={<QuestionFormPage />} />
          <Route path="admin/questions/bulk" element={<QuestionBulkUploadPage />} />
          <Route path="admin/units" element={<UnitManagePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

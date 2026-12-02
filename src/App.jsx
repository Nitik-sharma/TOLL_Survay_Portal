import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import CEOPendingFinalApproval from "./pages/CEOPendingFinalApproval";
import Login from "./pages/Login";
import MySurveys from "./pages/MySurveys";
import DashboardHome from "./pages/DashboardHome";
import PlaceholderPage from "./pages/PlaceholderPage";
import CEOEmployeeApprovals from "./pages/CEOEmployeeApprovals";
import OperationHeadPendingSurveys from "./pages/OperationHeadPendingSurveys";
import DashboardLayout from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminEmployeeManagement from "./pages/AdminEmployeeManagement";
import NewSurvey from "./pages/NewSurvey";
import ApprovedSurveys from "./pages/ApprovedSurveys";
import RejectedSurveys from "./pages/RejectedSurveys";
import Profile from "./pages/Profile";

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<DashboardHome />} />
          <Route path="new-survey" element={<NewSurvey />} />
          <Route path="my-surveys" element={<MySurveys />} />
          <Route path="pending-final" element={<CEOPendingFinalApproval />} />
          <Route path="pending" element={<OperationHeadPendingSurveys />} />
          <Route path="employee-approvals" element={<CEOEmployeeApprovals />} />
          <Route path="employees" element={<AdminEmployeeManagement />} />
          <Route path="approved" element={<ApprovedSurveys />} />
          <Route path="rejected" element={<RejectedSurveys />} />

          {/* User Profile */}
          <Route path="profile" element={<Profile />} />

          <Route path=":page" element={<PlaceholderPage />} />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

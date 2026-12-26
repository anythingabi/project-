import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import Home from './pages/Home.jsx';
import {
  AuthCallback,
  ForgotPassword,
  PaymentCallback,
  ResetPassword,
  SignIn,
  SignUp,
} from './pages/AuthPages.jsx';
import Splash from './components/Splash.jsx';
import { RequireAdmin, RequireAuth } from './auth/RequireAuth.jsx';
import { AdminLayout, StudentLayout } from './components/AppShell.jsx';
import Receipt from './components/Receipt.jsx';

import StudentOverview from './pages/student/Overview.jsx';
import StudentProfile from './pages/student/Profile.jsx';
import StudentWallet from './pages/student/Wallet.jsx';
import StudentFees from './pages/student/Fees.jsx';
import StudentCourses from './pages/student/Courses.jsx';
import StudentResults from './pages/student/Results.jsx';
import StudentPayments from './pages/student/Payments.jsx';
import StudentNotifications from './pages/student/Notifications.jsx';
import StudentCalendar from './pages/student/Calendar.jsx';
import StudentSupport from './pages/student/Support.jsx';
import StudentSettings from './pages/student/Settings.jsx';

import AdminOverview from './pages/admin/AdminOverview.jsx';
import StudentsAdmin from './pages/admin/StudentsAdmin.jsx';
import {
  AnnouncementsAdmin,
  CoursesAdmin,
  DepartmentsAdmin,
  FacultiesAdmin,
  FeesAdmin,
  ProgrammesAdmin,
} from './pages/admin/CatalogAdmin.jsx';
import SessionsAdmin from './pages/admin/SessionsAdmin.jsx';
import PaymentsAdmin from './pages/admin/PaymentsAdmin.jsx';
import WalletsAdmin from './pages/admin/WalletsAdmin.jsx';
import ResultsAdmin from './pages/admin/ResultsAdmin.jsx';
import NotificationsAdmin from './pages/admin/NotificationsAdmin.jsx';
import ReportsAdmin from './pages/admin/ReportsAdmin.jsx';

function StudentReceipt() {
  const { paymentId } = useParams();
  return <Receipt paymentId={paymentId} backTo="/dashboard/payments" />;
}

function AdminReceipt() {
  const { paymentId } = useParams();
  return <Receipt paymentId={paymentId} backTo="/admin/payments" />;
}

export default function App() {
  return (
    <>
    <Splash />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      <Route
        path="/payment/callback"
        element={
          <RequireAuth>
            <PaymentCallback />
          </RequireAuth>
        }
      />

      <Route
        path="/dashboard"
        element={
          <RequireAuth>
            <StudentLayout />
          </RequireAuth>
        }
      >
        <Route index element={<StudentOverview />} />
        <Route path="profile" element={<StudentProfile />} />
        <Route path="wallet" element={<StudentWallet />} />
        <Route path="fees" element={<StudentFees />} />
        <Route path="courses" element={<StudentCourses />} />
        <Route path="results" element={<StudentResults />} />
        <Route path="payments" element={<StudentPayments />} />
        <Route path="payments/:paymentId" element={<StudentReceipt />} />
        <Route path="notifications" element={<StudentNotifications />} />
        <Route path="calendar" element={<StudentCalendar />} />
        <Route path="support" element={<StudentSupport />} />
        <Route path="settings" element={<StudentSettings />} />
      </Route>

      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminLayout />
          </RequireAdmin>
        }
      >
        <Route index element={<AdminOverview />} />
        <Route path="students" element={<StudentsAdmin />} />
        <Route path="faculties" element={<FacultiesAdmin />} />
        <Route path="departments" element={<DepartmentsAdmin />} />
        <Route path="programmes" element={<ProgrammesAdmin />} />
        <Route path="courses" element={<CoursesAdmin />} />
        <Route path="sessions" element={<SessionsAdmin />} />
        <Route path="fees" element={<FeesAdmin />} />
        <Route path="payments" element={<PaymentsAdmin />} />
        <Route path="payments/:paymentId" element={<AdminReceipt />} />
        <Route path="wallets" element={<WalletsAdmin />} />
        <Route path="results" element={<ResultsAdmin />} />
        <Route path="announcements" element={<AnnouncementsAdmin />} />
        <Route path="notifications" element={<NotificationsAdmin />} />
        <Route path="reports" element={<ReportsAdmin />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}

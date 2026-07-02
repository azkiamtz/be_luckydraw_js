import { Center, Loader } from '@mantine/core';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import AssetsPage from './pages/AssetsPage';
import PrizesPage from './pages/PrizesPage';
import VouchersPage from './pages/VouchersPage';
import ContactsPage from './pages/ContactsPage';
import VoucherLogsPage from './pages/VoucherLogsPage';
import TelegramUsersPage from './pages/TelegramUsersPage';
import DevPage from './pages/DevPage';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Center h="100vh">
        <Loader color="white" />
      </Center>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/vouchers" element={<VouchersPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/assets" element={<AssetsPage />} />
        <Route path="/prizes" element={<PrizesPage />} />
        <Route path="/voucher-logs" element={<VoucherLogsPage />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/telegram-users" element={<TelegramUsersPage />} />
        <Route path="/dev" element={<DevPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

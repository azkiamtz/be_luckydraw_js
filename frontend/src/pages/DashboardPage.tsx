import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Code,
  Group,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconGift, IconTicket, IconCircleCheck, IconClockX } from '@tabler/icons-react';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { RichTextField } from '../components/RichTextField';
import { notifyError, notifySuccess } from '../lib/notify';

interface Stats {
  prize: number;
  activeVoucher: number;
  completedVoucher: number;
  expiredVoucher: number;
  contacts: number;
}

interface Settings {
  backend_domain: string;
  terms: string;
  telegram_verification_key: string | null;
  zonk_text: string;
  zonk_enabled: boolean;
}

function StatCard({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: string }) {
  return (
    <Card className="lucky-card" radius="md" p="lg">
      <Group justify="space-between">
        <div>
          <Text size="sm" c="dimmed">
            {label}
          </Text>
          <Text fw={700} fz={28} c="white">
            {value}
          </Text>
        </div>
        <div style={{ color }}>{icon}</div>
      </Group>
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const isDev = !!user?.roles.includes('dev');
  const queryClient = useQueryClient();
  const statsQuery = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => (await api.get<Stats>('/admin-api/dashboard/stats')).data,
  });
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<Settings>('/admin-api/settings')).data,
  });

  const [backendDomain, setBackendDomain] = useState('');
  const [terms, setTerms] = useState('');
  const [zonkText, setZonkText] = useState('');
  const [zonkEnabled, setZonkEnabled] = useState(false);

  useEffect(() => {
    if (settingsQuery.data) {
      setBackendDomain(settingsQuery.data.backend_domain);
      setTerms(settingsQuery.data.terms);
      setZonkText(settingsQuery.data.zonk_text ?? '');
      setZonkEnabled(Boolean(settingsQuery.data.zonk_enabled));
    }
  }, [settingsQuery.data]);

  const saveSettings = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        backend_domain: backendDomain,
        terms,
      };
      // Only role `dev` may send the feature toggle
      if (isDev) {
        payload.zonk_enabled = zonkEnabled;
      }
      // Text only saved when feature is ON
      if (zonkEnabled) {
        payload.zonk_text = zonkText;
      }
      return (await api.post('/admin-api/settings', payload)).data;
    },
    onSuccess: () => {
      notifySuccess('Pengaturan berhasil disimpan!');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (e) => notifyError(e),
  });

  const stats = statsQuery.data;
  const key = settingsQuery.data?.telegram_verification_key;

  return (
    <Stack>
      <Title order={3} c="white">
        Dashboard
      </Title>

      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <StatCard label="Total Hadiah" value={stats?.prize ?? 0} color="#60a5fa" icon={<IconGift size={40} />} />
        <StatCard label="Voucher Aktif" value={stats?.activeVoucher ?? 0} color="#4ade80" icon={<IconTicket size={40} />} />
        <StatCard label="Voucher Selesai" value={stats?.completedVoucher ?? 0} color="#c084fc" icon={<IconCircleCheck size={40} />} />
        <StatCard label="Voucher Kedaluwarsa" value={stats?.expiredVoucher ?? 0} color="#f87171" icon={<IconClockX size={40} />} />
      </SimpleGrid>

      <Card className="lucky-card" radius="md" p="lg">
        <Stack>
          <Title order={4} c="white">
            Pengaturan Aplikasi
          </Title>
          <TextInput
            label="Backend Domain"
            value={backendDomain}
            onChange={(e) => setBackendDomain(e.currentTarget.value)}
            withAsterisk
          />
          <div>
            <Text size="sm" fw={500} mb={4}>
              Syarat dan Ketentuan
            </Text>
            <Text size="xs" c="dimmed" mb={6}>
              Isi - Jika kosong, maka syarat & ketentuan tidak akan ditampilkan.
            </Text>
            <RichTextField value={terms} onChange={setTerms} />
          </div>

          {isDev && (
            <Switch
              label="Aktifkan Fitur Zonk"
              description="Hanya role dev yang dapat mengubah pengaturan ini. Jika nonaktif, kolom zonk di Hadiah disembunyikan."
              checked={zonkEnabled}
              onChange={(e) => setZonkEnabled(e.currentTarget.checked)}
            />
          )}

          {zonkEnabled && (
            <TextInput
              label="Teks Zonk"
              description={`Teks yang ditampilkan di APK saat hadiah yang menang ditandai sebagai Zonk. (${zonkText.length}/100)`}
              value={zonkText}
              onChange={(e) => setZonkText(e.currentTarget.value.slice(0, 100))}
              maxLength={100}
              placeholder="[ ZonK ] - Deposit lagi Yuk Agar Dapat Voucher Baru"
            />
          )}

          <div>
            <Text size="sm" fw={500} mb={4}>
              Telegram Verification Key
            </Text>
            {key ? (
              <Alert color="green" variant="light">
                <Code fz="lg">{key}</Code>
                <Text size="xs" mt={6}>
                  Note: Jika ingin generate key baru atau ada masalah, silakan hubungi Customer Service.
                </Text>
              </Alert>
            ) : (
              <Alert color="yellow" variant="light">
                Verification key belum tersedia. Untuk generate verification key, silakan hubungi Customer Service.
              </Alert>
            )}
          </div>

          <Group justify="flex-end">
            <Button onClick={() => saveSettings.mutate()} loading={saveSettings.isPending}>
              Simpan Pengaturan
            </Button>
          </Group>
        </Stack>
      </Card>
    </Stack>
  );
}

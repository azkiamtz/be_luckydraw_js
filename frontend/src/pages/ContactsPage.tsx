import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Group,
  Modal,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconDownload, IconFileText, IconTrash } from '@tabler/icons-react';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess, notifyWarning } from '../lib/notify';

interface Contact {
  id: number;
  name: string;
  phone: string;
  ip_address: string;
  created_at: string;
}

interface ContactLog {
  id: number;
  email: string | null;
  method: string;
  status: string;
  exported_at: string | null;
  export_message: string | null;
}

interface TgUser {
  id: number;
  chat_id: string;
  display_name: string;
}

const PER_PAGE = 15;
const logColor: Record<string, string> = { Process: 'blue', Success: 'green', Failed: 'red' };

function toYmd(d: Date | null): string | undefined {
  return d ? d.toISOString().slice(0, 10) : undefined;
}

function defaultRange(): [Date, Date] {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return [from, now];
}

export default function ContactsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [[from, to], setRange] = useState<[Date | null, Date | null]>(defaultRange());
  const [exportOpen, setExportOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);
  const [method, setMethod] = useState<'email' | 'telegram'>('email');
  const [email, setEmail] = useState('');
  const [telegramUserId, setTelegramUserId] = useState<string | null>(null);

  const query = useResourceList<Contact>('contacts', '/admin-api/contacts', {
    page,
    perPage: PER_PAGE,
    search,
    from: toYmd(from),
    to: toYmd(to),
  });
  const countQuery = useQuery({
    queryKey: ['contacts-count'],
    queryFn: async () => (await api.get<{ total: number }>('/admin-api/contacts/count')).data,
  });
  const tgQuery = useQuery({
    queryKey: ['contacts-tg-users'],
    queryFn: async () =>
      (await api.get<{ data: TgUser[] }>('/admin-api/telegram-users', { params: { is_active: '1', perPage: 200 } })).data.data,
    enabled: exportOpen,
  });
  const logsQuery = useQuery({
    queryKey: ['contact-logs', toYmd(from), toYmd(to)],
    queryFn: async () =>
      (await api.get<{ data: ContactLog[] }>('/admin-api/contacts/logs', { params: { from: toYmd(from), to: toYmd(to) } })).data.data,
    enabled: logsOpen,
  });

  const doExport = useMutation({
    mutationFn: async () =>
      (
        await api.post('/admin-api/contacts/export', {
          method,
          email: method === 'email' ? email : undefined,
          telegram_user_id: method === 'telegram' && telegramUserId ? Number(telegramUserId) : undefined,
          filters: { from: toYmd(from), to: toYmd(to), search },
        })
      ).data,
    onSuccess: (data: { message: string }) => {
      notifySuccess(data.message, 'Export sedang diproses');
      setExportOpen(false);
    },
    onError: (e) => notifyError(e, 'Gagal melakukan ekspor'),
  });

  const cancelLog = useMutation({
    mutationFn: async (id: number) => (await api.post(`/admin-api/contacts/logs/${id}/cancel`)).data,
    onSuccess: () => {
      notifyWarning('Proses export telah dibatalkan.', 'Export dibatalkan');
      queryClient.invalidateQueries({ queryKey: ['contact-logs'] });
    },
    onError: (e) => notifyError(e),
  });

  // Dev-only truncate operations
  const truncateContacts = useMutation({
    mutationFn: async () => (await api.post('/admin-api/dev/truncate/contacts')).data,
    onSuccess: (data: { message: string }) => {
      notifySuccess(data.message, 'Truncate');
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['contacts-count'] });
    },
    onError: (e) => notifyError(e),
  });

  const truncateLogs = useMutation({
    mutationFn: async () => (await api.post('/admin-api/dev/truncate/contact-logs')).data,
    onSuccess: (data: { message: string }) => {
      notifySuccess(data.message, 'Truncate');
      queryClient.invalidateQueries({ queryKey: ['contact-logs'] });
    },
    onError: (e) => notifyError(e),
  });

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Kontak
        </Title>
        <Group>
          {can('contact.export') && (
            <Button leftSection={<IconDownload size={13} />} className='px-2 py-1 bg-green-500 text-white hover:bg-green-600 rounded-sm' color="green" onClick={() => setExportOpen(true)}>
              Export
            </Button>
          )}
          <Button leftSection={<IconFileText size={13} />} className='px-2 py-1 rounded-sm' onClick={() => setLogsOpen(true)}>
            Log Export
          </Button>
          {can('dev.access') && (
            <Button
              leftSection={<IconTrash size={13} />}
              color="red"
              variant="light"
              onClick={() => {
                if (confirm('Hapus SEMUA data kontak? Tindakan ini tidak bisa dibatalkan.')) {
                  truncateContacts.mutate();
                }
              }}
              loading={truncateContacts.isPending}
            >
              Truncate Kontak
            </Button>
          )}
        </Group>
      </Group>

      <Card className="lucky-card" radius="md" p="md" w={240}>
        <Text size="sm" c="dimmed">
          Total Contacts
        </Text>
        <Text fw={700} fz={26} c="white">
          {countQuery.data?.total ?? 0}
        </Text>
      </Card>

      <Group>
        <TextInput
          placeholder="Cari nama / IP..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.currentTarget.value);
          }}
        />
        <DatePickerInput
          type="range"
          value={[from, to]}
          onChange={(v) => {
            setPage(1);
            setRange(v as [Date | null, Date | null]);
          }}
          w={280}
        />
      </Group>

      <DataTable<Contact>
        withTableBorder
        borderRadius="sm"
        minHeight={(query.data?.data?.length ?? 0) === 0 ? 160 : undefined}
        noRecordsText="Belum ada data"
        fetching={query.isFetching}
        records={query.data?.data ?? []}
        totalRecords={query.data?.total ?? 0}
        recordsPerPage={PER_PAGE}
        page={page}
        onPageChange={setPage}
        columns={[
          {
            accessor: 'created_at',
            title: 'Tanggal Ditambah',
            render: (r) => new Date(r.created_at).toLocaleString(),
          },
          { accessor: 'name', title: 'Nama Kontak' },
          { accessor: 'phone', title: 'Nomor Kontak' },
          { accessor: 'ip_address', title: 'IP Address' },
        ]}
      />

      {/* Export modal */}
      <Modal opened={exportOpen} onClose={() => setExportOpen(false)} title="Export Kontak" size="md"
        classNames={{
          header: 'bg-black/90',
          title: 'text-white',
          close: 'text-white',
          body: 'py-3 text-sm font-normal',
        }}
      >
        <Stack>
          <Text size="sm" c="dimmed">
            Pilih metode pengiriman export
          </Text>
          <Select
            label="Metode Pengiriman"
            data={[
              { value: 'email', label: 'Email' },
              { value: 'telegram', label: 'Telegram' },
            ]}
            value={method}
            onChange={(v) => {
              setMethod((v as 'email' | 'telegram') ?? 'email');
              setEmail('');
              setTelegramUserId(null);
            }}
          />
          {method === 'email' ? (
            <TextInput
              label="Email Penerima"
              withAsterisk
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
          ) : (
            <Select
              label="Telegram User"
              placeholder="Pilih user yang sudah verified"
              description="User harus verify via bot terlebih dahulu"
              withAsterisk
              searchable
              data={(tgQuery.data ?? []).map((u) => ({
                value: String(u.id),
                label: `${u.display_name} (ID: ${u.chat_id})`,
              }))}
              value={telegramUserId}
              onChange={setTelegramUserId}
            />
          )}
          <Group justify="flex-end">
            <Button
              onClick={() => doExport.mutate()}
              loading={doExport.isPending}
              disabled={method === 'email' ? !email : !telegramUserId}
            >
              Export
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Logs modal */}
      <Modal opened={logsOpen} onClose={() => setLogsOpen(false)} title="Log Export Contact" size="lg"
        classNames={{
          header: 'bg-black/90',
          title: 'text-white',
          close: 'text-white',
          body: 'py-3 text-sm font-normal',
        }}
      >
        {can('dev.access') && (
          <Group justify="flex-end" mb="sm">
            <Button
              size="xs"
              color="red"
              variant="light"
              leftSection={<IconTrash size={13} />}
              onClick={() => {
                if (confirm('Hapus SEMUA log export kontak? Tindakan ini tidak bisa dibatalkan.')) {
                  truncateLogs.mutate();
                }
              }}
              loading={truncateLogs.isPending}
            >
              Truncate Log Export
            </Button>
          </Group>
        )}
        <DataTable<ContactLog>
          withTableBorder
          borderRadius="sm"
          minHeight={(logsQuery.data?.length ?? 0) === 0 ? 140 : undefined}
          noRecordsText="Belum ada log export"
          fetching={logsQuery.isFetching}
          records={logsQuery.data ?? []}
          columns={[
            {
              accessor: 'exported_at',
              title: 'Tanggal',
              render: (r) => (r.exported_at ? new Date(r.exported_at).toLocaleString() : '-'),
            },
            { accessor: 'email', title: 'Penerima' },
            { accessor: 'method', title: 'Metode' },
            {
              accessor: 'status',
              title: 'Status',
              render: (r) => <Badge color={logColor[r.status] ?? 'gray'}>{r.status}</Badge>,
            },
            { accessor: 'export_message', title: 'Pesan', ellipsis: true, width: 260 },
            {
              accessor: 'actions',
              title: '',
              render: (r) =>
                r.status === 'Process' ? (
                  <Button size="xs" className='px-2 py-1 bg-red-500 text-white hover:bg-red-600 rounded-sm' color="red" onClick={() => cancelLog.mutate(r.id)}>
                    Batalkan
                  </Button>
                ) : null,
            },
          ]}
        />
      </Modal>
    </Stack>
  );
}

import { useState } from 'react';
import { Badge, Button, Group, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconCheck, IconTrash, IconX } from '@tabler/icons-react';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess } from '../lib/notify';

interface TgUser {
  id: number;
  chat_id: string;
  display_name: string;
  username: string | null;
  is_active: boolean;
  verified_at: string | null;
}

const PER_PAGE = 15;

export default function TelegramUsersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [isActive, setIsActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<TgUser[]>([]);

  const query = useResourceList<TgUser>('telegram-users', '/admin-api/telegram-users', {
    page,
    perPage: PER_PAGE,
    search,
    is_active: isActive ?? undefined,
  });

  const { can } = useAuth();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['telegram-users'] });

  const truncate = useMutation({
    mutationFn: async () => (await api.post('/admin-api/dev/truncate/telegram-users')).data,
    onSuccess: (data: { message: string }) => {
      notifySuccess(data.message, 'Truncate');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const toggle = useMutation({
    mutationFn: async (id: number) => (await api.post(`/admin-api/telegram-users/${id}/toggle`)).data,
    onSuccess: () => {
      notifySuccess('Status diperbarui');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const bulk = useMutation({
    mutationFn: async (activate: boolean) =>
      (
        await api.post(`/admin-api/telegram-users/${activate ? 'bulk-activate' : 'bulk-deactivate'}`, {
          ids: selected.map((s) => s.id),
        })
      ).data,
    onSuccess: () => {
      notifySuccess('Status diperbarui');
      setSelected([]);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Telegram Users
        </Title>
        {can('dev.access') && (
          <Button
            color="red"
            variant="light"
            leftSection={<IconTrash size={14} />}
            onClick={() => {
              if (confirm('Hapus SEMUA telegram users? Tindakan ini tidak bisa dibatalkan.')) {
                truncate.mutate();
              }
            }}
            loading={truncate.isPending}
          >
            Truncate
          </Button>
        )}
      </Group>

      <Group justify="space-between">
        <Group>
          <TextInput
            placeholder="Cari..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.currentTarget.value);
            }}
          />
          <Select
            placeholder="Status"
            clearable
            data={[
              { value: '1', label: 'Active' },
              { value: '0', label: 'Inactive' },
            ]}
            value={isActive}
            onChange={(v) => {
              setPage(1);
              setIsActive(v);
            }}
          />
        </Group>
        {selected.length > 0 && (
          <Group>
            <Button size="xs" color="green" onClick={() => bulk.mutate(true)}>
              Activate ({selected.length})
            </Button>
            <Button size="xs" color="red" onClick={() => bulk.mutate(false)}>
              Deactivate ({selected.length})
            </Button>
          </Group>
        )}
      </Group>

      <DataTable<TgUser>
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
        selectedRecords={selected}
        onSelectedRecordsChange={setSelected}
        columns={[
          { accessor: 'chat_id', title: 'Chat ID' },
          { accessor: 'display_name', title: 'Nama' },
          {
            accessor: 'username',
            title: 'Username',
            render: (r) => (r.username ? `@${r.username}` : '-'),
          },
          {
            accessor: 'is_active',
            title: 'Aktif',
            render: (r) =>
              r.is_active ? (
                <Badge color="green" leftSection={<IconCheck size={12} />}>
                  Active
                </Badge>
              ) : (
                <Badge color="red" leftSection={<IconX size={12} />}>
                  Inactive
                </Badge>
              ),
          },
          {
            accessor: 'verified_at',
            title: 'Verified',
            render: (r) => (r.verified_at ? new Date(r.verified_at).toLocaleString() : '-'),
          },
          {
            accessor: 'actions',
            title: 'Aksi',
            textAlign: 'right',
            render: (r) => (
              <Button
                size="xs"
                className='px-2 py-1 bg-red-500 text-white hover:bg-red-600 rounded-sm'
                color={r.is_active ? 'red' : 'green'}
                onClick={() => toggle.mutate(r.id)}
              >
                {r.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            ),
          },
        ]}
      />
    </Stack>
  );
}

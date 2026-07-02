import { useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Modal,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconCheck, IconPencil, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess } from '../lib/notify';

interface Voucher {
  id: number;
  code: string;
  username: string;
  prize_id: number;
  prize: { id: number; name: string } | null;
  status: 'Active' | 'Completed' | 'Expired';
  is_claimed: boolean;
  expired_at: string;
  description: string;
}

interface VoucherMeta {
  prizes: { id: number; name: string }[];
  generatedCode: string;
}

interface RepeaterItem {
  code: string;
  prize_id: string | null;
  username: string;
  expired_at: Date | null;
  description: string;
}

const PER_PAGE = 15;
const statusColor: Record<string, string> = { Active: 'gray', Completed: 'green', Expired: 'red' };

function tomorrow(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}

export default function VouchersPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [isClaimed, setIsClaimed] = useState<string | null>(null);
  const [prizeFilter, setPrizeFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Voucher[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Voucher | null>(null);
  const [items, setItems] = useState<RepeaterItem[]>([]);
  const [editForm, setEditForm] = useState<Voucher | null>(null);

  const query = useResourceList<Voucher>('vouchers', '/admin-api/vouchers', {
    page,
    perPage: PER_PAGE,
    search,
    status: status ?? undefined,
    is_claimed: isClaimed ?? undefined,
    prize_id: prizeFilter ?? undefined,
  });
  const metaQuery = useQuery({
    queryKey: ['vouchers-meta'],
    queryFn: async () => (await api.get<VoucherMeta>('/admin-api/vouchers/meta')).data,
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['vouchers'] });
  const prizeOptions = (metaQuery.data?.prizes ?? []).map((p) => ({ value: String(p.id), label: p.name }));

  const fetchCode = async (): Promise<string> => {
    try {
      return (await api.get<{ code: string }>('/admin-api/vouchers/generate-code')).data.code;
    } catch {
      return '';
    }
  };

  const openCreate = async () => {
    setEditing(null);
    const code = await fetchCode();
    setItems([{ code, prize_id: null, username: '', expired_at: tomorrow(), description: '' }]);
    setModalOpen(true);
  };

  const openEdit = (v: Voucher) => {
    setEditing(v);
    setEditForm({ ...v });
    setModalOpen(true);
  };

  const addItem = async () => {
    const code = await fetchCode();
    setItems((prev) => [...prev, { code, prize_id: null, username: '', expired_at: tomorrow(), description: '' }]);
  };

  const updateItem = (idx: number, patch: Partial<RepeaterItem>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const save = useMutation({
    mutationFn: async () => {
      if (editing === null) {
        const vouchers = items.map((i) => ({
          code: i.code,
          prize_id: Number(i.prize_id),
          username: i.username,
          expired_at: i.expired_at?.toISOString(),
          description: i.description,
        }));
        return (await api.post('/admin-api/vouchers', { vouchers })).data;
      }
      const f = editForm!;
      return (await api.put(`/admin-api/vouchers/${editing.id}`, {
        prize_id: f.prize_id,
        code: f.code,
        username: f.username,
        status: f.status,
        is_claimed: f.is_claimed,
        expired_at: new Date(f.expired_at).toISOString(),
        description: f.description,
      })).data;
    },
    onSuccess: () => {
      notifySuccess('Voucher berhasil disimpan');
      setModalOpen(false);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete(`/admin-api/vouchers/${id}`)).data,
    onSuccess: () => {
      notifySuccess('Voucher berhasil dihapus');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const bulkDelete = useMutation({
    mutationFn: async () => (await api.post('/admin-api/vouchers/bulk-delete', { ids: selected.map((s) => s.id) })).data,
    onSuccess: () => {
      notifySuccess('Voucher Active berhasil dihapus');
      setSelected([]);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const truncate = useMutation({
    mutationFn: async () => (await api.post('/admin-api/dev/truncate/vouchers')).data,
    onSuccess: (data: { message: string }) => {
      notifySuccess(data.message, 'Truncate');
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
    },
    onError: (e) => notifyError(e),
  });

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Voucher
        </Title>
        <Group>
          {selected.length > 0 && can('voucher.delete') && (
            <Button color="red" className='px-2 py-1 rounded-sm' onClick={() => bulkDelete.mutate()}>
              Hapus ({selected.length})
            </Button>
          )}
          {can('voucher.create') && (
            <Button leftSection={<IconPlus size={13} />} className='px-2 py-1 bg-green-500 text-white hover:bg-green-600 rounded-sm' color="green" onClick={openCreate}>
              Tambah Voucher
            </Button>
          )}
          {can('dev.access') && (
            <Button
              color="red"
              variant="light"
              leftSection={<IconTrash size={14} />}
              onClick={() => {
                if (confirm('Hapus SEMUA voucher? Tindakan ini tidak bisa dibatalkan.')) {
                  truncate.mutate();
                }
              }}
              loading={truncate.isPending}
            >
              Truncate
            </Button>
          )}
        </Group>
      </Group>

      <Group>
        <TextInput
          placeholder="Cari kode / username..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.currentTarget.value);
          }}
        />
        <Select
          placeholder="Status"
          clearable
          data={['Active', 'Completed', 'Expired']}
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
        />
        <Select
          placeholder="Klaim"
          clearable
          data={[
            { value: '1', label: 'Sudah Diklaim' },
            { value: '0', label: 'Belum Diklaim' },
          ]}
          value={isClaimed}
          onChange={(v) => {
            setPage(1);
            setIsClaimed(v);
          }}
        />
        <Select
          placeholder="Hadiah"
          clearable
          searchable
          data={prizeOptions}
          value={prizeFilter}
          onChange={(v) => {
            setPage(1);
            setPrizeFilter(v);
          }}
        />
      </Group>

      <DataTable<Voucher>
        withTableBorder
        borderRadius="sm"
        noRecordsText="Belum ada data"
        minHeight={(query.data?.data?.length ?? 0) === 0 ? 160 : undefined}
        fetching={query.isFetching}
        records={query.data?.data ?? []}
        totalRecords={query.data?.total ?? 0}
        recordsPerPage={PER_PAGE}
        page={page}
        onPageChange={setPage}
        selectedRecords={selected}
        onSelectedRecordsChange={setSelected}
        isRecordSelectable={(r) => r.status === 'Active'}
        columns={[
          { accessor: 'code', title: 'Kode', ellipsis: true, width: 260 },
          { accessor: 'username', title: 'Username' },
          {
            accessor: 'prize',
            title: 'Hadiah',
            render: (r) => (r.prize ? <Badge variant="light">{r.prize.name}</Badge> : '-'),
          },
          {
            accessor: 'status',
            title: 'Status',
            render: (r) => <Badge color={statusColor[r.status]}>{r.status}</Badge>,
          },
          {
            accessor: 'is_claimed',
            title: 'Klaim',
            textAlign: 'center',
            render: (r) =>
              r.is_claimed ? <IconCheck size={18} color="#4ade80" /> : <IconX size={18} color="#f87171" />,
          },
          {
            accessor: 'expired_at',
            title: 'Kedaluwarsa',
            render: (r) => new Date(r.expired_at).toLocaleString(),
          },
          {
            accessor: 'actions',
            title: 'Aksi',
            textAlign: 'right',
            render: (r) => (
              <Group gap="xs" justify="flex-end">
                {can('voucher.edit') && (
                  <Button size="xs" className='px-2 py-1 bg-yellow-500 text-white hover:bg-yellow-600 rounded-sm' onClick={() => openEdit(r)}>
                    <IconPencil size={16} />
                  </Button>
                )}
                {can('voucher.delete') && r.status === 'Active' && (
                  <Button
                    size="xs"
                    className='px-2 py-1 rounded-sm'
                    onClick={() => confirm('Hapus voucher ini?') && remove.mutate(r.id)}
                  >
                    <IconTrash size={16} />
                  </Button>
                )}
              </Group>
            ),
          },
        ]}
      />

      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing === null ? 'Tambah Voucher' : 'Edit Voucher'}
        size="md"
        classNames={{
          header: 'bg-black/90',
          title: 'text-white',
          close: 'text-white',
          body: 'py-3 text-sm font-normal',
        }}
      >
        {editing === null ? (
          <Stack>
            {items.map((item, idx) => (
              <Stack key={idx} p="sm" style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 1 }}>
                <TextInput label="Kode Voucher (Auto Generated)" value={item.code} readOnly />
                <Select
                  label="Hadiah"
                  withAsterisk
                  searchable
                  data={prizeOptions}
                  value={item.prize_id}
                  onChange={(v) => updateItem(idx, { prize_id: v })}
                />
                <Group grow>
                  <TextInput
                    label="Username"
                    withAsterisk
                    value={item.username}
                    onChange={(e) => updateItem(idx, { username: e.currentTarget.value })}
                  />
                  <DateTimePicker
                    label="Kedaluwarsa"
                    withAsterisk
                    value={item.expired_at}
                    onChange={(v) => updateItem(idx, { expired_at: v })}
                  />
                </Group>
                <Textarea
                  label="Deskripsi"
                  withAsterisk
                  rows={2}
                  value={item.description}
                  onChange={(e) => updateItem(idx, { description: e.currentTarget.value })}
                />
                {items.length > 1 && (
                  <ActionIcon color="red" variant="light" className='w-full' onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                    <IconTrash size={16} />
                  </ActionIcon>
                )}
              </Stack>
            ))}
            <Button variant="light" leftSection={<IconPlus size={16} />} onClick={addItem}>
              Tambah Voucher
            </Button>
            <Group justify="flex-end">
              <Button
                onClick={() => save.mutate()}
                loading={save.isPending}
                disabled={items.some((i) => !i.prize_id || !i.username || !i.expired_at || !i.description)}
              >
                Simpan
              </Button>
            </Group>
          </Stack>
        ) : (
          editForm && (
            <Stack>
              <Select
                label="Hadiah"
                withAsterisk
                searchable
                data={prizeOptions}
                value={String(editForm.prize_id)}
                onChange={(v) => setEditForm({ ...editForm, prize_id: Number(v) })}
              />
              <TextInput label="Kode Voucher" value={editForm.code} readOnly />
              <TextInput
                label="Username"
                withAsterisk
                value={editForm.username}
                onChange={(e) => setEditForm({ ...editForm, username: e.currentTarget.value })}
              />
              <Select
                label="Status"
                withAsterisk
                data={['Active', 'Completed', 'Expired']}
                value={editForm.status}
                onChange={(v) => setEditForm({ ...editForm, status: v as Voucher['status'] })}
              />
              <Switch
                label="Sudah Diklaim"
                checked={editForm.is_claimed}
                onChange={(e) => setEditForm({ ...editForm, is_claimed: e.currentTarget.checked })}
              />
              <DateTimePicker
                label="Kedaluwarsa"
                withAsterisk
                value={new Date(editForm.expired_at)}
                onChange={(v) => setEditForm({ ...editForm, expired_at: (v ?? new Date()).toISOString() })}
              />
              <Textarea
                label="Deskripsi"
                withAsterisk
                rows={3}
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.currentTarget.value })}
              />
              <Group justify="flex-end">
                <Button onClick={() => save.mutate()} loading={save.isPending}>
                  Simpan
                </Button>
              </Group>
            </Stack>
          )
        )}
      </Modal>
    </Stack>
  );
}

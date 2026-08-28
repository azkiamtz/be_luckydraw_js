import { useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  ColorInput,
  Group,
  Image,
  Modal,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
  ColorSwatch,
} from '@mantine/core';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess } from '../lib/notify';

interface Prize {
  id: number;
  asset_id: number;
  name: string;
  color: string;
  is_zonk: boolean;
  asset: { id: number; title: string; url: string } | null;
}

interface PrizeMeta {
  assets: { id: number; title: string; url: string }[];
}

interface RepeaterItem {
  asset_id: string | null;
  name: string;
  color: string;
  is_zonk: boolean;
}

const PER_PAGE = 15;
const emptyItem = (): RepeaterItem => ({ asset_id: null, name: '', color: '#f59e0b', is_zonk: false });

export default function PrizesPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Prize[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [items, setItems] = useState<RepeaterItem[]>([emptyItem()]);

  const query = useResourceList<Prize>('prizes', '/admin-api/prizes', { page, perPage: PER_PAGE, search });
  const metaQuery = useQuery({
    queryKey: ['prizes-meta'],
    queryFn: async () => (await api.get<PrizeMeta>('/admin-api/prizes/meta')).data,
  });
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get<{ zonk_enabled: boolean }>('/admin-api/settings')).data,
  });
  const zonkEnabled = Boolean(settingsQuery.data?.zonk_enabled);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['prizes'] });
  const assetOptions = (metaQuery.data?.assets ?? []).map((a) => ({ value: String(a.id), label: a.title }));

  const openCreate = () => {
    setEditingId(null);
    setItems([emptyItem()]); // is_zonk defaults to false
    setModalOpen(true);
  };
  const openEdit = (prize: Prize) => {
    setEditingId(prize.id);
    setItems([{
      asset_id: String(prize.asset_id),
      name: prize.name,
      color: prize.color,
      is_zonk: zonkEnabled ? Boolean(prize.is_zonk) : false,
    }]);
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (editingId === null) {
        const prizes = items.map((i) => ({
          asset_id: Number(i.asset_id),
          name: i.name,
          color: i.color,
          is_zonk: zonkEnabled ? i.is_zonk : false,
        }));
        return (await api.post('/admin-api/prizes', { prizes })).data;
      }
      const i = items[0];
      return (await api.put(`/admin-api/prizes/${editingId}`, {
        asset_id: Number(i.asset_id),
        name: i.name,
        color: i.color,
        is_zonk: zonkEnabled ? i.is_zonk : false,
      })).data;
    },
    onSuccess: () => {
      notifySuccess('Hadiah berhasil disimpan');
      setModalOpen(false);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete(`/admin-api/prizes/${id}`)).data,
    onSuccess: () => {
      notifySuccess('Hadiah berhasil dihapus');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const bulkDelete = useMutation({
    mutationFn: async () => (await api.post('/admin-api/prizes/bulk-delete', { ids: selected.map((s) => s.id) })).data,
    onSuccess: () => {
      notifySuccess('Hadiah berhasil dihapus');
      setSelected([]);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const updateItem = (idx: number, patch: Partial<RepeaterItem>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Hadiah
        </Title>
        <Group>
          {selected.length > 0 && can('prize.delete') && (
            <Button color="red" className='px-2 py-1 rounded-sm' onClick={() => bulkDelete.mutate()}>
              Hapus ({selected.length})
            </Button>
          )}
          {can('prize.create') && (
            <Button leftSection={<IconPlus size={13} />} className='px-2 py-1 bg-green-500 text-white hover:bg-green-600 rounded-sm' color="green" onClick={openCreate}>
              Tambah Hadiah
            </Button>
          )}
        </Group>
      </Group>

      <TextInput
        placeholder="Cari nama hadiah..."
        value={search}
        onChange={(e) => {
          setPage(1);
          setSearch(e.currentTarget.value);
        }}
        w={280}
      />

      <DataTable<Prize>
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
          {
            accessor: 'asset',
            title: 'Asset',
            render: (r) => (r.asset ? <Image src={r.asset.url} h={50} w={50} fit="contain" alt={r.name} /> : '-'),
          },
          { accessor: 'name', title: 'Nama Hadiah' },
          {
            accessor: 'color',
            title: 'Warna',
            render: (r) => (
              <Group gap="xs">
                <ColorSwatch color={r.color} size={20} />
                <Text size="sm">{r.color}</Text>
              </Group>
            ),
          },
          ...(zonkEnabled
            ? [
                {
                  accessor: 'is_zonk' as const,
                  title: 'Zonk',
                  render: (r: Prize) =>
                    r.is_zonk ? (
                      <Badge color="orange" variant="light">Zonk</Badge>
                    ) : (
                      <Text size="sm" c="dimmed">-</Text>
                    ),
                },
              ]
            : []),
          {
            accessor: 'actions',
            title: 'Aksi',
            textAlign: 'right',
            render: (r) => (
              <Group gap="xs" justify="flex-end">
                {can('prize.edit') && (
                  <Button size="xs" className='px-2 py-1 bg-yellow-500 text-white hover:bg-yellow-600 rounded-sm' onClick={() => openEdit(r)}>
                    <IconPencil size={16} />
                  </Button>
                )}
                {can('prize.delete') && (
                  <Button
                    size="xs"
                    className='px-2 py-1 rounded-sm'
                    onClick={() => confirm('Hapus hadiah ini?') && remove.mutate(r.id)}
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
        title={editingId === null ? 'Tambah Hadiah' : 'Edit Hadiah'}
        size="md"
        classNames={{
          header: 'bg-black/90',
          title: 'text-white',
          close: 'text-white',
          body: 'py-3 text-sm font-normal',
        }}
      >
        <Stack>
          {items.map((item, idx) => (
            <Stack key={idx} gap="sm">
              <Group align="flex-start">
                <Select
                  label="Asset"
                  withAsterisk
                  className="w-full"
                  searchable
                  data={assetOptions}
                  value={item.asset_id}
                  onChange={(v) => updateItem(idx, { asset_id: v })}
                />
                <TextInput
                  label="Nama Hadiah"
                  withAsterisk
                  className="w-full"
                  maxLength={20}
                  value={item.name}
                  onChange={(e) => updateItem(idx, { name: e.currentTarget.value })}
                />
                <ColorInput
                  label="Warna"
                  withAsterisk
                  className="w-full"
                  value={item.color}
                  onChange={(v) => updateItem(idx, { color: v })}
                />
              </Group>
              {zonkEnabled && (
                <Switch
                  label="Tandai sebagai Zonk"
                  description="Jika aktif, APK menampilkan teks zonk dari Pengaturan Aplikasi"
                  checked={item.is_zonk}
                  onChange={(e) => updateItem(idx, { is_zonk: e.currentTarget.checked })}
                />
              )}
              {editingId === null && items.length > 1 && (
                <ActionIcon color="red" className="px-2 w-full py-1 rounded-sm" onClick={() => setItems(items.filter((_, i) => i !== idx))}>
                  <IconTrash size={16} />
                </ActionIcon>
              )}
            </Stack>
          ))}

          {editingId === null && (
            <Button variant="light" leftSection={<IconPlus size={16} />} onClick={() => setItems([...items, emptyItem()])}>
              Tambah Hadiah
            </Button>
          )}

          <Group justify="flex-end">
            <Button
              onClick={() => save.mutate()}
              loading={save.isPending}
              disabled={items.some((i) => !i.asset_id || !i.name || !i.color)}
            >
              Simpan
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

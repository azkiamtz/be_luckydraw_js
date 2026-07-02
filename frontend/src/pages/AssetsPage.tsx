import { useEffect, useState } from 'react';
import { Button, Group, Image, Modal, Stack, Text, TextInput, Title } from '@mantine/core';
import { Dropzone, IMAGE_MIME_TYPE, FileWithPath } from '@mantine/dropzone';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPencil, IconPhoto, IconPlus, IconTrash, IconUpload } from '@tabler/icons-react';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess, notifyWarning } from '../lib/notify';

interface Asset {
  id: number;
  title: string;
  url: string;
}

const PER_PAGE = 15;
const MAX_BYTES = 100 * 1024;

function EditableTitle({ asset, onSave }: { asset: Asset; onSave: (id: number, title: string) => void }) {
  const [value, setValue] = useState(asset.title);
  useEffect(() => setValue(asset.title), [asset.title]);
  return (
    <TextInput
      size="xs"
      value={value}
      onChange={(e) => setValue(e.currentTarget.value)}
      onBlur={() => value !== asset.title && onSave(asset.id, value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export default function AssetsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Asset[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<FileWithPath | null>(null);

  const query = useResourceList<Asset>('assets', '/admin-api/assets', { page, perPage: PER_PAGE, search });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['assets'] });

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setFile(null);
    setModalOpen(true);
  };
  const openEdit = (asset: Asset) => {
    setEditingId(asset.id);
    setTitle(asset.title);
    setFile(null);
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('title', title);
      if (file) fd.append('path', file, file.name);
      if (editingId === null) return (await api.post('/admin-api/assets', fd)).data;
      return (await api.put(`/admin-api/assets/${editingId}`, fd)).data;
    },
    onSuccess: () => {
      notifySuccess('Asset disimpan');
      setModalOpen(false);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const updateTitle = useMutation({
    mutationFn: async ({ id, title }: { id: number; title: string }) =>
      (await api.patch(`/admin-api/assets/${id}/title`, { title })).data,
    onSuccess: () => {
      notifySuccess('Judul diperbarui');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete(`/admin-api/assets/${id}`)).data,
    onSuccess: () => {
      notifySuccess('Asset berhasil dihapus');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const bulkDelete = useMutation({
    mutationFn: async () => (await api.post('/admin-api/assets/bulk-delete', { ids: selected.map((s) => s.id) })).data,
    onSuccess: () => {
      notifySuccess('Asset berhasil dihapus');
      setSelected([]);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Assets
        </Title>
        <Group>
          {selected.length > 0 && can('asset.delete') && (
            <Button color="red" className='px-2 py-1 rounded-sm' onClick={() => bulkDelete.mutate()}>
              Hapus ({selected.length})
            </Button>
          )}
          {can('asset.create') && (
            <Button leftSection={<IconPlus size={13} />} className='px-2 py-1 bg-green-500 text-white hover:bg-green-600 rounded-sm' color="green" onClick={openCreate}>
              Tambah Asset
            </Button>
          )}
        </Group>
      </Group>

      <TextInput
        placeholder="Cari judul..."
        value={search}
        onChange={(e) => {
          setPage(1);
          setSearch(e.currentTarget.value);
        }}
        w={280}
      />

      <DataTable<Asset>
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
        columns={[
          {
            accessor: 'url',
            title: 'Gambar',
            textAlign: 'center',
            render: (r) => <Image src={r.url} h={60} w={60} fit="contain" mx="auto" alt={r.title} />,
          },
          {
            accessor: 'title',
            title: 'Judul',
            render: (r) =>
              can('asset.edit') ? (
                <EditableTitle asset={r} onSave={(id, t) => updateTitle.mutate({ id, title: t })} />
              ) : (
                r.title
              ),
          },
          {
            accessor: 'actions',
            title: 'Aksi',
            textAlign: 'right',
            render: (r) => (
              <Group gap="xs" justify="flex-end">
                {can('asset.edit') && (
                  <Button size="xs" className='px-2 py-1 bg-yellow-500 text-white hover:bg-yellow-600 rounded-sm' onClick={() => openEdit(r)}>
                    <IconPencil size={16} />
                  </Button>
                )}
                {can('asset.delete') && (
                  <Button
                    size="xs"
                    className='px-2 py-1 rounded-sm'
                    onClick={() => confirm('Hapus asset ini?') && remove.mutate(r.id)}
                  >
                    <IconTrash size={16} />
                  </Button>
                )}
              </Group>
            ),
          },
        ]}
      />

      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title={editingId === null ? 'Tambah Asset' : 'Edit Asset'}

        size="md"
        classNames={{
          header: 'bg-black/90',
          title: 'text-white',
          close: 'text-white',
          body: 'py-3 text-sm font-normal',
        }}
      >
        <Stack>
          <TextInput label="Judul" withAsterisk value={title} onChange={(e) => setTitle(e.currentTarget.value)} maxLength={50} />
          <div>
            <Text size="sm" fw={500} mb={4}>
              Asset (Max : 100kb)
            </Text>
            <Dropzone
              onDrop={(files) => setFile(files[0])}
              onReject={() => notifyWarning('File ditolak (harus gambar max 100kb)')}
              maxSize={MAX_BYTES}
              accept={IMAGE_MIME_TYPE}
              maxFiles={1}
            >
              <Group justify="center" mih={100} style={{ pointerEvents: 'none' }}>
                <Dropzone.Accept>
                  <IconUpload size={40} />
                </Dropzone.Accept>
                <Dropzone.Reject>
                  <IconTrash size={40} />
                </Dropzone.Reject>
                <Dropzone.Idle>
                  <IconPhoto size={40} />
                </Dropzone.Idle>
                <Text size="sm" c="dimmed">
                  {file ? file.name : 'Tarik gambar ke sini atau klik untuk pilih (max 100kb)'}
                </Text>
              </Group>
            </Dropzone>
          </div>
          <Group justify="flex-end">
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!title || (editingId === null && !file)}>
              Simpan
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

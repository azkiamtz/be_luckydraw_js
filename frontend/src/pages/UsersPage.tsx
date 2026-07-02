import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess } from '../lib/notify';

interface UserRow {
  id: number;
  name: string;
  email: string;
  permissions_count: number;
}

interface UserMeta {
  roles: { id: number; name: string }[];
  permissionGroups: { group: string; permissions: { id: number; name: string }[] }[];
}

const PER_PAGE = 15;

export default function UsersPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const query = useResourceList<UserRow>('users', '/admin-api/users', { page, perPage: PER_PAGE, search });
  const metaQuery = useQuery({
    queryKey: ['users-meta'],
    queryFn: async () => (await api.get<UserMeta>('/admin-api/users/meta')).data,
  });

  const form = useForm<{
    name: string;
    email: string;
    password: string;
    role_id: string | null;
    permission_ids: string[];
  }>({
    initialValues: { name: '', email: '', password: '', role_id: null, permission_ids: [] },
    validate: {
      name: (v) => (v ? null : 'Nama wajib diisi'),
      email: (v) => (/^\S+@\S+$/.test(v) ? null : 'Email tidak valid'),
      role_id: (v) => (v ? null : 'Role wajib dipilih'),
      password: (v) => (editingId === null && !v ? 'Password wajib diisi' : null),
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['users'] });

  const openCreate = () => {
    setEditingId(null);
    const allIds = (metaQuery.data?.permissionGroups ?? []).flatMap((g) => g.permissions.map((p) => String(p.id)));
    form.setValues({ name: '', email: '', password: '', role_id: null, permission_ids: allIds });
    setModalOpen(true);
  };

  const openEdit = async (id: number) => {
    setEditingId(id);
    const { data } = await api.get<{ name: string; email: string; role_id: number | null; permission_ids: number[] }>(
      `/admin-api/users/${id}`,
    );
    form.setValues({
      name: data.name,
      email: data.email,
      password: '',
      role_id: data.role_id ? String(data.role_id) : null,
      permission_ids: data.permission_ids.map(String),
    });
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: async (values: typeof form.values) => {
      const payload = {
        name: values.name,
        email: values.email,
        password: values.password || undefined,
        role_id: values.role_id ? Number(values.role_id) : null,
        permission_ids: values.permission_ids.map(Number),
      };
      if (editingId === null) return (await api.post('/admin-api/users', payload)).data;
      return (await api.put(`/admin-api/users/${editingId}`, payload)).data;
    },
    onSuccess: () => {
      notifySuccess('User disimpan');
      setModalOpen(false);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete(`/admin-api/users/${id}`)).data,
    onSuccess: () => {
      notifySuccess('User berhasil dihapus');
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const bulkDelete = useMutation({
    mutationFn: async () =>
      (await api.post('/admin-api/users/bulk-delete', { ids: selected.map((s) => s.id) })).data,
    onSuccess: () => {
      notifySuccess('User berhasil dihapus');
      setSelected([]);
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Users
        </Title>
        <Group>
          {selected.length > 0 && can('user.delete') && (
            <Button color="red" className='px-2 py-1 rounded-sm' onClick={() => bulkDelete.mutate()}>
              Hapus ({selected.length})
            </Button>
          )}
          {can('user.create') && (
            <Button leftSection={<IconPlus size={13} />} className='px-2 py-1 bg-green-500 text-white hover:bg-green-600 rounded-sm' color="green" onClick={openCreate}>
              Tambah User
            </Button>
          )}
        </Group>
      </Group>

      <TextInput
        placeholder="Cari nama / email..."
        value={search}
        onChange={(e) => {
          setPage(1);
          setSearch(e.currentTarget.value);
        }}
        w={280}
      />

      <DataTable<UserRow>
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
          { accessor: 'name', title: 'Nama' },
          { accessor: 'email', title: 'Email' },
          {
            accessor: 'permissions_count',
            title: 'Total Permissions',
            textAlign: 'center',
            render: (r) => <Badge color="green" className='rounded-sm'>{r.permissions_count}</Badge>,
          },
          {
            accessor: 'actions',
            title: 'Aksi',
            textAlign: 'right',
            render: (r) => (
              <Group gap="xs" justify="flex-end">
                {can('user.edit') && (
                  <Button size="xs" className='px-2 py-1 bg-yellow-500 text-white hover:bg-yellow-600 rounded-sm' onClick={() => openEdit(r.id)}>
                    <IconPencil size={16} />
                  </Button>
                )}
                {can('user.delete') && (
                  <Button
                    size="xs"
                    className='px-2 py-1 rounded-sm'
                    onClick={() => {
                      if (confirm(`Hapus user ${r.name}?`)) remove.mutate(r.id);
                    }}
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
        title={editingId === null ? 'Tambah User' : 'Edit User'}
        size="md"
        classNames={{
          header: 'bg-black/90',
          title: 'text-white',
          close: 'text-white',
          body: 'py-3 text-sm font-normal',
        }}
      >
        <form onSubmit={form.onSubmit((values) => save.mutate(values))}>
          <Stack>
            <TextInput label="Nama" withAsterisk {...form.getInputProps('name')} />
            <TextInput label="Email" withAsterisk {...form.getInputProps('email')} />
            <PasswordInput
              label="Password"
              description={editingId !== null ? 'Kosongkan jika tidak ingin mengubah password' : undefined}
              withAsterisk={editingId === null}
              {...form.getInputProps('password')}
            />
            <Select
              label="Roles"
              withAsterisk
              data={(metaQuery.data?.roles ?? []).map((r) => ({ value: String(r.id), label: r.name }))}
              {...form.getInputProps('role_id')}
            />

            <Checkbox.Group
              label="Permissions"
              value={form.values.permission_ids}
              onChange={(v) => form.setFieldValue('permission_ids', v)}
            >
              <Stack gap="sm" mt="xs">
                {(metaQuery.data?.permissionGroups ?? []).map((group) => (
                  <div key={group.group}>
                    <Text size="sm" fw={600}>
                      {group.group} Permissions :
                    </Text>
                    <Group gap="md" mt={4}>
                      {group.permissions.map((p) => (
                        <Checkbox key={p.id} value={String(p.id)} label={p.name} />
                      ))}
                    </Group>
                  </div>
                ))}
              </Stack>
            </Checkbox.Group>

            <Group justify="flex-end">
              <Button type="submit" loading={save.isPending}>
                Simpan
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}

import { useState } from 'react';
import { Button, Group, Stack, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { IconDownload, IconTrash } from '@tabler/icons-react';
import { DataTable } from 'mantine-datatable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { useResourceList } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { notifyError, notifySuccess } from '../lib/notify';

interface VoucherLog {
  id: number;
  code: string | null;
  username: string | null;
  prize: string | null;
  ip_address: string | null;
  agent: string | null;
  claim_at: string | null;
}

const PER_PAGE = 15;

function toYmd(d: Date | null): string | undefined {
  if (!d) return undefined;
  return d.toISOString().slice(0, 10);
}

function defaultRange(): [Date, Date] {
  const now = new Date();
  const from = new Date();
  from.setMonth(from.getMonth() - 1);
  return [from, now];
}

export default function VoucherLogsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [[from, to], setRange] = useState<[Date | null, Date | null]>(defaultRange());

  const truncate = useMutation({
    mutationFn: async () => (await api.post('/admin-api/dev/truncate/voucher-logs')).data,
    onSuccess: (data: { message: string }) => {
      notifySuccess(data.message, 'Truncate');
      queryClient.invalidateQueries({ queryKey: ['voucher-logs'] });
    },
    onError: (e) => notifyError(e),
  });

  const query = useResourceList<VoucherLog>('voucher-logs', '/admin-api/voucher-logs', {
    page,
    perPage: PER_PAGE,
    search,
    from: toYmd(from),
    to: toYmd(to),
  });

  const handleExport = async () => {
    try {
      const res = await api.get('/admin-api/voucher-logs/export', {
        params: { from: toYmd(from), to: toYmd(to) },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `voucher_logs_${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      notifyError(e, 'Export gagal');
    }
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3} c="white">
          Voucher Log
        </Title>
        <Group>
          {can('voucherlog.export') && (
            <Button leftSection={<IconDownload size={16} />} color="green" onClick={handleExport}>
              Export Excel
            </Button>
          )}
          {can('dev.access') && (
            <Button
              color="red"
              variant="light"
              leftSection={<IconTrash size={16} />}
              onClick={() => {
                if (confirm('Hapus SEMUA voucher log? Tindakan ini tidak bisa dibatalkan.')) {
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
        <DatePickerInput
          type="range"
          placeholder="Rentang tanggal klaim"
          value={[from, to]}
          onChange={(v) => {
            setPage(1);
            setRange(v as [Date | null, Date | null]);
          }}
          w={280}
        />
      </Group>

      <DataTable<VoucherLog>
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
          { accessor: 'code', title: 'Kode Voucher' },
          { accessor: 'username', title: 'Username' },
          { accessor: 'prize', title: 'Hadiah' },
          { accessor: 'ip_address', title: 'IP Address' },
          {
            accessor: 'agent',
            title: 'User Agent',
            ellipsis: true,
            width: 220,
            render: (r) => (
              <Tooltip label={r.agent ?? ''} multiline w={320} disabled={!r.agent}>
                <span>{r.agent ?? '-'}</span>
              </Tooltip>
            ),
          },
          {
            accessor: 'claim_at',
            title: 'Tanggal Klaim',
            render: (r) => (r.claim_at ? new Date(r.claim_at).toLocaleString() : '-'),
          },
        ]}
      />
    </Stack>
  );
}

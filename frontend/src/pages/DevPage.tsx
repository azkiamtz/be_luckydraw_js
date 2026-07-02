import { useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Code, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconDatabaseExport, IconEraser, IconKey, IconRefresh } from '@tabler/icons-react';
import { api } from '../api/client';
import { notifyError, notifySuccess } from '../lib/notify';

function toYmd(d: Date | null): string | undefined {
  return d ? d.toISOString().slice(0, 10) : undefined;
}

interface KeyResponse {
  key: string | null;
}

export default function DevPage() {
  const queryClient = useQueryClient();
  const [chatId, setChatId] = useState('');
  const [[purgeFrom, purgeTo], setPurgeRange] = useState<[Date | null, Date | null]>([null, null]);
  const [purgeVouchers, setPurgeVouchers] = useState(true);
  const [purgeLogs, setPurgeLogs] = useState(true);

  const keyQuery = useQuery({
    queryKey: ['dev-telegram-key'],
    queryFn: async () => (await api.get<KeyResponse>('/admin-api/dev/telegram-key')).data,
  });

  const regenerate = useMutation({
    mutationFn: async () =>
      (await api.post<{ key: string; synced: boolean; syncMessage: string }>(
        '/admin-api/dev/telegram-key/regenerate',
      )).data,
    onSuccess: (data) => {
      notifySuccess(
        data.synced ? 'Key baru dibuat & tersinkron ke API.' : 'Key baru dibuat (sinkron ke API gagal).',
        'Telegram Key',
      );
      queryClient.setQueryData<KeyResponse>(['dev-telegram-key'], { key: data.key });
    },
    onError: (e) => notifyError(e),
  });

  const purge = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ deletedVouchers: number; deletedVoucherLogs: number; message: string }>(
          '/admin-api/dev/purge',
          {
            from: toYmd(purgeFrom),
            to: toYmd(purgeTo),
            vouchers: purgeVouchers,
            voucher_logs: purgeLogs,
          },
        )
      ).data,
    onSuccess: (data) => {
      notifySuccess(data.message, 'Bersihkan Data');
      queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['voucher-logs'] });
    },
    onError: (e) => notifyError(e),
  });

  const backup = useMutation({
    mutationFn: async () =>
      (await api.post<{ message: string }>('/admin-api/dev/backup', { telegram_chat_id: chatId })).data,
    onSuccess: (data) => {
      notifySuccess(data.message, 'Backup');
      setChatId('');
    },
    onError: (e) => notifyError(e, 'Gagal memulai backup'),
  });

  return (
    <Stack>
      <Title order={3} c="white">
        Dev
      </Title>

      {/* Regenerate Telegram Key */}
      <Card className="lucky-card" radius="md" p="lg">
        <Stack>
          <Group gap="xs">
            <IconKey size={20} />
            <Title order={4} c="white">
              Telegram Verification Key
            </Title>
          </Group>
          <Text size="sm" c="dimmed">
            Generate ulang key verifikasi Telegram. Key baru otomatis disinkronkan ke API service.
          </Text>

          <div>
            <Text size="sm" fw={500} mb={4}>
              Key saat ini
            </Text>
            {keyQuery.data?.key ? (
              <Code fz="lg">{keyQuery.data.key}</Code>
            ) : (
              <Badge color="yellow" variant="light">
                Belum ada key
              </Badge>
            )}
          </div>

          <Group>
            <Button
              leftSection={<IconRefresh size={16} />}
              onClick={() => {
                if (confirm('Generate key baru? Key lama akan tidak berlaku.')) regenerate.mutate();
              }}
              loading={regenerate.isPending}
            >
              Regenerate Key
            </Button>
          </Group>
        </Stack>
      </Card>

      {/* Purge vouchers / voucher logs by date range */}
      <Card className="lucky-card" radius="md" p="lg">
        <Stack>
          <Group gap="xs">
            <IconEraser size={20} />
            <Title order={4} c="white">
              Bersihkan Data (per rentang tanggal)
            </Title>
          </Group>
          <Text size="sm" c="dimmed">
            Hapus data dalam rentang tanggal terpilih. Vouchers difilter berdasarkan tanggal
            dibuat, Voucher Logs berdasarkan tanggal klaim.
          </Text>

          <DatePickerInput
            type="range"
            label="Rentang tanggal"
            placeholder="Pilih dari - sampai"
            value={[purgeFrom, purgeTo]}
            onChange={(v) => setPurgeRange(v as [Date | null, Date | null])}
            w={320}
          />

          <Group>
            <Checkbox
              label="Vouchers"
              checked={purgeVouchers}
              onChange={(e) => setPurgeVouchers(e.currentTarget.checked)}
            />
            <Checkbox
              label="Voucher Logs"
              checked={purgeLogs}
              onChange={(e) => setPurgeLogs(e.currentTarget.checked)}
            />
          </Group>

          <Group>
            <Button
              color="red"
              variant="light"
              leftSection={<IconEraser size={16} />}
              disabled={!purgeFrom || !purgeTo || (!purgeVouchers && !purgeLogs)}
              loading={purge.isPending}
              onClick={() => {
                if (
                  confirm(
                    `Hapus data (${[purgeVouchers && 'Vouchers', purgeLogs && 'Voucher Logs']
                      .filter(Boolean)
                      .join(' & ')}) dari ${toYmd(purgeFrom)} sampai ${toYmd(purgeTo)}? Tidak bisa dibatalkan.`,
                  )
                ) {
                  purge.mutate();
                }
              }}
            >
              Bersihkan
            </Button>
          </Group>
        </Stack>
      </Card>

      {/* Database backup */}
      <Card className="lucky-card" radius="md" p="lg">
        <Stack>
          <Group gap="xs">
            <IconDatabaseExport size={20} />
            <Title order={4} c="white">
              Backup Database
            </Title>
          </Group>
          <Text size="sm" c="dimmed">
            Backup database akan dibuat di background lalu dikirim ke Telegram chat ID yang kamu isi.
          </Text>

          <TextInput
            label="Telegram Chat ID tujuan"
            placeholder="mis. 123456789"
            value={chatId}
            onChange={(e) => setChatId(e.currentTarget.value)}
            w={320}
          />

          <Alert color="blue" variant="light">
            Proses berjalan asinkron. File backup akan terkirim ke Telegram beberapa saat setelah tombol ditekan.
          </Alert>

          <Group>
            <Button
              color="grape"
              leftSection={<IconDatabaseExport size={16} />}
              onClick={() => backup.mutate()}
              loading={backup.isPending}
              disabled={!chatId.trim()}
            >
              Jalankan Backup
            </Button>
          </Group>
        </Stack>
      </Card>
    </Stack>
  );
}

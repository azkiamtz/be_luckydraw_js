import { useState } from 'react';
import { Button, Card, Center, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useAuth } from '../auth/AuthContext';
import { useBrand } from '../brand';
import { notifyError } from '../lib/notify';

export default function LoginPage() {
  const { login } = useAuth();
  const brand = useBrand();
  const [loading, setLoading] = useState(false);

  const form = useForm({
    initialValues: { email: '', password: '' },
    validate: {
      email: (v) => (/^\S+@\S+$/.test(v) ? null : 'Email tidak valid'),
      password: (v) => (v.length > 0 ? null : 'Password wajib diisi'),
    },
  });

  const handleSubmit = form.onSubmit(async (values) => {
    setLoading(true);
    try {
      await login(values.email, values.password);
    } catch (error) {
      notifyError(error, 'Login gagal');
    } finally {
      setLoading(false);
    }
  });

  return (
    <Center h="100vh" p="md">
      <Card className="lucky-card" radius="lg" p="xl" w={380} shadow="xl">
        <Stack>
          <div className='flex flex-col items-center'>
            {brand.logo_url ? (
              <img
                src={brand.logo_url}
                alt={brand.group_name}
                className='mb-1.5'
                style={{ height: '4rem', width: 'auto' }}
              />
            ) : (
              <Title order={2} c="white">
                {brand.group_name}
              </Title>
            )}
            <span className='text-lg font-bold text-center text-white uppercase'>
              Masuk panel {brand.group_name}
            </span>
          </div>
          <form onSubmit={handleSubmit}>
            <Stack>
              <TextInput
                label="Email"
                withAsterisk
                {...form.getInputProps('email')}
              />
              <PasswordInput label="Password" withAsterisk {...form.getInputProps('password')} />
              <Button type="submit" loading={loading} fullWidth mt="sm">
                Masuk
              </Button>
            </Stack>
          </form>
        </Stack>
      </Card>
    </Center>
  );
}

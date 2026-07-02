import { ReactNode } from 'react';
import {
  ActionIcon,
  AppShell,
  Avatar,
  Box,
  Burger,
  Group,
  Menu,
  NavLink,
  ScrollArea,
  Text,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  IconAddressBook,
  IconBrandTelegram,
  IconFileText,
  IconGift,
  IconLayoutDashboard,
  IconLogout,
  IconPhoto,
  IconTerminal2,
  IconTicket,
  IconUsers,
} from '@tabler/icons-react';
import { useAuth } from '../auth/AuthContext';
import { useBrand } from '../brand';

interface NavItem {
  label: string;
  path: string;
  icon: ReactNode;
  permission?: string;
  group?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: <IconLayoutDashboard size={20} /> },
  { label: 'Voucher', path: '/vouchers', icon: <IconTicket size={20} />, permission: 'voucher.view' },
  { label: 'Users', path: '/users', icon: <IconUsers size={20} />, permission: 'user.view', group: 'Master Data' },
  { label: 'Assets', path: '/assets', icon: <IconPhoto size={20} />, permission: 'asset.view', group: 'Master Data' },
  { label: 'Hadiah', path: '/prizes', icon: <IconGift size={20} />, permission: 'prize.view', group: 'Master Data' },
  { label: 'Voucher Log', path: '/voucher-logs', icon: <IconFileText size={20} />, permission: 'voucherlog.view', group: 'Logs' },
  { label: 'Kontak', path: '/contacts', icon: <IconAddressBook size={20} />, permission: 'contact.view', group: 'More Data' },
  { label: 'Telegram Users', path: '/telegram-users', icon: <IconBrandTelegram size={20} />, permission: 'telegramuser.view', group: 'More Data' },
  { label: 'Dev', path: '/dev', icon: <IconTerminal2 size={20} />, permission: 'dev.access', group: 'Developer' },
];

export function Layout({ children }: { children: ReactNode }) {
  const [opened, { toggle }] = useDisclosure();
  const { user, logout, can } = useAuth();
  const brand = useBrand();
  const location = useLocation();
  const navigate = useNavigate();

  const visible = NAV_ITEMS.filter((item) => !item.permission || can(item.permission));

  // Preserve declaration order of groups.
  const groupsOrder: (string | undefined)[] = [];
  for (const item of visible) {
    if (!groupsOrder.includes(item.group)) groupsOrder.push(item.group);
  }

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 260, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding="md"
    >
      <AppShell.Header className="lucky-shell-header">
        <Group h="100%" px="md" justify="space-between">
          <Group className='w-auto'>
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" color="white" />
            {brand.logo_url ? (
              <div className="flex items-center w-[10rem] justify-end">
                <img src={brand.logo_url} alt={brand.group_name} style={{ height: '2.5rem', width: 'auto' }} />
              </div>
            ) : (
              <Title order={4} c="white">
                {brand.group_name}
              </Title>
            )}
          </Group>
          <Menu shadow="md" width={200}>
            <Menu.Target>
              <Group className='gap-x-2' style={{ cursor: 'pointer' }}>
                <Avatar radius="xl" size="sm" color="brand">
                  <span className='text-lg'>{user?.name?.charAt(0).toUpperCase()}</span>
                </Avatar>
                <Text size="sm" className='uppercase' c="white" visibleFrom="sm">
                  {user?.name}
                </Text>
              </Group>
            </Menu.Target>
            <Menu.Dropdown className='bg-black/50 backdrop-blur-sm border border-white/10'>
              <Menu.Label>{user?.email}</Menu.Label>
              <Menu.Item leftSection={<IconLogout size={16} />} onClick={() => logout()}>
                Logout
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm" className="lucky-shell-navbar">
        <ScrollArea>
          {groupsOrder.map((group) => (
            <Box key={group ?? 'root'} mb="xs">
              {group && <div className="lucky-nav-group-label">{group}</div>}
              {visible
                .filter((item) => item.group === group)
                .map((item) => (
                  <NavLink
                    key={item.path}
                    active={location.pathname === item.path}
                    label={item.label}
                    leftSection={item.icon}
                    c="white"
                    className='text-sm'
                    onClick={() => {
                      navigate(item.path);
                      if (opened) toggle();
                    }}
                    variant="subtle"
                  />
                ))}
            </Box>
          ))}
        </ScrollArea>
      </AppShell.Navbar>

      <AppShell.Main className="lucky-shell-main">{children}</AppShell.Main>
    </AppShell>
  );
}

// Re-export for pages that want the brand logo action (unused placeholder kept minimal).
export function BrandActionIcon() {
  return (
    <ActionIcon variant="transparent" c="white">
      <IconLayoutDashboard />
    </ActionIcon>
  );
}

import { notifications } from '@mantine/notifications';
import { apiErrorMessage } from '../api/client';

export function notifySuccess(message: string, title = 'Success') {
  notifications.show({ title, message, color: 'green' });
}

export function notifyError(error: unknown, title = 'Gagal') {
  notifications.show({ title, message: apiErrorMessage(error), color: 'red' });
}

export function notifyWarning(message: string, title = 'Perhatian') {
  notifications.show({ title, message, color: 'yellow' });
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
}

export const AUTH_COOKIE = 'lucky_token';

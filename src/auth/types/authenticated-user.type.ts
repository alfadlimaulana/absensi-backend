export type RoleName = 'EMPLOYEE' | 'HRD_ADMIN';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
}


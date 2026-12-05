import { SetMetadata } from '@nestjs/common';
import { RoleName } from '../types/authenticated-user.type';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);


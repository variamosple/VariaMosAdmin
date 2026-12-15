import type { Permission } from "@/features/permission-management/domain/Entity/Permission";

export interface Role {
  id?: number;
  name: string;
  /**
   * False when the stored name would be refused today (ADR-0151): the server
   * lists such a role as stored instead of failing the list. Sent by the
   * lists and by a role read by id, not by a create or a rename.
   */
  nameValid?: boolean;
}

export interface RoleDetails extends Role {
  permissions?: Permission[];
}

/** The rule of the server: a capital on the first word only ("Test role") */
export const ROLE_NAME_PATTERN = /^[A-Z][a-z]*(?:\s[a-z]+)*$/;

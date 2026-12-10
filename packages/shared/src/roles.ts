export const ROLES = ["SUPER_ADMIN", "EVENT_ADMIN", "FINANCE_ADMIN", "GATE_MANAGER", "GATE_STAFF", "CUSTOMER_SUPPORT", "CUSTOMER"] as const;
export type Role = (typeof ROLES)[number];
/** Roles that may use the admin app (each still limited per module). */
export const STAFF_ROLES: readonly Role[] = ["SUPER_ADMIN", "EVENT_ADMIN", "FINANCE_ADMIN", "GATE_MANAGER", "GATE_STAFF", "CUSTOMER_SUPPORT"];

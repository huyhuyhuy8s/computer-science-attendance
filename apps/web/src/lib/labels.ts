import type { Role } from "@db/schema";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Quản trị viên",
  lecturer: "Giảng viên",
  student: "Sinh viên",
};

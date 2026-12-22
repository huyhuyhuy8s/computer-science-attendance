import type { Flag, RequestStatus, Role, Session } from "@db/schema";
import type { AttendanceStatus } from "@lib/attendance";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Quản trị viên",
  lecturer: "Giảng viên",
  student: "Sinh viên",
};

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Có mặt",
  late: "Đi trễ",
  absent: "Vắng",
  excused: "Có phép",
  flagged: "Chờ duyệt",
  pending: "Chưa điểm danh",
};

export const FLAG_LABEL: Record<Flag, string> = {
  location_uncertain: "Vị trí không rõ ràng",
  face_borderline: "Khuôn mặt chỉ khớp một phần",
  resembles_classmate: "Giống khuôn mặt bạn cùng lớp",
  shared_device: "Một điện thoại dùng cho nhiều người",
  not_in_photo: "Không thấy trong ảnh lớp",
};

export const REQUEST_LABEL: Record<RequestStatus, string> = {
  pending: "Đang chờ",
  approved: "Đã duyệt",
  rejected: "Bị từ chối",
};

export const SESSION_LABEL: Record<Session["state"], string> = {
  open: "Đang điểm danh",
  closed: "Đã đóng",
  unconfirmed: "Chờ xác nhận",
  not_held: "Không diễn ra",
};

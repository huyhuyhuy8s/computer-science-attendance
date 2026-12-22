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

/** What a flag means for the lecturer, and what to do about it. */
export const FLAG_HELP: Record<Flag, string> = {
  location_uncertain: "Định vị trong nhà thường sai số lớn. Duyệt nếu bạn thấy sinh viên trong lớp.",
  face_borderline: "Có thể do ánh sáng, khẩu trang hoặc kính. Hãy nhìn mặt sinh viên trước khi duyệt.",
  resembles_classmate: "Khuôn mặt cũng khớp với một bạn khác. Hãy hỏi MSSV để chắc chắn.",
  shared_device: "Hai sinh viên điểm danh trên cùng một điện thoại. Kiểm tra cả hai có mặt.",
  not_in_photo: "Có thể bị che khuất. Hãy chụp thêm một ảnh hoặc gọi tên.",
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

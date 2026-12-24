import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  time as timeOfDay,
  timestamp,
  unique,
  vector,
} from "drizzle-orm/pg-core";

export const ROLES = ["admin", "lecturer", "student"] as const;
export type Role = (typeof ROLES)[number];

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time("created_at").notNull().defaultNow();
const updatedAt = () =>
  time("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text(),
    role: text({ enum: ROLES }).notNull(),
    /** MSSV; students only. From the class list, or the first part of the address on a first sign-in. */
    studentCode: text("student_code").unique(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("users_role", sql`${t.role} IN ('admin', 'lecturer', 'student')`),
    check("users_student_code", sql`(${t.role} = 'student') = (${t.studentCode} IS NOT NULL)`),
  ],
);
export type User = typeof users.$inferSelect;

/* Sign-in tables, owned by Better Auth. "sessions" is left free for class sessions. */

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: id(),
    token: text().notNull().unique(),
    expiresAt: time("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_sessions_user_id").on(t.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_accounts_user_id").on(t.userId)],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: time("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_verifications_identifier").on(t.identifier)],
);

/** Who changed what. Never holds emails, student codes, photos or embeddings. */
export const auditLogs = pgTable("audit_logs", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text().notNull(),
  entity: text().notNull(),
  entityId: text("entity_id").notNull(),
  before: jsonb(),
  after: jsonb(),
  at: time("at").notNull().defaultNow(),
});

/* Classes. Dates are "YYYY-MM-DD" and times "HH:MM:SS", both local to Vietnam. */

const classId = () =>
  text("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" });
const studentId = () =>
  text("student_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const decidedBy = () => text("decided_by").references(() => users.id, { onDelete: "set null" });

export const classes = pgTable(
  "classes",
  {
    id: id(),
    courseCode: text("course_code").notNull(),
    name: text().notNull(),
    semester: text().notNull(),
    semesterEnd: date("semester_end").notNull(),
    lecturerId: text("lecturer_id")
      .notNull()
      .references(() => users.id),
    /** Minutes after the start: until then "present", then "late" until check-in closes. */
    onTimeMinutes: integer("on_time_minutes").notNull().default(10),
    closeMinutes: integer("close_minutes").notNull().default(30),
    allowJoinRequests: boolean("allow_join_requests").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("classes_lecturer_id").on(t.lecturerId),
    check("classes_windows", sql`${t.onTimeMinutes} >= 0 AND ${t.closeMinutes} >= ${t.onTimeMinutes}`),
  ],
);
export type Class = typeof classes.$inferSelect;

/** The roster. */
export const enrollments = pgTable(
  "enrollments",
  { classId: classId(), studentId: studentId(), createdAt: createdAt() },
  (t) => [primaryKey({ columns: [t.classId, t.studentId] }), index("enrollments_student_id").on(t.studentId)],
);

export const REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
const requestStatus = () => text({ enum: REQUEST_STATUSES }).notNull().default("pending");

export const joinRequests = pgTable(
  "join_requests",
  {
    id: id(),
    classId: classId(),
    studentId: studentId(),
    status: requestStatus(),
    createdAt: createdAt(),
    decidedBy: decidedBy(),
    decidedAt: time("decided_at"),
  },
  (t) => [unique("join_requests_once").on(t.classId, t.studentId)],
);

/** A weekly timetable slot. weekday: 0 = Monday ... 6 = Sunday. */
export const schedules = pgTable(
  "schedules",
  {
    id: id(),
    classId: classId(),
    weekday: smallint().notNull(),
    startTime: timeOfDay("start_time").notNull(),
    endTime: timeOfDay("end_time").notNull(),
    room: text(),
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("schedules_class_id").on(t.classId),
    check("schedules_weekday", sql`${t.weekday} BETWEEN 0 AND 6`),
    check("schedules_times", sql`${t.endTime} > ${t.startTime}`),
  ],
);
export type Schedule = typeof schedules.$inferSelect;

/** One meeting cancelled or moved. onDate is its regular date, which names it even when moved. */
export const scheduleExceptions = pgTable(
  "schedule_exceptions",
  {
    id: id(),
    scheduleId: text("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    onDate: date("on_date").notNull(),
    kind: text({ enum: ["cancelled", "moved"] }).notNull(),
    newDate: date("new_date"),
    newStart: timeOfDay("new_start"),
    newEnd: timeOfDay("new_end"),
    newRoom: text("new_room"),
  },
  (t) => [unique("schedule_exceptions_once").on(t.scheduleId, t.onDate)],
);
export type ScheduleException = typeof scheduleExceptions.$inferSelect;

/**
 * open: taking check-ins. closed: over. unconfirmed: over and nobody checked in, so the lecturer
 * is asked whether class took place. not_held: it did not; it counts for nobody.
 */
export const SESSION_STATES = ["open", "closed", "unconfirmed", "not_held"] as const;

/** One meeting of a class. Its times are fixed when it opens. */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    classId: classId(),
    /** Both null for a session the lecturer opened outside the timetable. */
    scheduleId: text("schedule_id").references(() => schedules.id, { onDelete: "set null" }),
    occurrenceDate: date("occurrence_date"),
    room: text(),
    startsAt: time("starts_at").notNull(),
    onTimeUntil: time("on_time_until").notNull(),
    closesAt: time("closes_at").notNull(),
    state: text({ enum: SESSION_STATES }).notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("sessions_once_per_meeting").on(t.scheduleId, t.occurrenceDate),
    index("sessions_class_id").on(t.classId, t.startsAt),
    index("sessions_state").on(t.state),
  ],
);
export type Session = typeof sessions.$inferSelect;

const sessionId = () =>
  text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" });

export const FLAGS = [
  "location_uncertain",
  "face_borderline",
  "resembles_classmate",
  "shared_device",
  "not_in_photo",
] as const;
export type Flag = (typeof FLAGS)[number];

/** flagged: waits for the lecturer and doesn't count yet. */
export const CHECK_IN_STATES = ["accepted", "flagged", "approved", "rejected"] as const;

export const checkIns = pgTable(
  "check_ins",
  {
    id: id(),
    sessionId: sessionId(),
    studentId: studentId(),
    at: time("at").notNull(),
    state: text({ enum: CHECK_IN_STATES }).notNull(),
    flags: jsonb().$type<Flag[]>().notNull().default([]),
    /** Random id kept in the phone's browser; only to notice one phone used for several students. */
    deviceId: text("device_id").notNull(),
    /** Similarity to the student's own scan, and to the most similar classmate. For tuning the thresholds. */
    faceScore: real("face_score"),
    otherScore: real("other_score"),
    /** How long the server took to check the photos. */
    checkMs: integer("check_ms"),
    decidedBy: decidedBy(),
    decidedAt: time("decided_at"),
  },
  (t) => [unique("check_ins_once").on(t.sessionId, t.studentId)],
);
export type CheckIn = typeof checkIns.$inferSelect;

export const REFUSAL_REASONS = [
  "off_campus",
  "no_open_class",
  "bad_photo",
  "wrong_pose",
  "photos_differ",
  "not_recognised",
  "wrong_face",
  "already_checked_in",
] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];

/** Refused check-ins, only to be counted. Never add who, which session, which phone or a score (ADR 0013). */
export const checkInRefusals = pgTable(
  "check_in_refusals",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    at: time("at").notNull().defaultNow(),
    reason: text({ enum: REFUSAL_REASONS }).notNull(),
  },
  (t) => [index("check_in_refusals_at").on(t.at)],
);

export const CORRECTED_STATUSES = ["present", "late", "absent", "excused"] as const;
export type CorrectedStatus = (typeof CORRECTED_STATUSES)[number];

/** Every correction is kept; the newest one counts. */
export const corrections = pgTable(
  "corrections",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    sessionId: sessionId(),
    studentId: studentId(),
    status: text({ enum: CORRECTED_STATUSES }).notNull(),
    reason: text().notNull(),
    byId: text("by_id").references(() => users.id, { onDelete: "set null" }),
    at: time("at").notNull().defaultNow(),
  },
  (t) => [index("corrections_session").on(t.sessionId, t.studentId)],
);

/** For one meeting of the timetable, asked before it starts. */
export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: id(),
    classId: classId(),
    scheduleId: text("schedule_id")
      .notNull()
      .references(() => schedules.id, { onDelete: "cascade" }),
    onDate: date("on_date").notNull(),
    studentId: studentId(),
    reason: text().notNull(),
    status: requestStatus(),
    response: text(),
    createdAt: createdAt(),
    decidedBy: decidedBy(),
    decidedAt: time("decided_at"),
  },
  (t) => [unique("leave_requests_once").on(t.scheduleId, t.onDate, t.studentId)],
);

export const appeals = pgTable(
  "appeals",
  {
    id: id(),
    sessionId: sessionId(),
    studentId: studentId(),
    reason: text().notNull(),
    status: requestStatus(),
    response: text(),
    createdAt: createdAt(),
    decidedBy: decidedBy(),
    decidedAt: time("decided_at"),
  },
  (t) => [index("appeals_session").on(t.sessionId, t.studentId)],
);

/* Faces: sensitive personal data. Everything here goes when the student withdraws consent. */

export const faceConsents = pgTable("face_consents", {
  id: id(),
  studentId: studentId(),
  version: text().notNull(),
  acceptedAt: time("accepted_at").notNull().defaultNow(),
  revokedAt: time("revoked_at"),
});

export const faceScans = pgTable("face_scans", {
  studentId: studentId().primaryKey(),
  scannedAt: time("scanned_at").notNull(),
  /** The student already had a scan before this one. */
  replaced: boolean().notNull(),
  verifiedAt: time("verified_at"),
  verifiedBy: text("verified_by").references(() => users.id, { onDelete: "set null" }),
});

export const faceEmbeddings = pgTable(
  "face_embeddings",
  {
    id: id(),
    studentId: studentId(),
    embedding: vector({ dimensions: 512 }).notNull(),
    /** Embeddings of different models are never compared. */
    modelVersion: text("model_version").notNull(),
  },
  (t) => [index("face_embeddings_student_id").on(t.studentId)],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/** One photo per unverified scan, for the lecturer to compare. Backups skip this table's rows. */
export const facePhotos = pgTable("face_photos", {
  studentId: studentId().primaryKey(),
  jpeg: bytea().notNull(),
  expiresAt: time("expires_at").notNull(),
});

/** Who the class photo shows. The photo itself is never stored. */
export const photoSightings = pgTable(
  "photo_sightings",
  { sessionId: sessionId(), studentId: studentId(), score: real().notNull() },
  (t) => [primaryKey({ columns: [t.sessionId, t.studentId] })],
);

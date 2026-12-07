import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  avatarUrl: text('avatar_url'),
  status: text('status').notNull().default('active'), // active | suspended | invited
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // super_admin | school_admin | teacher | student | parent
    assignedBy: uuid('assigned_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_roles_profile_role_idx').on(table.profileId, table.role),
  ]
);

export const academicYears = pgTable('academic_years', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(), // e.g., 2025/2026
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
  status: text('status').notNull().default('active'), // active | archived
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const academicTerms = pgTable(
  'academic_terms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'cascade' }),
    name: text('name').notNull(), // First Term | Second Term | Third Term
    termNumber: integer('term_number').notNull(), // 1 | 2 | 3
    openingDate: text('opening_date'),
    closingDate: text('closing_date'),
    examStartDate: text('exam_start_date'),
    examEndDate: text('exam_end_date'),
    scoreSubmissionDeadline: text('score_submission_deadline'),
    resultApprovalDeadline: text('result_approval_deadline'),
    publicationDate: text('publication_date'),
    nextTermReopeningDate: text('next_term_reopening_date'),
    isCurrent: boolean('is_current').notNull().default(false),
    isLocked: boolean('is_locked').notNull().default(false),
    lockedAt: timestamp('locked_at'),
    lockedBy: uuid('locked_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('academic_terms_year_num_idx').on(table.academicYearId, table.termNumber),
  ]
);

export const streams = pgTable('streams', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // A, B, C
  name: text('name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classes = pgTable('classes', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(), // JHS 1A, JHS 1B, ...
  level: text('level').notNull(), // JHS 1 | JHS 2 | JHS 3
  stream: text('stream').notNull(), // A | B | ...
  academicYearId: uuid('academic_year_id').references(() => academicYears.id, {
    onDelete: 'set null',
  }),
  classTeacherProfileId: uuid('class_teacher_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  capacity: integer('capacity').notNull().default(45),
  isArchived: boolean('is_archived').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const students = pgTable(
  'students',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    admissionNumber: text('admission_number').notNull().unique(),
    fullName: text('full_name').notNull(),
    gender: text('gender').notNull(), // Male | Female
    dateOfBirth: text('date_of_birth'),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    photoUrl: text('photo_url'),
    guardianName: text('guardian_name'),
    guardianPhone: text('guardian_phone'),
    whatsappPhone: text('whatsapp_phone'),
    guardianEmail: text('guardian_email'),
    residentialAddress: text('residential_address'),
    enrollmentDate: text('enrollment_date'),
    status: text('status').notNull().default('active'), // active | transferred | graduated | archived
    profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('students_class_idx').on(table.classId)]
);

export const studentClassHistory = pgTable('student_class_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  studentId: uuid('student_id')
    .notNull()
    .references(() => students.id, { onDelete: 'cascade' }),
  fromClassId: uuid('from_class_id').references(() => classes.id, { onDelete: 'set null' }),
  toClassId: uuid('to_class_id')
    .notNull()
    .references(() => classes.id, { onDelete: 'restrict' }),
  academicYearId: uuid('academic_year_id')
    .notNull()
    .references(() => academicYears.id, { onDelete: 'restrict' }),
  transferDate: text('transfer_date').notNull(),
  reason: text('reason'),
  recordedBy: uuid('recorded_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const parents = pgTable('parents', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
  fullName: text('full_name').notNull(),
  email: text('email'),
  phone: text('phone'),
  whatsappPhone: text('whatsapp_phone'),
  relationship: text('relationship').notNull().default('Parent/Guardian'),
  address: text('address'),
  consentWhatsapp: boolean('consent_whatsapp').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const parentStudentLinks = pgTable(
  'parent_student_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id')
      .notNull()
      .references(() => parents.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    relationship: text('relationship').notNull().default('Parent/Guardian'),
    verified: boolean('verified').notNull().default(true),
    verifiedBy: uuid('verified_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('parent_student_unique_idx').on(table.parentId, table.studentId),
  ]
);

export const subjects = pgTable('subjects', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull().unique(),
  category: text('category').notNull().default('ADDITIONAL'), // CORE | ADDITIONAL
  isCore: boolean('is_core').notNull().default(false),
  isBestSixEligible: boolean('is_best_six_eligible').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classSubjects = pgTable(
  'class_subjects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('class_subjects_unique_idx').on(table.classId, table.subjectId),
  ]
);

export const teacherAssignments = pgTable(
  'teacher_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    teacherProfileId: uuid('teacher_profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'cascade' }),
    isClassTeacher: boolean('is_class_teacher').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('teacher_assign_unique_idx').on(
      table.teacherProfileId,
      table.classId,
      table.subjectId,
      table.academicYearId
    ),
  ]
);

export const assessmentComponents = pgTable('assessment_components', {
  id: uuid('id').defaultRandom().primaryKey(),
  academicYearId: uuid('academic_year_id').references(() => academicYears.id, {
    onDelete: 'cascade',
  }),
  name: text('name').notNull(),
  code: text('code').notNull(), // CA | EXAM | ...
  weightPercent: integer('weight_percent').notNull(),
  maxMark: integer('max_mark').notNull().default(100),
  sortOrder: integer('sort_order').notNull().default(1),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gradingScales = pgTable('grading_scales', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  passMarkThreshold: integer('pass_mark_threshold').notNull().default(50),
  tieBreakingPolicy: text('tie_breaking_policy')
    .notNull()
    .default('competition_lowest_aggregate'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gradeBoundaries = pgTable('grade_boundaries', {
  id: uuid('id').defaultRandom().primaryKey(),
  scaleId: uuid('scale_id')
    .notNull()
    .references(() => gradingScales.id, { onDelete: 'cascade' }),
  gradeValue: integer('grade_value').notNull(), // 1 - 9
  minMark: integer('min_mark').notNull(),
  maxMark: integer('max_mark').notNull(),
  description: text('description').notNull(),
  remarks: text('remarks').notNull(),
});

export const studentAssessments = pgTable(
  'student_assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => academicTerms.id, { onDelete: 'restrict' }),
    componentScores: jsonb('component_scores').$type<Record<string, number>>().notNull(),
    weightedCa: doublePrecision('weighted_ca').notNull().default(0),
    weightedExam: doublePrecision('weighted_exam').notNull().default(0),
    totalScore: doublePrecision('total_score').notNull(),
    gradeValue: integer('grade_value').notNull(),
    remarks: text('remarks').notNull(),
    status: text('status').notNull().default('draft'), // draft | submitted | approved | published
    enteredBy: uuid('entered_by'),
    approvedBy: uuid('approved_by'),
    approvedAt: timestamp('approved_at'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_assessment_unique_idx').on(
      table.studentId,
      table.subjectId,
      table.termId
    ),
    index('student_assessments_term_class_idx').on(table.termId, table.classId),
  ]
);

export const scoreModificationHistory = pgTable('score_modification_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  assessmentId: uuid('assessment_id')
    .notNull()
    .references(() => studentAssessments.id, { onDelete: 'cascade' }),
  studentId: uuid('student_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  termId: uuid('term_id').notNull(),
  previousScores: jsonb('previous_scores').$type<Record<string, number>>(),
  newScores: jsonb('new_scores').$type<Record<string, number>>().notNull(),
  previousTotal: doublePrecision('previous_total'),
  newTotal: doublePrecision('new_total').notNull(),
  reason: text('reason'),
  changedBy: uuid('changed_by'),
  changedAt: timestamp('changed_at').defaultNow().notNull(),
});

export const studentResults = pgTable(
  'student_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => academicTerms.id, { onDelete: 'restrict' }),
    totalMarks: doublePrecision('total_marks').notNull(),
    averageMark: doublePrecision('average_mark').notNull(),
    subjectsCompleted: integer('subjects_completed').notNull(),
    conduct: text('conduct').notNull().default('Respectful and disciplined'),
    punctuality: text('punctuality').notNull().default('Punctual and regular'),
    classParticipation: text('class_participation').notNull().default('Active in class discussions'),
    teacherRemarks: text('teacher_remarks'),
    headteacherRemarks: text('headteacher_remarks'),
    status: text('status').notNull().default('draft'), // draft | approved | published
    snapshotVersion: integer('snapshot_version').notNull().default(1),
    calculatedAt: timestamp('calculated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_results_unique_idx').on(table.studentId, table.termId),
  ]
);

export const bestSixResults = pgTable(
  'best_six_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => academicTerms.id, { onDelete: 'restrict' }),
    isEligible: boolean('is_eligible').notNull().default(false),
    ineligibleReason: text('ineligible_reason'),
    coreSubjectsJson: jsonb('core_subjects_json').$type<any[]>().notNull(),
    bestAdditionalJson: jsonb('best_additional_json').$type<any[]>().notNull(),
    excludedSubjectsJson: jsonb('excluded_subjects_json').$type<any[]>().notNull(),
    aggregateScore: integer('aggregate_score'),
    tieBreakerTotalScore: doublePrecision('tie_breaker_total_score').notNull().default(0),
    sourceVersion: integer('source_version').notNull().default(1),
    calculatedAt: timestamp('calculated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('best_six_unique_idx').on(table.studentId, table.termId),
  ]
);

export const studentRankings = pgTable(
  'student_rankings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => academicTerms.id, { onDelete: 'restrict' }),
    bestSixClassPosition: integer('best_six_class_position'),
    bestSixSchoolPosition: integer('best_six_school_position'),
    bestSixAggregate: integer('best_six_aggregate'),
    totalScoreClassPosition: integer('total_score_class_position'),
    totalScoreSchoolPosition: integer('total_score_school_position'),
    totalMarks: doublePrecision('total_marks').notNull().default(0),
    classSize: integer('class_size').notNull().default(0),
    schoolSize: integer('school_size').notNull().default(0),
    snapshotVersion: integer('snapshot_version').notNull().default(1),
    calculatedAt: timestamp('calculated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_rankings_unique_idx').on(table.studentId, table.termId),
  ]
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => academicTerms.id, { onDelete: 'restrict' }),
    attendanceDate: text('attendance_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull(), // present | absent | late | excused
    notes: text('notes'),
    recordedBy: uuid('recorded_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('attendance_unique_day_idx').on(table.studentId, table.attendanceDate),
    index('attendance_class_date_idx').on(table.classId, table.attendanceDate),
  ]
);

export const reportPublications = pgTable('report_publications', {
  id: uuid('id').defaultRandom().primaryKey(),
  academicYearId: uuid('academic_year_id')
    .notNull()
    .references(() => academicYears.id, { onDelete: 'cascade' }),
  termId: uuid('term_id')
    .notNull()
    .references(() => academicTerms.id, { onDelete: 'cascade' }),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
  snapshotVersion: integer('snapshot_version').notNull().default(1),
  status: text('status').notNull().default('published'), // published | unpublished
  publishedBy: uuid('published_by'),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  notes: text('notes'),
});

export const reportCards = pgTable(
  'report_cards',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'restrict' }),
    academicYearId: uuid('academic_year_id')
      .notNull()
      .references(() => academicYears.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => academicTerms.id, { onDelete: 'restrict' }),
    publicationId: uuid('publication_id').references(() => reportPublications.id, {
      onDelete: 'set null',
    }),
    templateStyle: text('template_style').notNull().default('classic_royal'),
    payloadJson: jsonb('payload_json').$type<Record<string, any>>().notNull(),
    isPublished: boolean('is_published').notNull().default(false),
    generatedAt: timestamp('generated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('report_cards_student_term_idx').on(table.studentId, table.termId),
  ]
);

export const whatsappDeliveryLogs = pgTable('whatsapp_delivery_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  studentId: uuid('student_id')
    .notNull()
    .references(() => students.id, { onDelete: 'cascade' }),
  parentPhone: text('parent_phone').notNull(),
  academicYearId: uuid('academic_year_id')
    .notNull()
    .references(() => academicYears.id, { onDelete: 'cascade' }),
  termId: uuid('term_id')
    .notNull()
    .references(() => academicTerms.id, { onDelete: 'cascade' }),
  status: text('status').notNull(), // queued | sent | delivered | failed | not_configured | auth_error
  providerMessageId: text('provider_message_id'),
  errorMessage: text('error_message'),
  retryCount: integer('retry_count').notNull().default(0),
  sentBy: uuid('sent_by'),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
});

export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'cascade' }),
  studentId: uuid('student_id').references(() => students.id, { onDelete: 'cascade' }),
  whatsappEnabled: boolean('whatsapp_enabled').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  reportPublishedAlert: boolean('report_published_alert').notNull().default(true),
  attendanceAlert: boolean('attendance_alert').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const schoolSettings = pgTable('school_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  schoolName: text('school_name').notNull().default('POLICE DEPOT 1 JHS'),
  schoolLocation: text('school_location')
    .notNull()
    .default('Accra–Tesano, Greater Accra, Ghana'),
  motto: text('motto').notNull().default('Discipline, Knowledge & Excellence'),
  phone: text('phone').default('+233 30 000 0000'),
  email: text('email').default('office@policedepot1jhs.edu.gh'),
  logoDataUrl: text('logo_data_url'),
  headteacherName: text('headteacher_name').notNull().default('Headteacher'),
  reportTemplate: text('report_template').notNull().default('classic_royal'),
  showBestSixOnReport: boolean('show_best_six_on_report').notNull().default(true),
  showSchoolWideRank: boolean('show_school_wide_rank').notNull().default(true),
  passMarkThreshold: integer('pass_mark_threshold').notNull().default(50),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorProfileId: uuid('actor_profile_id'),
    actorEmail: text('actor_email'),
    actorRole: text('actor_role'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    details: jsonb('details').$type<Record<string, any>>(),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

// Relations
export const profilesRelations = relations(profiles, ({ many }) => ({
  roles: many(userRoles),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  profile: one(profiles, {
    fields: [userRoles.profileId],
    references: [profiles.id],
  }),
}));

export const classesRelations = relations(classes, ({ many }) => ({
  students: many(students),
}));

export const studentsRelations = relations(students, ({ one }) => ({
  studentClass: one(classes, {
    fields: [students.classId],
    references: [classes.id],
  }),
}));

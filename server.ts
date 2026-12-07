import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  academicTerms,
  academicYears,
  assessmentComponents,
  attendanceRecords,
  auditLogs,
  bestSixResults,
  classes,
  classSubjects,
  gradeBoundaries,
  gradingScales,
  notificationPreferences,
  parents,
  parentStudentLinks,
  profiles,
  reportCards,
  reportPublications,
  schoolSettings,
  scoreModificationHistory,
  streams,
  studentAssessments,
  studentClassHistory,
  studentRankings,
  studentResults,
  students,
  subjects,
  teacherAssignments,
  userRoles,
  whatsappDeliveryLogs,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { AuthRequest, recordAuditLog, requireAuth, requireRole } from './src/middleware/auth.ts';
import {
  calculateWeightedSubjectScore,
  evaluateGrade,
  normalizeGhanaPhone,
} from './src/services/academicEngine.ts';
import { publishTermReports, recalculateTermResults } from './src/services/recalculationService.ts';
import { dispatchWhatsAppReport, getWhatsAppStatus } from './src/services/whatsappService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '4mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'depot-scholar360' });
});

// Public institutional branding for login screen (no PII)
app.get('/api/public/school', async (_req, res) => {
  try {
    await ensureDatabaseSeeded();
    const [settings] = await db.select().from(schoolSettings).limit(1);
    res.json({
      schoolName: settings?.schoolName ?? 'POLICE DEPOT 1 JHS',
      schoolLocation: settings?.schoolLocation ?? 'Accra–Tesano, Greater Accra, Ghana',
      motto: settings?.motto ?? 'Discipline, Knowledge & Excellence',
      logoDataUrl: settings?.logoDataUrl ?? null,
    });
  } catch (error) {
    console.error('Failed to fetch public school branding:', error);
    res.status(500).json({ error: 'Unable to load school information.' });
  }
});

// Helper: resolve authorized student IDs for current user
async function getAuthorizedStudentIds(authUser: NonNullable<AuthRequest['authUser']>): Promise<string[] | 'ALL'> {
  const role = authUser.effectiveRole;
  if (role === 'super_admin' || role === 'school_admin') {
    return 'ALL';
  }
  if (role === 'teacher') {
    if (authUser.isPreviewMode) {
      // In Super Admin preview mode, show first teacher's assigned classes
      const allAssigns = await db.select().from(teacherAssignments).limit(12);
      const classIds = [...new Set(allAssigns.map((a) => a.classId))];
      if (classIds.length === 0) return [];
      const classStudents = await db
        .select({ id: students.id })
        .from(students)
        .where(inArray(students.classId, classIds));
      return classStudents.map((s) => s.id);
    }
    const assigns = await db
      .select()
      .from(teacherAssignments)
      .where(eq(teacherAssignments.teacherProfileId, authUser.profileId));
    const classIds = [...new Set(assigns.map((a) => a.classId))];
    if (classIds.length === 0) return [];
    const classStudents = await db
      .select({ id: students.id })
      .from(students)
      .where(inArray(students.classId, classIds));
    return classStudents.map((s) => s.id);
  }
  if (role === 'student') {
    if (authUser.isPreviewMode) {
      const demo = await db.select({ id: students.id }).from(students).limit(1);
      return demo.map((d) => d.id);
    }
    const selfRows = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.profileId, authUser.profileId));
    return selfRows.map((s) => s.id);
  }
  if (role === 'parent') {
    if (authUser.isPreviewMode) {
      const demoLinks = await db
        .select({ studentId: parentStudentLinks.studentId })
        .from(parentStudentLinks)
        .where(eq(parentStudentLinks.verified, true));
      return demoLinks.map((l) => l.studentId);
    }
    const parentRows = await db
      .select()
      .from(parents)
      .where(eq(parents.profileId, authUser.profileId));
    if (parentRows.length === 0) return [];
    const links = await db
      .select()
      .from(parentStudentLinks)
      .where(
        and(
          inArray(
            parentStudentLinks.parentId,
            parentRows.map((p) => p.id)
          ),
          eq(parentStudentLinks.verified, true)
        )
      );
    return links.map((l) => l.studentId);
  }
  return [];
}

// Current user context
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const assigns = await db
      .select()
      .from(teacherAssignments)
      .where(eq(teacherAssignments.teacherProfileId, authUser.profileId));

    const [settings] = await db.select().from(schoolSettings).limit(1);
    const years = await db.select().from(academicYears).orderBy(desc(academicYears.createdAt));
    const terms = await db.select().from(academicTerms).orderBy(asc(academicTerms.termNumber));

    res.json({
      profileId: authUser.profileId,
      email: authUser.email,
      fullName: authUser.fullName,
      roles: authUser.roles,
      effectiveRole: authUser.effectiveRole,
      isPreviewMode: authUser.isPreviewMode,
      status: authUser.status,
      teacherAssignments: assigns,
      schoolSettings: settings,
      academicYears: years,
      academicTerms: terms,
    });
  } catch (error) {
    console.error('Error in /api/auth/me:', error);
    res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

app.post('/api/auth/login-audit', requireAuth, async (req: AuthRequest, res) => {
  const authUser = req.authUser!;
  await recordAuditLog({
    actorProfileId: authUser.profileId,
    actorEmail: authUser.email,
    actorRole: authUser.effectiveRole,
    action: 'USER_LOGIN',
    entityType: 'profile',
    entityId: authUser.profileId,
    details: { method: 'Google OAuth (Firebase)' },
    ipAddress: req.ip,
  });
  res.json({ recorded: true });
});

// ==========================================
// USERS, ROLES & PARENT LINKS
// ==========================================
app.get(
  '/api/users',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (_req, res) => {
    try {
      const allProfiles = await db.select().from(profiles).orderBy(asc(profiles.fullName));
      const allRoles = await db.select().from(userRoles);
      const allParents = await db.select().from(parents);
      const allLinks = await db.select().from(parentStudentLinks);
      const allStudents = await db.select().from(students);

      const rolesMap = new Map<string, string[]>();
      for (const r of allRoles) {
        const arr = rolesMap.get(r.profileId) ?? [];
        arr.push(r.role);
        rolesMap.set(r.profileId, arr);
      }

      const users = allProfiles.map((p) => ({
        ...p,
        roles: rolesMap.get(p.id) ?? [],
      }));

      res.json({ users, parents: allParents, parentLinks: allLinks, students: allStudents });
    } catch (error) {
      console.error('Failed to load users:', error);
      res.status(500).json({ error: 'Failed to load user directory.' });
    }
  }
);

app.post(
  '/api/users',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { email, fullName, phone, role } = req.body;
      if (!email || !fullName || !role) {
        return res.status(400).json({ error: 'Email, full name, and role are required.' });
      }
      if (role === 'super_admin' && req.authUser!.effectiveRole !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Administrator can assign Super Admin role.' });
      }

      const normalizedEmail = String(email).toLowerCase().trim();
      const [created] = await db
        .insert(profiles)
        .values({
          email: normalizedEmail,
          fullName: String(fullName).trim(),
          phone: phone ? String(phone).trim() : null,
          status: 'active',
        })
        .returning();

      await db.insert(userRoles).values({
        profileId: created.id,
        role,
        assignedBy: req.authUser!.profileId,
      });

      if (role === 'parent') {
        await db.insert(parents).values({
          profileId: created.id,
          fullName: created.fullName,
          email: created.email,
          phone: created.phone,
          whatsappPhone: created.phone,
          consentWhatsapp: true,
        });
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'CREATE_USER',
        entityType: 'profile',
        entityId: created.id,
        details: { email: normalizedEmail, role },
      });

      res.status(201).json({ user: { ...created, roles: [role] } });
    } catch (error: any) {
      console.error('Failed to create user:', error);
      if (error?.code === '23505') {
        return res.status(409).json({ error: 'A user with this email already exists.' });
      }
      res.status(500).json({ error: 'Failed to create user account.' });
    }
  }
);

app.patch(
  '/api/users/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const targetId = String(req.params.id);
      const { status, role, fullName, phone } = req.body;

      if (role === 'super_admin' && req.authUser!.effectiveRole !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Administrator can grant Super Admin role.' });
      }

      const [updated] = await db
        .update(profiles)
        .set({
          ...(status ? { status } : {}),
          ...(fullName ? { fullName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, targetId))
        .returning();

      if (!updated) return res.status(404).json({ error: 'User not found.' });

      if (role) {
        await db.delete(userRoles).where(eq(userRoles.profileId, targetId));
        await db.insert(userRoles).values({
          profileId: targetId,
          role,
          assignedBy: req.authUser!.profileId,
        });
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'UPDATE_USER',
        entityType: 'profile',
        entityId: targetId,
        details: { status, role },
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Failed to update user:', error);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  }
);

app.post(
  '/api/parent-links',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { parentId, studentId, relationship } = req.body;
      if (!parentId || !studentId) {
        return res.status(400).json({ error: 'Parent and student are required.' });
      }
      const [link] = await db
        .insert(parentStudentLinks)
        .values({
          parentId,
          studentId,
          relationship: relationship || 'Parent/Guardian',
          verified: true,
          verifiedBy: req.authUser!.profileId,
        })
        .onConflictDoUpdate({
          target: [parentStudentLinks.parentId, parentStudentLinks.studentId],
          set: { verified: true, relationship: relationship || 'Parent/Guardian' },
        })
        .returning();

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'LINK_PARENT_STUDENT',
        entityType: 'parent_student_links',
        entityId: link.id,
        details: { parentId, studentId },
      });

      res.status(201).json({ link });
    } catch (error) {
      console.error('Failed to link parent and student:', error);
      res.status(500).json({ error: 'Failed to link parent and student.' });
    }
  }
);

app.delete(
  '/api/parent-links/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      await db.delete(parentStudentLinks).where(eq(parentStudentLinks.id, String(req.params.id)));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to remove parent link:', error);
      res.status(500).json({ error: 'Failed to unlink parent.' });
    }
  }
);

// ==========================================
// INSTITUTIONAL SETTINGS
// ==========================================
app.get('/api/settings', requireAuth, async (_req, res) => {
  try {
    const [settings] = await db.select().from(schoolSettings).limit(1);
    res.json({ settings });
  } catch (error) {
    console.error('Failed to fetch settings:', error);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

app.patch(
  '/api/settings',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const {
        schoolName,
        schoolLocation,
        motto,
        phone,
        email,
        logoDataUrl,
        headteacherName,
        reportTemplate,
        showBestSixOnReport,
        showSchoolWideRank,
        passMarkThreshold,
      } = req.body;

      // Validate logoDataUrl strictly (no SVG or javascript: XSS)
      if (logoDataUrl !== undefined && logoDataUrl !== null && logoDataUrl !== '') {
        const isSafeImage = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
          String(logoDataUrl)
        );
        if (!isSafeImage) {
          return res.status(400).json({
            error: 'Logo must be a valid PNG, JPEG, or WebP image.',
          });
        }
        if (String(logoDataUrl).length > 1_500_000) {
          return res.status(400).json({ error: 'Logo image exceeds 1MB limit.' });
        }
      }

      const [existing] = await db.select().from(schoolSettings).limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'School settings record not found.' });
      }

      const [updated] = await db
        .update(schoolSettings)
        .set({
          ...(schoolName !== undefined ? { schoolName } : {}),
          ...(schoolLocation !== undefined ? { schoolLocation } : {}),
          ...(motto !== undefined ? { motto } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(email !== undefined ? { email } : {}),
          ...(logoDataUrl !== undefined ? { logoDataUrl } : {}),
          ...(headteacherName !== undefined ? { headteacherName } : {}),
          ...(reportTemplate !== undefined ? { reportTemplate } : {}),
          ...(showBestSixOnReport !== undefined ? { showBestSixOnReport } : {}),
          ...(showSchoolWideRank !== undefined ? { showSchoolWideRank } : {}),
          ...(passMarkThreshold !== undefined
            ? { passMarkThreshold: Number(passMarkThreshold) }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(schoolSettings.id, existing.id))
        .returning();

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'UPDATE_SCHOOL_SETTINGS',
        entityType: 'school_settings',
        entityId: updated.id,
        details: { schoolName: updated.schoolName, reportTemplate: updated.reportTemplate },
      });

      res.json({ settings: updated });
    } catch (error) {
      console.error('Failed to update settings:', error);
      res.status(500).json({ error: 'Failed to update institutional settings.' });
    }
  }
);

// ==========================================
// ACADEMIC CALENDAR & TERMS
// ==========================================
app.get('/api/academic/calendar', requireAuth, async (_req, res) => {
  try {
    const years = await db.select().from(academicYears).orderBy(desc(academicYears.name));
    const terms = await db.select().from(academicTerms).orderBy(asc(academicTerms.termNumber));
    res.json({ years, terms });
  } catch (error) {
    console.error('Failed to load academic calendar:', error);
    res.status(500).json({ error: 'Failed to load academic calendar.' });
  }
});

app.post(
  '/api/academic/years',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { name, startDate, endDate, setCurrent } = req.body;
      if (!name || !startDate || !endDate) {
        return res.status(400).json({ error: 'Academic year name, start date, and end date are required.' });
      }

      if (setCurrent) {
        await db.update(academicYears).set({ isCurrent: false });
      }

      const [year] = await db
        .insert(academicYears)
        .values({
          name: String(name).trim(),
          startDate,
          endDate,
          isCurrent: Boolean(setCurrent),
          status: 'active',
        })
        .returning();

      // Auto-provision 3 standard Ghanaian JHS terms for the new academic year
      const createdTerms = await db
        .insert(academicTerms)
        .values([
          { academicYearId: year.id, name: 'First Term', termNumber: 1, isCurrent: Boolean(setCurrent) },
          { academicYearId: year.id, name: 'Second Term', termNumber: 2, isCurrent: false },
          { academicYearId: year.id, name: 'Third Term', termNumber: 3, isCurrent: false },
        ])
        .returning();

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'CREATE_ACADEMIC_YEAR',
        entityType: 'academic_years',
        entityId: year.id,
        details: { name: year.name },
      });

      res.status(201).json({ year, terms: createdTerms });
    } catch (error: any) {
      console.error('Failed to create academic year:', error);
      if (error?.code === '23505') {
        return res.status(409).json({ error: 'Academic year already exists.' });
      }
      res.status(500).json({ error: 'Failed to create academic year.' });
    }
  }
);

app.patch(
  '/api/academic/terms/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const termId = String(req.params.id);
      const body = req.body;

      if (body.isCurrent === true) {
        await db.update(academicTerms).set({ isCurrent: false });
      }

      const updateFields: any = {};
      const allowed = [
        'openingDate',
        'closingDate',
        'examStartDate',
        'examEndDate',
        'scoreSubmissionDeadline',
        'resultApprovalDeadline',
        'publicationDate',
        'nextTermReopeningDate',
        'isCurrent',
        'isLocked',
      ];
      for (const k of allowed) {
        if (body[k] !== undefined) updateFields[k] = body[k];
      }
      if (body.isLocked === true) {
        updateFields.lockedAt = new Date();
        updateFields.lockedBy = req.authUser!.profileId;
      } else if (body.isLocked === false) {
        updateFields.lockedAt = null;
        updateFields.lockedBy = null;
      }

      const [updated] = await db
        .update(academicTerms)
        .set(updateFields)
        .where(eq(academicTerms.id, termId))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Term not found.' });

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: body.isLocked !== undefined ? (body.isLocked ? 'LOCK_TERM' : 'REOPEN_TERM') : 'UPDATE_TERM',
        entityType: 'academic_terms',
        entityId: termId,
        details: updateFields,
      });

      res.json({ term: updated });
    } catch (error) {
      console.error('Failed to update term:', error);
      res.status(500).json({ error: 'Failed to update academic term.' });
    }
  }
);

// ==========================================
// CLASSES & STREAMS
// ==========================================
app.get('/api/classes', requireAuth, async (_req, res) => {
  try {
    const allClasses = await db.select().from(classes).orderBy(asc(classes.name));
    const allStreams = await db.select().from(streams).orderBy(asc(streams.code));
    const allStudents = await db.select().from(students).where(eq(students.status, 'active'));
    const allProfiles = await db.select().from(profiles);
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const counts = new Map<string, number>();
    for (const s of allStudents) {
      counts.set(s.classId, (counts.get(s.classId) ?? 0) + 1);
    }

    const enriched = allClasses.map((c) => ({
      ...c,
      studentCount: counts.get(c.id) ?? 0,
      classTeacherName: c.classTeacherProfileId
        ? profileMap.get(c.classTeacherProfileId)?.fullName ?? null
        : null,
    }));

    res.json({ classes: enriched, streams: allStreams });
  } catch (error) {
    console.error('Failed to load classes:', error);
    res.status(500).json({ error: 'Failed to load classes.' });
  }
});

app.post(
  '/api/classes',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { level, stream, capacity, classTeacherProfileId } = req.body;
      if (!level || !stream) {
        return res.status(400).json({ error: 'Level (e.g. JHS 1) and Stream (e.g. C) are required.' });
      }
      const cleanStream = String(stream).trim().toUpperCase();
      const className = `${String(level).trim()} ${cleanStream}`.replace(/\s+([A-Z])$/, '$1');

      await db
        .insert(streams)
        .values({ code: cleanStream, name: `Stream ${cleanStream}`, isActive: true })
        .onConflictDoNothing();

      const [currentYear] = await db
        .select()
        .from(academicYears)
        .where(eq(academicYears.isCurrent, true))
        .limit(1);

      const [created] = await db
        .insert(classes)
        .values({
          name: className,
          level: String(level).trim(),
          stream: cleanStream,
          academicYearId: currentYear?.id ?? null,
          classTeacherProfileId: classTeacherProfileId || null,
          capacity: Number(capacity) || 45,
          isArchived: false,
        })
        .returning();

      // Automatically link active subjects to new class
      const activeSubjects = await db.select().from(subjects).where(eq(subjects.isActive, true));
      if (activeSubjects.length > 0) {
        await db.insert(classSubjects).values(
          activeSubjects.map((sub) => ({
            classId: created.id,
            subjectId: sub.id,
            isActive: true,
          }))
        );
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'CREATE_CLASS',
        entityType: 'classes',
        entityId: created.id,
        details: { name: created.name },
      });

      res.status(201).json({ classRecord: created });
    } catch (error: any) {
      console.error('Failed to create class:', error);
      if (error?.code === '23505') {
        return res.status(409).json({ error: 'Class already exists.' });
      }
      res.status(500).json({ error: 'Failed to create class.' });
    }
  }
);

app.patch(
  '/api/classes/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const classId = String(req.params.id);
      const { classTeacherProfileId, capacity, isArchived, name } = req.body;
      const [updated] = await db
        .update(classes)
        .set({
          ...(classTeacherProfileId !== undefined ? { classTeacherProfileId: classTeacherProfileId || null } : {}),
          ...(capacity !== undefined ? { capacity: Number(capacity) } : {}),
          ...(isArchived !== undefined ? { isArchived: Boolean(isArchived) } : {}),
          ...(name !== undefined ? { name: String(name).trim() } : {}),
        })
        .where(eq(classes.id, classId))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Class not found.' });
      res.json({ classRecord: updated });
    } catch (error) {
      console.error('Failed to update class:', error);
      res.status(500).json({ error: 'Failed to update class.' });
    }
  }
);

// ==========================================
// SUBJECTS & TEACHER ASSIGNMENTS
// ==========================================
app.get('/api/subjects', requireAuth, async (_req, res) => {
  try {
    const allSubjects = await db.select().from(subjects).orderBy(desc(subjects.isCore), asc(subjects.name));
    const allClassSubjects = await db.select().from(classSubjects);
    const allAssigns = await db.select().from(teacherAssignments);
    const allProfiles = await db.select().from(profiles);
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const teachers = allProfiles.map((p) => ({ id: p.id, fullName: p.fullName, email: p.email }));

    res.json({
      subjects: allSubjects,
      classSubjects: allClassSubjects,
      teacherAssignments: allAssigns.map((a) => ({
        ...a,
        teacherName: profileMap.get(a.teacherProfileId)?.fullName ?? 'Unassigned',
      })),
      teachers,
    });
  } catch (error) {
    console.error('Failed to fetch subjects:', error);
    res.status(500).json({ error: 'Failed to load subjects.' });
  }
});

app.post(
  '/api/subjects',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { code, name, category, isCore, isBestSixEligible } = req.body;
      if (!code || !name) {
        return res.status(400).json({ error: 'Subject code and name are required.' });
      }
      const [created] = await db
        .insert(subjects)
        .values({
          code: String(code).trim().toUpperCase(),
          name: String(name).trim(),
          category: isCore ? 'CORE' : category || 'ADDITIONAL',
          isCore: Boolean(isCore),
          isBestSixEligible: isBestSixEligible !== undefined ? Boolean(isBestSixEligible) : true,
          isActive: true,
        })
        .returning();

      const activeClasses = await db.select().from(classes).where(eq(classes.isArchived, false));
      if (activeClasses.length > 0) {
        await db.insert(classSubjects).values(
          activeClasses.map((c) => ({
            classId: c.id,
            subjectId: created.id,
            isActive: true,
          }))
        );
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'CREATE_SUBJECT',
        entityType: 'subjects',
        entityId: created.id,
        details: { code: created.code, name: created.name, isCore: created.isCore },
      });

      res.status(201).json({ subject: created });
    } catch (error: any) {
      console.error('Failed to create subject:', error);
      if (error?.code === '23505') {
        return res.status(409).json({ error: 'A subject with that code or name already exists.' });
      }
      res.status(500).json({ error: 'Failed to create subject.' });
    }
  }
);

app.patch(
  '/api/subjects/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const subjectId = String(req.params.id);
      const { code, name, isCore, isBestSixEligible, isActive } = req.body;
      const [updated] = await db
        .update(subjects)
        .set({
          ...(code !== undefined ? { code: String(code).trim().toUpperCase() } : {}),
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(isCore !== undefined
            ? { isCore: Boolean(isCore), category: Boolean(isCore) ? 'CORE' : 'ADDITIONAL' }
            : {}),
          ...(isBestSixEligible !== undefined ? { isBestSixEligible: Boolean(isBestSixEligible) } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        })
        .where(eq(subjects.id, subjectId))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Subject not found.' });

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'UPDATE_SUBJECT',
        entityType: 'subjects',
        entityId: subjectId,
        details: { isCore: updated.isCore, isActive: updated.isActive, isBestSixEligible: updated.isBestSixEligible },
      });

      res.json({ subject: updated });
    } catch (error) {
      console.error('Failed to update subject:', error);
      res.status(500).json({ error: 'Failed to update subject.' });
    }
  }
);

app.post(
  '/api/teacher-assignments',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { teacherProfileId, classId, subjectId, academicYearId, isClassTeacher } = req.body;
      if (!teacherProfileId || !classId || !subjectId) {
        return res.status(400).json({ error: 'Teacher, class, and subject are required.' });
      }
      let yearId = academicYearId;
      if (!yearId) {
        const [yr] = await db
          .select()
          .from(academicYears)
          .where(eq(academicYears.isCurrent, true))
          .limit(1);
        yearId = yr?.id;
      }

      const [assignment] = await db
        .insert(teacherAssignments)
        .values({
          teacherProfileId,
          classId,
          subjectId,
          academicYearId: yearId,
          isClassTeacher: Boolean(isClassTeacher),
        })
        .onConflictDoUpdate({
          target: [
            teacherAssignments.teacherProfileId,
            teacherAssignments.classId,
            teacherAssignments.subjectId,
            teacherAssignments.academicYearId,
          ],
          set: { isClassTeacher: Boolean(isClassTeacher) },
        })
        .returning();

      res.status(201).json({ assignment });
    } catch (error) {
      console.error('Failed to assign teacher:', error);
      res.status(500).json({ error: 'Failed to save teacher assignment.' });
    }
  }
);

app.delete(
  '/api/teacher-assignments/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      await db.delete(teacherAssignments).where(eq(teacherAssignments.id, String(req.params.id)));
      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to delete assignment:', error);
      res.status(500).json({ error: 'Failed to remove assignment.' });
    }
  }
);

// ==========================================
// STUDENTS (INDIVIDUAL, BULK IMPORT, TRANSFER, HISTORY)
// ==========================================
app.get('/api/students', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const allowedIds = await getAuthorizedStudentIds(authUser);

    const allClasses = await db.select().from(classes);
    const classMap = new Map(allClasses.map((c) => [c.id, c]));

    let studentRows = await db.select().from(students).orderBy(asc(students.fullName));
    if (allowedIds !== 'ALL') {
      const idSet = new Set(allowedIds);
      studentRows = studentRows.filter((s) => idSet.has(s.id));
    }

    const enriched = studentRows.map((s) => ({
      ...s,
      className: classMap.get(s.classId)?.name ?? 'Unassigned',
      level: classMap.get(s.classId)?.level ?? '',
    }));

    res.json({ students: enriched });
  } catch (error) {
    console.error('Failed to load students:', error);
    res.status(500).json({ error: 'Failed to load students.' });
  }
});

app.post(
  '/api/students',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const {
        admissionNumber,
        fullName,
        gender,
        dateOfBirth,
        classId,
        academicYearId,
        guardianName,
        guardianPhone,
        whatsappPhone,
        guardianEmail,
        residentialAddress,
        enrollmentDate,
        photoUrl,
      } = req.body;

      if (!admissionNumber || !fullName || !gender || !classId) {
        return res.status(400).json({
          error: 'Admission number, full name, gender, and class are required.',
        });
      }

      if (photoUrl) {
        const validImg = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
          String(photoUrl)
        );
        if (!validImg) {
          return res.status(400).json({ error: 'Student photo must be PNG, JPEG, or WebP.' });
        }
      }

      let yearId = academicYearId;
      if (!yearId) {
        const [yr] = await db
          .select()
          .from(academicYears)
          .where(eq(academicYears.isCurrent, true))
          .limit(1);
        yearId = yr?.id;
      }

      const phoneFormatted = whatsappPhone
        ? normalizeGhanaPhone(whatsappPhone).formatted || whatsappPhone
        : guardianPhone
          ? normalizeGhanaPhone(guardianPhone).formatted || guardianPhone
          : null;

      const [created] = await db
        .insert(students)
        .values({
          admissionNumber: String(admissionNumber).trim().toUpperCase(),
          fullName: String(fullName).trim(),
          gender,
          dateOfBirth: dateOfBirth || null,
          classId,
          academicYearId: yearId,
          photoUrl: photoUrl || null,
          guardianName: guardianName || null,
          guardianPhone: guardianPhone || null,
          whatsappPhone: phoneFormatted,
          guardianEmail: guardianEmail || null,
          residentialAddress: residentialAddress || null,
          enrollmentDate: enrollmentDate || new Date().toISOString().slice(0, 10),
          status: 'active',
        })
        .returning();

      await db.insert(notificationPreferences).values({
        studentId: created.id,
        whatsappEnabled: true,
        emailEnabled: false,
      });

      await db.insert(studentClassHistory).values({
        studentId: created.id,
        fromClassId: null,
        toClassId: classId,
        academicYearId: yearId,
        transferDate: new Date().toISOString().slice(0, 10),
        reason: 'Initial enrollment',
        recordedBy: req.authUser!.profileId,
      });

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'REGISTER_STUDENT',
        entityType: 'students',
        entityId: created.id,
        details: { admissionNumber: created.admissionNumber, fullName: created.fullName },
      });

      res.status(201).json({ student: created });
    } catch (error: any) {
      console.error('Failed to register student:', error);
      if (error?.code === '23505') {
        return res.status(409).json({
          error: 'Admission number already exists. Admission numbers must be unique.',
        });
      }
      res.status(500).json({ error: 'Failed to register student.' });
    }
});

app.patch(
  '/api/students/:id',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id);
      const body = req.body;
      const updateData: any = { updatedAt: new Date() };
      const fields = [
        'fullName',
        'gender',
        'dateOfBirth',
        'guardianName',
        'guardianPhone',
        'whatsappPhone',
        'guardianEmail',
        'residentialAddress',
        'status',
      ];
      for (const f of fields) {
        if (body[f] !== undefined) updateData[f] = body[f];
      }

      const [updated] = await db
        .update(students)
        .set(updateData)
        .where(eq(students.id, id))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Student not found.' });
      res.json({ student: updated });
    } catch (error) {
      console.error('Failed to update student:', error);
      res.status(500).json({ error: 'Failed to update student.' });
    }
  }
);

app.post(
  '/api/students/:id/transfer',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const studentId = String(req.params.id);
      const { toClassId, reason } = req.body;
      if (!toClassId) return res.status(400).json({ error: 'Target class is required.' });

      const [existing] = await db
        .select()
        .from(students)
        .where(eq(students.id, studentId))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Student not found.' });

      const [updated] = await db
        .update(students)
        .set({ classId: toClassId, updatedAt: new Date() })
        .where(eq(students.id, studentId))
        .returning();

      await db.insert(studentClassHistory).values({
        studentId,
        fromClassId: existing.classId,
        toClassId,
        academicYearId: existing.academicYearId,
        transferDate: new Date().toISOString().slice(0, 10),
        reason: reason || 'Class transfer',
        recordedBy: req.authUser!.profileId,
      });

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'TRANSFER_STUDENT',
        entityType: 'students',
        entityId: studentId,
        details: { fromClassId: existing.classId, toClassId, reason },
      });

      res.json({ student: updated });
    } catch (error) {
      console.error('Failed to transfer student:', error);
      res.status(500).json({ error: 'Failed to transfer student.' });
    }
  }
);

app.post(
  '/api/students/bulk-import',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { rows, mode = 'validate', duplicateStrategy = 'skip' } = req.body;
      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'No rows provided for import.' });
      }

      const allClasses = await db.select().from(classes);
      const classByName = new Map(allClasses.map((c) => [c.name.toUpperCase(), c]));
      const existingStudents = await db.select().from(students);
      const existingByAdm = new Map(
        existingStudents.map((s) => [s.admissionNumber.toUpperCase(), s])
      );
      const [currentYear] = await db
        .select()
        .from(academicYears)
        .where(eq(academicYears.isCurrent, true))
        .limit(1);

      const seenAdmInBatch = new Set<string>();
      const validationReport: any[] = [];
      let validCount = 0;
      let duplicateCount = 0;
      let errorCount = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const adm = String(r.admissionNumber || r.admission_number || '').trim().toUpperCase();
        const fullName = String(r.fullName || r.full_name || '').trim();
        const genderRaw = String(r.gender || '').trim();
        const gender =
          genderRaw.toLowerCase().startsWith('f')
            ? 'Female'
            : genderRaw.toLowerCase().startsWith('m')
              ? 'Male'
              : '';
        const classKey = String(r.className || r.class || '').trim().toUpperCase();
        const matchedClass = classByName.get(classKey);
        const rawPhone = String(r.whatsappPhone || r.guardianPhone || r.phone || '').trim();
        const phoneRes = rawPhone ? normalizeGhanaPhone(rawPhone) : { valid: true, formatted: null };

        const issues: string[] = [];
        if (!adm) issues.push('Missing admission number');
        if (!fullName) issues.push('Missing full name');
        if (!gender) issues.push('Invalid gender (expected Male or Female)');
        if (!matchedClass) issues.push(`Unknown class "${r.className || r.class || ''}"`);
        if (rawPhone && !phoneRes.valid) issues.push(phoneRes.error || 'Invalid phone');

        const isDbDuplicate = adm ? existingByAdm.has(adm) : false;
        const isBatchDuplicate = adm ? seenAdmInBatch.has(adm) : false;
        if (adm) seenAdmInBatch.add(adm);

        if (isBatchDuplicate) issues.push('Duplicate admission number inside uploaded file');

        let status: 'valid' | 'duplicate' | 'error' = 'valid';
        if (issues.length > 0) {
          status = 'error';
          errorCount++;
        } else if (isDbDuplicate) {
          status = 'duplicate';
          duplicateCount++;
        } else {
          validCount++;
        }

        validationReport.push({
          rowIndex: i + 1,
          admissionNumber: adm,
          fullName,
          gender,
          classId: matchedClass?.id ?? null,
          className: matchedClass?.name ?? (r.className || ''),
          guardianName: r.guardianName || '',
          whatsappPhone: phoneRes.formatted || rawPhone || '',
          guardianEmail: r.guardianEmail || '',
          dateOfBirth: r.dateOfBirth || '',
          status,
          issues,
        });
      }

      if (mode === 'validate') {
        return res.json({
          summary: { total: rows.length, validCount, duplicateCount, errorCount },
          rows: validationReport,
        });
      }

      // Commit mode
      let imported = 0;
      let updated = 0;
      let skipped = 0;

      for (const item of validationReport) {
        if (item.status === 'error') {
          skipped++;
          continue;
        }
        if (item.status === 'duplicate') {
          if (duplicateStrategy === 'overwrite') {
            await db
              .update(students)
              .set({
                fullName: item.fullName,
                gender: item.gender,
                classId: item.classId,
                guardianName: item.guardianName || null,
                whatsappPhone: item.whatsappPhone || null,
                guardianPhone: item.whatsappPhone || null,
                guardianEmail: item.guardianEmail || null,
                dateOfBirth: item.dateOfBirth || null,
                updatedAt: new Date(),
              })
              .where(eq(students.admissionNumber, item.admissionNumber));
            updated++;
          } else {
            skipped++;
          }
          continue;
        }

        const [created] = await db
          .insert(students)
          .values({
            admissionNumber: item.admissionNumber,
            fullName: item.fullName,
            gender: item.gender,
            dateOfBirth: item.dateOfBirth || null,
            classId: item.classId,
            academicYearId: currentYear!.id,
            guardianName: item.guardianName || null,
            guardianPhone: item.whatsappPhone || null,
            whatsappPhone: item.whatsappPhone || null,
            guardianEmail: item.guardianEmail || null,
            enrollmentDate: new Date().toISOString().slice(0, 10),
            status: 'active',
          })
          .returning();

        await db.insert(notificationPreferences).values({
          studentId: created.id,
          whatsappEnabled: true,
        });
        imported++;
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'BULK_IMPORT_STUDENTS',
        entityType: 'students',
        details: { imported, updated, skipped },
      });

      res.json({ imported, updated, skipped });
    } catch (error) {
      console.error('Bulk student import failed:', error);
      res.status(500).json({ error: 'Bulk student import failed.' });
    }
  }
);

app.get('/api/students/:id/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const studentId = String(req.params.id);
    const allowedIds = await getAuthorizedStudentIds(req.authUser!);
    if (allowedIds !== 'ALL' && !allowedIds.includes(studentId)) {
      return res.status(403).json({ error: 'Not authorized to view this student history.' });
    }

    const [student] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const classHist = await db
      .select()
      .from(studentClassHistory)
      .where(eq(studentClassHistory.studentId, studentId))
      .orderBy(desc(studentClassHistory.createdAt));

    const results = await db
      .select()
      .from(studentResults)
      .where(eq(studentResults.studentId, studentId));

    const b6 = await db
      .select()
      .from(bestSixResults)
      .where(eq(bestSixResults.studentId, studentId));

    const ranks = await db
      .select()
      .from(studentRankings)
      .where(eq(studentRankings.studentId, studentId));

    const terms = await db.select().from(academicTerms);
    const years = await db.select().from(academicYears);
    const allClasses = await db.select().from(classes);

    res.json({
      student,
      classHistory: classHist,
      termResults: results,
      bestSixResults: b6,
      rankings: ranks,
      terms,
      years,
      classes: allClasses,
    });
  } catch (error) {
    console.error('Failed to fetch student history:', error);
    res.status(500).json({ error: 'Failed to load student academic history.' });
  }
});

// ==========================================
// GRADING & ASSESSMENT CONFIGURATION
// ==========================================
app.get('/api/grading-config', requireAuth, async (_req, res) => {
  try {
    const [scale] = await db
      .select()
      .from(gradingScales)
      .where(eq(gradingScales.isActive, true))
      .limit(1);

    const boundaries = scale
      ? await db
          .select()
          .from(gradeBoundaries)
          .where(eq(gradeBoundaries.scaleId, scale.id))
          .orderBy(asc(gradeBoundaries.gradeValue))
      : [];

    const components = await db
      .select()
      .from(assessmentComponents)
      .orderBy(asc(assessmentComponents.sortOrder));

    res.json({ scale, boundaries, components });
  } catch (error) {
    console.error('Failed to load grading config:', error);
    res.status(500).json({ error: 'Failed to load grading configuration.' });
  }
});

app.put(
  '/api/grading-config/boundaries',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { scaleId, boundaries, passMarkThreshold, tieBreakingPolicy } = req.body;
      if (!Array.isArray(boundaries) || boundaries.length === 0) {
        return res.status(400).json({ error: 'Grade boundaries are required.' });
      }

      // Validate contiguous coverage 0-100 without overlap
      const sorted = [...boundaries].sort((a, b) => a.minMark - b.minMark);
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i].minMark > sorted[i].maxMark) {
          return res.status(400).json({ error: `Invalid range for Grade ${sorted[i].gradeValue}.` });
        }
        if (i > 0 && sorted[i].minMark <= sorted[i - 1].maxMark) {
          return res.status(400).json({ error: 'Grade boundaries must not overlap.' });
        }
      }

      await db
        .update(gradingScales)
        .set({
          ...(passMarkThreshold !== undefined ? { passMarkThreshold: Number(passMarkThreshold) } : {}),
          ...(tieBreakingPolicy ? { tieBreakingPolicy } : {}),
        })
        .where(eq(gradingScales.id, scaleId));

      await db.delete(gradeBoundaries).where(eq(gradeBoundaries.scaleId, scaleId));
      const inserted = await db
        .insert(gradeBoundaries)
        .values(
          boundaries.map((b: any) => ({
            scaleId,
            gradeValue: Number(b.gradeValue),
            minMark: Number(b.minMark),
            maxMark: Number(b.maxMark),
            description: String(b.description),
            remarks: String(b.remarks),
          }))
        )
        .returning();

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'UPDATE_GRADING_BOUNDARIES',
        entityType: 'grading_scales',
        entityId: scaleId,
      });

      res.json({ boundaries: inserted });
    } catch (error) {
      console.error('Failed to update grading boundaries:', error);
      res.status(500).json({ error: 'Failed to update grading boundaries.' });
    }
  }
);

app.put(
  '/api/grading-config/components',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { components } = req.body;
      if (!Array.isArray(components) || components.length === 0) {
        return res.status(400).json({ error: 'Assessment components are required.' });
      }
      const activeSum = components
        .filter((c: any) => c.isActive !== false)
        .reduce((acc: number, c: any) => acc + Number(c.weightPercent), 0);

      if (activeSum !== 100) {
        return res.status(400).json({
          error: `Active assessment component weightings must sum to exactly 100% (got ${activeSum}%).`,
        });
      }

      const [year] = await db
        .select()
        .from(academicYears)
        .where(eq(academicYears.isCurrent, true))
        .limit(1);

      await db.delete(assessmentComponents);
      const inserted = await db
        .insert(assessmentComponents)
        .values(
          components.map((c: any, idx: number) => ({
            academicYearId: year?.id ?? null,
            name: String(c.name).trim(),
            code: String(c.code).trim().toUpperCase(),
            weightPercent: Number(c.weightPercent),
            maxMark: Number(c.maxMark) || 100,
            sortOrder: idx + 1,
            isActive: c.isActive !== false,
          }))
        )
        .returning();

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'UPDATE_ASSESSMENT_COMPONENTS',
        entityType: 'assessment_components',
        details: { components: inserted },
      });

      res.json({ components: inserted });
    } catch (error) {
      console.error('Failed to update assessment components:', error);
      res.status(500).json({ error: 'Failed to update assessment components.' });
    }
  }
);

// ==========================================
// ASSESSMENTS & SCORE ENTRY ENGINE
// ==========================================
app.get('/api/assessments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { termId, classId, subjectId } = req.query as Record<string, string>;

    if (!termId) {
      return res.status(400).json({ error: 'termId is required.' });
    }

    // Teacher assignment check (server-side!)
    if (authUser.effectiveRole === 'teacher' && !authUser.isPreviewMode && classId && subjectId) {
      const assigned = await db
        .select()
        .from(teacherAssignments)
        .where(
          and(
            eq(teacherAssignments.teacherProfileId, authUser.profileId),
            eq(teacherAssignments.classId, classId),
            eq(teacherAssignments.subjectId, subjectId)
          )
        );
      if (assigned.length === 0) {
        return res.status(403).json({
          error: 'Access denied: You are not assigned to teach this subject for the selected class.',
        });
      }
    }

    const conditions = [eq(studentAssessments.termId, termId)];
    if (classId) conditions.push(eq(studentAssessments.classId, classId));
    if (subjectId) conditions.push(eq(studentAssessments.subjectId, subjectId));

    const rows = await db
      .select()
      .from(studentAssessments)
      .where(and(...conditions));

    res.json({ assessments: rows });
  } catch (error) {
    console.error('Failed to load assessments:', error);
    res.status(500).json({ error: 'Failed to load assessment scores.' });
  }
});

app.post(
  '/api/assessments/bulk-save',
  requireAuth,
  requireRole('super_admin', 'school_admin', 'teacher'),
  async (req: AuthRequest, res) => {
    try {
      const authUser = req.authUser!;
      const { termId, classId, subjectId, entries, submitAction = 'draft', reason } = req.body;

      if (!termId || !classId || !subjectId || !Array.isArray(entries)) {
        return res.status(400).json({ error: 'termId, classId, subjectId, and entries are required.' });
      }

      const [term] = await db
        .select()
        .from(academicTerms)
        .where(eq(academicTerms.id, termId))
        .limit(1);
      if (!term) return res.status(404).json({ error: 'Academic term not found.' });
      if (term.isLocked) {
        return res.status(403).json({
          error: `${term.name} is locked. An administrator must reopen the term before scores can be modified.`,
        });
      }

      // Teacher restriction check
      if (authUser.effectiveRole === 'teacher' && !authUser.isPreviewMode) {
        const assigned = await db
          .select()
          .from(teacherAssignments)
          .where(
            and(
              eq(teacherAssignments.teacherProfileId, authUser.profileId),
              eq(teacherAssignments.classId, classId),
              eq(teacherAssignments.subjectId, subjectId)
            )
          );
        if (assigned.length === 0) {
          return res.status(403).json({
            error: 'Access denied: You can only enter scores for your assigned classes and subjects.',
          });
        }
      }

      const components = await db
        .select()
        .from(assessmentComponents)
        .orderBy(asc(assessmentComponents.sortOrder));
      const [scale] = await db
        .select()
        .from(gradingScales)
        .where(eq(gradingScales.isActive, true))
        .limit(1);
      const boundaries = scale
        ? await db.select().from(gradeBoundaries).where(eq(gradeBoundaries.scaleId, scale.id))
        : [];

      const compInputs = components.map((c) => ({
        code: c.code,
        name: c.name,
        weightPercent: c.weightPercent,
        maxMark: c.maxMark,
        isActive: c.isActive,
      }));
      const boundaryInputs = boundaries.map((b) => ({
        gradeValue: b.gradeValue,
        minMark: b.minMark,
        maxMark: b.maxMark,
        description: b.description,
        remarks: b.remarks,
      }));

      const targetStatus = submitAction === 'submit' ? 'submitted' : 'draft';
      const savedRows: any[] = [];

      for (const entry of entries) {
        const { studentId, componentScores } = entry;
        if (!studentId || !componentScores) continue;

        const existingRows = await db
          .select()
          .from(studentAssessments)
          .where(
            and(
              eq(studentAssessments.studentId, studentId),
              eq(studentAssessments.subjectId, subjectId),
              eq(studentAssessments.termId, termId)
            )
          )
          .limit(1);
        const existing = existingRows[0];

        if (
          existing &&
          (existing.status === 'approved' || existing.status === 'published') &&
          authUser.effectiveRole === 'teacher'
        ) {
          return res.status(403).json({
            error: 'Cannot modify approved/published scores directly. Request administrator reopening.',
          });
        }

        const calc = calculateWeightedSubjectScore(componentScores, compInputs);
        const grade = evaluateGrade(calc.totalScore, boundaryInputs);

        if (existing) {
          const [updated] = await db
            .update(studentAssessments)
            .set({
              componentScores,
              weightedCa: calc.weightedCa,
              weightedExam: calc.weightedExam,
              totalScore: calc.totalScore,
              gradeValue: grade.gradeValue,
              remarks: grade.remarks,
              status: targetStatus,
              enteredBy: authUser.profileId,
              version: existing.version + 1,
              updatedAt: new Date(),
            })
            .where(eq(studentAssessments.id, existing.id))
            .returning();

          await db.insert(scoreModificationHistory).values({
            assessmentId: existing.id,
            studentId,
            subjectId,
            termId,
            previousScores: existing.componentScores,
            newScores: componentScores,
            previousTotal: existing.totalScore,
            newTotal: calc.totalScore,
            reason: reason || `Updated (${targetStatus})`,
            changedBy: authUser.profileId,
          });

          savedRows.push(updated);
        } else {
          const [created] = await db
            .insert(studentAssessments)
            .values({
              studentId,
              classId,
              subjectId,
              academicYearId: term.academicYearId,
              termId,
              componentScores,
              weightedCa: calc.weightedCa,
              weightedExam: calc.weightedExam,
              totalScore: calc.totalScore,
              gradeValue: grade.gradeValue,
              remarks: grade.remarks,
              status: targetStatus,
              enteredBy: authUser.profileId,
              version: 1,
            })
            .returning();

          await db.insert(scoreModificationHistory).values({
            assessmentId: created.id,
            studentId,
            subjectId,
            termId,
            previousScores: null,
            newScores: componentScores,
            previousTotal: null,
            newTotal: calc.totalScore,
            reason: reason || `Initial entry (${targetStatus})`,
            changedBy: authUser.profileId,
          });

          savedRows.push(created);
        }
      }

      // Refresh term calculations so draft/submitted previews update accurately
      await recalculateTermResults({ termId, onlyApproved: false });

      await recordAuditLog({
        actorProfileId: authUser.profileId,
        actorEmail: authUser.email,
        actorRole: authUser.effectiveRole,
        action: submitAction === 'submit' ? 'SUBMIT_SCORES' : 'SAVE_DRAFT_SCORES',
        entityType: 'student_assessments',
        details: { termId, classId, subjectId, count: savedRows.length },
      });

      res.json({ saved: savedRows.length, assessments: savedRows });
    } catch (error: any) {
      console.error('Failed to save assessment scores:', error);
      res.status(400).json({ error: error.message || 'Failed to save assessment scores.' });
    }
  }
);

app.post(
  '/api/assessments/approve',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { termId, classId, subjectId } = req.body;
      if (!termId) return res.status(400).json({ error: 'termId is required.' });

      const conditions = [eq(studentAssessments.termId, termId)];
      if (classId) conditions.push(eq(studentAssessments.classId, classId));
      if (subjectId) conditions.push(eq(studentAssessments.subjectId, subjectId));

      await db
        .update(studentAssessments)
        .set({
          status: 'approved',
          approvedBy: req.authUser!.profileId,
          approvedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(...conditions));

      const summary = await recalculateTermResults({ termId, onlyApproved: false });

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'APPROVE_ASSESSMENTS',
        entityType: 'student_assessments',
        details: { termId, classId, subjectId },
      });

      res.json({ approved: true, ...summary });
    } catch (error) {
      console.error('Failed to approve assessments:', error);
      res.status(500).json({ error: 'Failed to approve assessments.' });
    }
  }
);

app.post(
  '/api/assessments/reopen',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { termId, classId, subjectId, reason } = req.body;
      if (!termId) return res.status(400).json({ error: 'termId is required.' });

      const conditions = [eq(studentAssessments.termId, termId)];
      if (classId) conditions.push(eq(studentAssessments.classId, classId));
      if (subjectId) conditions.push(eq(studentAssessments.subjectId, subjectId));

      await db
        .update(studentAssessments)
        .set({ status: 'draft', updatedAt: new Date() })
        .where(and(...conditions));

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'REOPEN_ASSESSMENTS',
        entityType: 'student_assessments',
        details: { termId, classId, subjectId, reason },
      });

      res.json({ reopened: true });
    } catch (error) {
      console.error('Failed to reopen assessments:', error);
      res.status(500).json({ error: 'Failed to reopen assessments.' });
    }
  }
);

app.get(
  '/api/assessments/history',
  requireAuth,
  requireRole('super_admin', 'school_admin', 'teacher'),
  async (req: AuthRequest, res) => {
    try {
      const { termId } = req.query as Record<string, string>;
      const rows = termId
        ? await db
            .select()
            .from(scoreModificationHistory)
            .where(eq(scoreModificationHistory.termId, termId))
            .orderBy(desc(scoreModificationHistory.changedAt))
            .limit(100)
        : await db
            .select()
            .from(scoreModificationHistory)
            .orderBy(desc(scoreModificationHistory.changedAt))
            .limit(100);
      res.json({ history: rows });
    } catch (error) {
      console.error('Failed to fetch score modification history:', error);
      res.status(500).json({ error: 'Failed to load modification history.' });
    }
  }
);

// ==========================================
// RESULTS, BEST SIX, DUAL RANKINGS & PUBLICATION
// ==========================================
app.get('/api/results', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { termId, classId } = req.query as Record<string, string>;
    if (!termId) return res.status(400).json({ error: 'termId is required.' });

    const allowedIds = await getAuthorizedStudentIds(authUser);
    const isRestrictedViewer =
      authUser.effectiveRole === 'student' || authUser.effectiveRole === 'parent';

    const stuRows = await db.select().from(students).where(eq(students.status, 'active'));
    const allClasses = await db.select().from(classes);
    const classMap = new Map(allClasses.map((c) => [c.id, c]));

    const resRows = await db
      .select()
      .from(studentResults)
      .where(eq(studentResults.termId, termId));
    const b6Rows = await db
      .select()
      .from(bestSixResults)
      .where(eq(bestSixResults.termId, termId));
    const rankRows = await db
      .select()
      .from(studentRankings)
      .where(eq(studentRankings.termId, termId));
    const assessRows = await db
      .select()
      .from(studentAssessments)
      .where(eq(studentAssessments.termId, termId));

    const resByStu = new Map(resRows.map((r) => [r.studentId, r]));
    const b6ByStu = new Map(b6Rows.map((b) => [b.studentId, b]));
    const rankByStu = new Map(rankRows.map((r) => [r.studentId, r]));

    const filteredStudents = stuRows.filter((s) => {
      if (classId && s.classId !== classId) return false;
      if (allowedIds !== 'ALL' && !allowedIds.includes(s.id)) return false;
      const resultRec = resByStu.get(s.id);
      if (isRestrictedViewer && resultRec?.status !== 'published') return false;
      return true;
    });

    const combined = filteredStudents.map((stu) => {
      const resultRec = resByStu.get(stu.id) ?? null;
      const b6 = b6ByStu.get(stu.id) ?? null;
      const ranking = rankByStu.get(stu.id) ?? null;
      const scores = assessRows.filter((a) => a.studentId === stu.id);
      return {
        student: {
          id: stu.id,
          admissionNumber: stu.admissionNumber,
          fullName: stu.fullName,
          gender: stu.gender,
          classId: stu.classId,
          className: classMap.get(stu.classId)?.name ?? '',
          whatsappPhone: stu.whatsappPhone || stu.guardianPhone,
        },
        result: resultRec,
        bestSix: b6,
        ranking,
        subjectScores: scores,
      };
    });

    res.json({ results: combined });
  } catch (error) {
    console.error('Failed to load results:', error);
    res.status(500).json({ error: 'Failed to load academic results.' });
  }
});

app.post(
  '/api/results/recalculate',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { termId } = req.body;
      if (!termId) return res.status(400).json({ error: 'termId is required.' });
      const summary = await recalculateTermResults({ termId, onlyApproved: false });
      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'RECALCULATE_RESULTS',
        entityType: 'student_rankings',
        details: { termId, ...summary },
      });
      res.json({ recalculated: true, ...summary });
    } catch (error: any) {
      console.error('Recalculation failed:', error);
      res.status(500).json({ error: error.message || 'Recalculation failed.' });
    }
  }
);

app.post(
  '/api/results/publish',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { termId, classId, notes } = req.body;
      if (!termId) return res.status(400).json({ error: 'termId is required.' });
      const result = await publishTermReports({
        termId,
        classId,
        publishedBy: req.authUser!.profileId,
        notes,
      });

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'PUBLISH_REPORTS',
        entityType: 'report_publications',
        entityId: result.publicationId,
        details: { termId, classId, publishedCount: result.publishedCount },
      });

      res.json({ published: true, ...result });
    } catch (error: any) {
      console.error('Report publication failed:', error);
      res.status(400).json({ error: error.message || 'Failed to publish reports.' });
    }
  }
);

app.patch(
  '/api/results/:studentId/evaluation',
  requireAuth,
  requireRole('super_admin', 'school_admin', 'teacher'),
  async (req: AuthRequest, res) => {
    try {
      const studentId = String(req.params.studentId);
      const { termId, conduct, punctuality, classParticipation, teacherRemarks, headteacherRemarks } =
        req.body;
      if (!termId) return res.status(400).json({ error: 'termId is required.' });

      const [updated] = await db
        .update(studentResults)
        .set({
          ...(conduct !== undefined ? { conduct } : {}),
          ...(punctuality !== undefined ? { punctuality } : {}),
          ...(classParticipation !== undefined ? { classParticipation } : {}),
          ...(teacherRemarks !== undefined ? { teacherRemarks } : {}),
          ...(headteacherRemarks !== undefined && req.authUser!.effectiveRole !== 'teacher'
            ? { headteacherRemarks }
            : {}),
        })
        .where(and(eq(studentResults.studentId, studentId), eq(studentResults.termId, termId)))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Student result not found for this term.' });
      res.json({ result: updated });
    } catch (error) {
      console.error('Failed to update evaluation:', error);
      res.status(500).json({ error: 'Failed to save evaluation remarks.' });
    }
  }
);

// ==========================================
// REPORT CARDS
// ==========================================
app.get('/api/report-cards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { termId, classId } = req.query as Record<string, string>;
    const allowedIds = await getAuthorizedStudentIds(authUser);
    const isRestrictedViewer =
      authUser.effectiveRole === 'student' || authUser.effectiveRole === 'parent';

    const conditions: any[] = [];
    if (termId) conditions.push(eq(reportCards.termId, termId));
    if (classId) conditions.push(eq(reportCards.classId, classId));
    if (isRestrictedViewer) conditions.push(eq(reportCards.isPublished, true));

    const cards = conditions.length
      ? await db.select().from(reportCards).where(and(...conditions))
      : await db.select().from(reportCards);

    const filtered =
      allowedIds === 'ALL' ? cards : cards.filter((c) => allowedIds.includes(c.studentId));

    const [settings] = await db.select().from(schoolSettings).limit(1);
    res.json({ reportCards: filtered, schoolSettings: settings });
  } catch (error) {
    console.error('Failed to load report cards:', error);
    res.status(500).json({ error: 'Failed to load report cards.' });
  }
});

// ==========================================
// ATTENDANCE MANAGEMENT
// ==========================================
app.get('/api/attendance', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { classId, termId, date } = req.query as Record<string, string>;
    const allowedIds = await getAuthorizedStudentIds(req.authUser!);

    const conditions: any[] = [];
    if (classId) conditions.push(eq(attendanceRecords.classId, classId));
    if (termId) conditions.push(eq(attendanceRecords.termId, termId));
    if (date) conditions.push(eq(attendanceRecords.attendanceDate, date));

    const rows = conditions.length
      ? await db
          .select()
          .from(attendanceRecords)
          .where(and(...conditions))
          .orderBy(desc(attendanceRecords.attendanceDate))
      : await db
          .select()
          .from(attendanceRecords)
          .orderBy(desc(attendanceRecords.attendanceDate))
          .limit(500);

    const filtered =
      allowedIds === 'ALL' ? rows : rows.filter((r) => allowedIds.includes(r.studentId));

    res.json({ records: filtered });
  } catch (error) {
    console.error('Failed to load attendance:', error);
    res.status(500).json({ error: 'Failed to load attendance records.' });
  }
});

app.post(
  '/api/attendance/bulk',
  requireAuth,
  requireRole('super_admin', 'school_admin', 'teacher'),
  async (req: AuthRequest, res) => {
    try {
      const { classId, termId, attendanceDate, entries } = req.body;
      if (!classId || !termId || !attendanceDate || !Array.isArray(entries)) {
        return res.status(400).json({ error: 'classId, termId, attendanceDate, and entries are required.' });
      }

      const [term] = await db
        .select()
        .from(academicTerms)
        .where(eq(academicTerms.id, termId))
        .limit(1);
      if (!term) return res.status(404).json({ error: 'Term not found.' });

      let saved = 0;
      for (const entry of entries) {
        if (!entry.studentId || !entry.status) continue;
        await db
          .insert(attendanceRecords)
          .values({
            studentId: entry.studentId,
            classId,
            academicYearId: term.academicYearId,
            termId,
            attendanceDate,
            status: entry.status,
            notes: entry.notes || null,
            recordedBy: req.authUser!.profileId,
          })
          .onConflictDoUpdate({
            target: [attendanceRecords.studentId, attendanceRecords.attendanceDate],
            set: {
              status: entry.status,
              notes: entry.notes || null,
              recordedBy: req.authUser!.profileId,
            },
          });
        saved++;
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'MARK_ATTENDANCE',
        entityType: 'attendance_records',
        details: { classId, termId, attendanceDate, saved },
      });

      res.json({ saved });
    } catch (error) {
      console.error('Failed to record attendance:', error);
      res.status(500).json({ error: 'Failed to save attendance.' });
    }
  }
);

// ==========================================
// ACADEMIC ANALYTICS
// ==========================================
app.get('/api/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { termId, classId } = req.query as Record<string, string>;
    const [settings] = await db.select().from(schoolSettings).limit(1);
    const passThreshold = settings?.passMarkThreshold ?? 50;

    const allClasses = await db.select().from(classes).orderBy(asc(classes.name));
    const allStudents = await db.select().from(students).where(eq(students.status, 'active'));
    const allSubjects = await db.select().from(subjects).where(eq(subjects.isActive, true));
    const allTerms = await db.select().from(academicTerms).orderBy(asc(academicTerms.termNumber));

    const targetTerm = termId
      ? allTerms.find((t) => t.id === termId)
      : allTerms.find((t) => t.isCurrent) ?? allTerms[0];

    if (!targetTerm) {
      return res.json({ empty: true });
    }

    const assessments = await db
      .select()
      .from(studentAssessments)
      .where(eq(studentAssessments.termId, targetTerm.id));

    const scopedStudents = classId
      ? allStudents.filter((s) => s.classId === classId)
      : allStudents;
    const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
    const scopedAssessments = assessments.filter((a) => scopedStudentIds.has(a.studentId));

    // Population by class
    const populationByClass = allClasses.map((c) => {
      const members = allStudents.filter((s) => s.classId === c.id);
      return {
        classId: c.id,
        className: c.name,
        total: members.length,
        male: members.filter((m) => m.gender === 'Male').length,
        female: members.filter((m) => m.gender === 'Female').length,
      };
    });

    // Subject averages & pass rates
    const subjectAnalysis = allSubjects.map((sub) => {
      const subScores = scopedAssessments.filter((a) => a.subjectId === sub.id);
      const avg =
        subScores.length > 0
          ? Number((subScores.reduce((acc, s) => acc + s.totalScore, 0) / subScores.length).toFixed(1))
          : 0;
      const passed = subScores.filter((s) => s.totalScore >= passThreshold).length;
      const passRate = subScores.length > 0 ? Number(((passed / subScores.length) * 100).toFixed(1)) : 0;
      return {
        subjectId: sub.id,
        code: sub.code,
        name: sub.name,
        isCore: sub.isCore,
        entries: subScores.length,
        averageScore: avg,
        passRate,
      };
    });

    // Class averages
    const classAverages = allClasses.map((c) => {
      const cAssess = assessments.filter((a) => a.classId === c.id);
      const avg =
        cAssess.length > 0
          ? Number((cAssess.reduce((acc, a) => acc + a.totalScore, 0) / cAssess.length).toFixed(1))
          : 0;
      return { classId: c.id, className: c.name, averageScore: avg };
    });

    // Grade distribution (1-9)
    const gradeDistribution = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => ({
      grade: g,
      count: scopedAssessments.filter((a) => a.gradeValue === g).length,
    }));

    // Best Six & Total Score Top Performers & Academic Support list
    const b6Rows = await db
      .select()
      .from(bestSixResults)
      .where(eq(bestSixResults.termId, targetTerm.id));
    const resRows = await db
      .select()
      .from(studentResults)
      .where(eq(studentResults.termId, targetTerm.id));
    const rankRows = await db
      .select()
      .from(studentRankings)
      .where(eq(studentRankings.termId, targetTerm.id));

    const stuMap = new Map(allStudents.map((s) => [s.id, s]));
    const clsMap = new Map(allClasses.map((c) => [c.id, c]));
    const resMap = new Map(resRows.map((r) => [r.studentId, r]));
    const rankMap = new Map(rankRows.map((r) => [r.studentId, r]));

    const topBestSix = b6Rows
      .filter((b) => b.isEligible && b.aggregateScore !== null && scopedStudentIds.has(b.studentId))
      .sort((a, b) => (a.aggregateScore ?? 99) - (b.aggregateScore ?? 99))
      .slice(0, 8)
      .map((b) => {
        const stu = stuMap.get(b.studentId);
        return {
          studentId: b.studentId,
          fullName: stu?.fullName ?? '',
          admissionNumber: stu?.admissionNumber ?? '',
          className: stu ? clsMap.get(stu.classId)?.name ?? '' : '',
          aggregateScore: b.aggregateScore,
          totalMarks: resMap.get(b.studentId)?.totalMarks ?? 0,
          classPosition: rankMap.get(b.studentId)?.bestSixClassPosition ?? null,
          schoolPosition: rankMap.get(b.studentId)?.bestSixSchoolPosition ?? null,
        };
      });

    const supportNeeded = resRows
      .filter((r) => scopedStudentIds.has(r.studentId) && r.averageMark < passThreshold)
      .sort((a, b) => a.averageMark - b.averageMark)
      .map((r) => {
        const stu = stuMap.get(r.studentId);
        return {
          studentId: r.studentId,
          fullName: stu?.fullName ?? '',
          admissionNumber: stu?.admissionNumber ?? '',
          className: stu ? clsMap.get(stu.classId)?.name ?? '' : '',
          averageMark: r.averageMark,
          totalMarks: r.totalMarks,
        };
      });

    // Term-to-term average trend
    const allResults = await db.select().from(studentResults);
    const termTrends = allTerms.map((t) => {
      const tRes = allResults.filter((r) => r.termId === t.id && scopedStudentIds.has(r.studentId));
      const avg =
        tRes.length > 0
          ? Number((tRes.reduce((acc, r) => acc + r.averageMark, 0) / tRes.length).toFixed(1))
          : 0;
      return {
        termId: t.id,
        termName: t.name,
        averageMark: avg,
        studentsCount: tRes.length,
      };
    });

    const overallPassCount = scopedAssessments.filter((a) => a.totalScore >= passThreshold).length;
    const overallPassRate =
      scopedAssessments.length > 0
        ? Number(((overallPassCount / scopedAssessments.length) * 100).toFixed(1))
        : 0;

    res.json({
      termId: targetTerm.id,
      termName: targetTerm.name,
      passThreshold,
      totalEnrolled: allStudents.length,
      scopedCount: scopedStudents.length,
      overallPassRate,
      populationByClass,
      subjectAnalysis,
      classAverages,
      gradeDistribution,
      topBestSix,
      supportNeeded,
      termTrends,
    });
  } catch (error) {
    console.error('Failed to compute analytics:', error);
    res.status(500).json({ error: 'Failed to load academic analytics.' });
  }
});

// ==========================================
// WHATSAPP REPORT DELIVERY
// ==========================================
app.get(
  '/api/whatsapp/status',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  (_req, res) => {
    res.json(getWhatsAppStatus());
  }
);

app.get(
  '/api/whatsapp/logs',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req, res) => {
    try {
      const { termId } = req.query as Record<string, string>;
      const logs = termId
        ? await db
            .select()
            .from(whatsappDeliveryLogs)
            .where(eq(whatsappDeliveryLogs.termId, termId))
            .orderBy(desc(whatsappDeliveryLogs.sentAt))
        : await db
            .select()
            .from(whatsappDeliveryLogs)
            .orderBy(desc(whatsappDeliveryLogs.sentAt))
            .limit(100);

      const allStudents = await db.select().from(students);
      const stuMap = new Map(allStudents.map((s) => [s.id, s]));

      res.json({
        logs: logs.map((l) => ({
          ...l,
          studentName: stuMap.get(l.studentId)?.fullName ?? 'Student',
          admissionNumber: stuMap.get(l.studentId)?.admissionNumber ?? '',
        })),
      });
    } catch (error) {
      console.error('Failed to load WhatsApp logs:', error);
      res.status(500).json({ error: 'Failed to load WhatsApp delivery logs.' });
    }
  }
);

app.post(
  '/api/whatsapp/send',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const { studentIds, termId, allowDuplicate = false } = req.body;
      if (!Array.isArray(studentIds) || studentIds.length === 0 || !termId) {
        return res.status(400).json({ error: 'studentIds and termId are required.' });
      }

      const [term] = await db
        .select()
        .from(academicTerms)
        .where(eq(academicTerms.id, termId))
        .limit(1);
      if (!term) return res.status(404).json({ error: 'Term not found.' });

      const results: any[] = [];
      const errors: any[] = [];

      for (const sid of studentIds) {
        try {
          const log = await dispatchWhatsAppReport({
            studentId: sid,
            termId,
            academicYearId: term.academicYearId,
            sentBy: req.authUser!.profileId,
            allowDuplicate: Boolean(allowDuplicate),
          });
          results.push(log);
        } catch (err: any) {
          errors.push({ studentId: sid, error: err.message });
        }
      }

      await recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.effectiveRole,
        action: 'WHATSAPP_DISPATCH',
        entityType: 'whatsapp_delivery_logs',
        details: { termId, attempted: studentIds.length, logged: results.length, skipped: errors.length },
      });

      res.json({ results, errors });
    } catch (error) {
      console.error('WhatsApp dispatch error:', error);
      res.status(500).json({ error: 'Failed to dispatch WhatsApp reports.' });
    }
  }
);

app.post(
  '/api/whatsapp/retry/:logId',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (req: AuthRequest, res) => {
    try {
      const logId = String(req.params.logId);
      const [existing] = await db
        .select()
        .from(whatsappDeliveryLogs)
        .where(eq(whatsappDeliveryLogs.id, logId))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Delivery log not found.' });

      const log = await dispatchWhatsAppReport({
        studentId: existing.studentId,
        termId: existing.termId,
        academicYearId: existing.academicYearId,
        sentBy: req.authUser!.profileId,
        allowDuplicate: true,
        retryCount: existing.retryCount + 1,
      });

      res.json({ log });
    } catch (error: any) {
      console.error('Retry failed:', error);
      res.status(400).json({ error: error.message || 'Retry failed.' });
    }
  }
);

// ==========================================
// AUDIT LOGS
// ==========================================
app.get(
  '/api/audit-logs',
  requireAuth,
  requireRole('super_admin', 'school_admin'),
  async (_req, res) => {
    try {
      const logs = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(150);
      res.json({ logs });
    } catch (error) {
      console.error('Failed to fetch audit logs:', error);
      res.status(500).json({ error: 'Failed to load audit logs.' });
    }
  }
);

// ==========================================
// VITE / STATIC SPA SERVING
// ==========================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`DEPOT SCHOLAR360 server listening on port ${port}`);
  });
}

startServer();

import { db } from './index.ts';
import {
  academicTerms,
  academicYears,
  assessmentComponents,
  attendanceRecords,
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
  streams,
  studentAssessments,
  studentRankings,
  studentResults,
  students,
  subjects,
  teacherAssignments,
  userRoles,
} from './schema.ts';
import {
  calculateBestSix,
  calculateDualRankings,
  calculateWeightedSubjectScore,
  evaluateGrade,
} from '../services/academicEngine.ts';
import { eq } from 'drizzle-orm';

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runInitialSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runInitialSeed(): Promise<void> {
  const existingSettings = await db.select().from(schoolSettings).limit(1);
  if (existingSettings.length > 0) {
    return;
  }

  // 1. School Settings
  await db.insert(schoolSettings).values({
    schoolName: 'POLICE DEPOT 1 JHS',
    schoolLocation: 'Accra–Tesano, Greater Accra, Ghana',
    motto: 'Discipline, Knowledge & Excellence',
    phone: '+233 30 222 4890',
    email: 'office@policedepot1jhs.edu.gh',
    headteacherName: 'Mrs. Grace Afriyie Mensah',
    reportTemplate: 'classic_royal',
    showBestSixOnReport: true,
    showSchoolWideRank: true,
    passMarkThreshold: 50,
  });

  // 2. Streams
  await db.insert(streams).values([
    { code: 'A', name: 'Stream A', isActive: true },
    { code: 'B', name: 'Stream B', isActive: true },
  ]);

  // 3. Academic Year & Terms (2025/2026)
  const [year] = await db
    .insert(academicYears)
    .values({
      name: '2025/2026',
      startDate: '2025-09-08',
      endDate: '2026-07-24',
      isCurrent: true,
      status: 'active',
    })
    .returning();

  const insertedTerms = await db
    .insert(academicTerms)
    .values([
      {
        academicYearId: year.id,
        name: 'First Term',
        termNumber: 1,
        openingDate: '2025-09-08',
        closingDate: '2025-12-18',
        examStartDate: '2025-12-01',
        examEndDate: '2025-12-10',
        scoreSubmissionDeadline: '2025-12-12',
        resultApprovalDeadline: '2025-12-15',
        publicationDate: '2025-12-17',
        nextTermReopeningDate: '2026-01-12',
        isCurrent: false,
        isLocked: true,
      },
      {
        academicYearId: year.id,
        name: 'Second Term',
        termNumber: 2,
        openingDate: '2026-01-12',
        closingDate: '2026-04-09',
        examStartDate: '2026-03-23',
        examEndDate: '2026-04-01',
        scoreSubmissionDeadline: '2026-04-03',
        resultApprovalDeadline: '2026-04-06',
        publicationDate: '2026-04-08',
        nextTermReopeningDate: '2026-05-04',
        isCurrent: true,
        isLocked: false,
      },
      {
        academicYearId: year.id,
        name: 'Third Term',
        termNumber: 3,
        openingDate: '2026-05-04',
        closingDate: '2026-07-24',
        examStartDate: '2026-07-06',
        examEndDate: '2026-07-15',
        scoreSubmissionDeadline: '2026-07-17',
        resultApprovalDeadline: '2026-07-20',
        publicationDate: '2026-07-23',
        nextTermReopeningDate: '2026-09-07',
        isCurrent: false,
        isLocked: false,
      },
    ])
    .returning();

  const term1 = insertedTerms.find((t) => t.termNumber === 1)!;
  const term2 = insertedTerms.find((t) => t.termNumber === 2)!;

  // 4. Seed initial Staff & Sample Accounts
  const insertedProfiles = await db
    .insert(profiles)
    .values([
      {
        email: 'daroyalenterprise@gmail.com',
        fullName: 'Amponsah Dennis, MIT',
        phone: '+233245929496',
        status: 'active',
      },
      {
        email: 'headteacher@policedepot1jhs.edu.gh',
        fullName: 'Mrs. Grace Afriyie Mensah',
        phone: '+233244112233',
        status: 'active',
      },
      {
        email: 'k.owusu@policedepot1jhs.edu.gh',
        fullName: 'Mr. Kwabena Owusu-Ansah',
        phone: '+233243556677',
        status: 'active',
      },
      {
        email: 'e.tetteh@policedepot1jhs.edu.gh',
        fullName: 'Ms. Evelyn Naa Tetteh',
        phone: '+233541223344',
        status: 'active',
      },
      {
        email: 'parent.demo@policedepot1jhs.edu.gh',
        fullName: 'Insp. Samuel Mensah',
        phone: '+233244889900',
        status: 'active',
      },
      {
        email: 'student.demo@policedepot1jhs.edu.gh',
        fullName: 'Kwame Boateng Mensah',
        phone: '+233244889900',
        status: 'active',
      },
    ])
    .returning();

  const superAdmin = insertedProfiles[0];
  const schoolAdmin = insertedProfiles[1];
  const teacher1 = insertedProfiles[2];
  const teacher2 = insertedProfiles[3];
  const parentProfile = insertedProfiles[4];
  const studentProfile = insertedProfiles[5];

  await db.insert(userRoles).values([
    { profileId: superAdmin.id, role: 'super_admin' },
    { profileId: schoolAdmin.id, role: 'school_admin' },
    { profileId: teacher1.id, role: 'teacher' },
    { profileId: teacher2.id, role: 'teacher' },
    { profileId: parentProfile.id, role: 'parent' },
    { profileId: studentProfile.id, role: 'student' },
  ]);

  // 5. Six Initial Classes: JHS 1A, 1B, JHS 2A, 2B, JHS 3A, 3B
  const classDefinitions = [
    { name: 'JHS 1A', level: 'JHS 1', stream: 'A', teacherId: teacher1.id },
    { name: 'JHS 1B', level: 'JHS 1', stream: 'B', teacherId: teacher2.id },
    { name: 'JHS 2A', level: 'JHS 2', stream: 'A', teacherId: teacher1.id },
    { name: 'JHS 2B', level: 'JHS 2', stream: 'B', teacherId: teacher2.id },
    { name: 'JHS 3A', level: 'JHS 3', stream: 'A', teacherId: teacher1.id },
    { name: 'JHS 3B', level: 'JHS 3', stream: 'B', teacherId: teacher2.id },
  ];

  const insertedClasses = await db
    .insert(classes)
    .values(
      classDefinitions.map((c) => ({
        name: c.name,
        level: c.level,
        stream: c.stream,
        academicYearId: year.id,
        classTeacherProfileId: c.teacherId,
        capacity: 45,
        isArchived: false,
      }))
    )
    .returning();

  // 6. Ten Preconfigured Subjects (4 CORE + 6 ADDITIONAL)
  const subjectDefs = [
    { code: 'MATH', name: 'Mathematics', category: 'CORE', isCore: true, isBestSixEligible: true },
    { code: 'ENG', name: 'English Language', category: 'CORE', isCore: true, isBestSixEligible: true },
    { code: 'SCI', name: 'Integrated Science', category: 'CORE', isCore: true, isBestSixEligible: true },
    { code: 'SOC', name: 'Social Studies', category: 'CORE', isCore: true, isBestSixEligible: true },
    { code: 'RME', name: 'Religious and Moral Education', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true },
    { code: 'FRE', name: 'French', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true },
    { code: 'CRART', name: 'Creative Arts', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true },
    { code: 'CARTECH', name: 'Career Technology', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true },
    { code: 'TWI', name: 'Twi', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true },
    { code: 'GA', name: 'Ga', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true },
  ];

  const insertedSubjects = await db
    .insert(subjects)
    .values(subjectDefs.map((s) => ({ ...s, isActive: true })))
    .returning();

  // Map all 10 subjects to all 6 classes
  const classSubjectRows: { classId: string; subjectId: string; isActive: boolean }[] = [];
  const teacherAssignRows: {
    teacherProfileId: string;
    classId: string;
    subjectId: string;
    academicYearId: string;
    isClassTeacher: boolean;
  }[] = [];

  for (const cls of insertedClasses) {
    for (let sIdx = 0; sIdx < insertedSubjects.length; sIdx++) {
      const subj = insertedSubjects[sIdx];
      classSubjectRows.push({ classId: cls.id, subjectId: subj.id, isActive: true });
      teacherAssignRows.push({
        teacherProfileId: sIdx % 2 === 0 ? teacher1.id : teacher2.id,
        classId: cls.id,
        subjectId: subj.id,
        academicYearId: year.id,
        isClassTeacher: cls.stream === 'A' && sIdx === 0,
      });
    }
  }
  await db.insert(classSubjects).values(classSubjectRows);
  await db.insert(teacherAssignments).values(teacherAssignRows);

  // 7. Assessment Components (CA 30% + EXAM 70%)
  const insertedComponents = await db
    .insert(assessmentComponents)
    .values([
      {
        academicYearId: year.id,
        name: 'Continuous Assessment',
        code: 'CA',
        weightPercent: 30,
        maxMark: 100,
        sortOrder: 1,
        isActive: true,
      },
      {
        academicYearId: year.id,
        name: 'Examination',
        code: 'EXAM',
        weightPercent: 70,
        maxMark: 100,
        sortOrder: 2,
        isActive: true,
      },
    ])
    .returning();

  // 8. Ghana 1-9 Grading Scale & Boundaries
  const [scale] = await db
    .insert(gradingScales)
    .values({
      name: 'Ghana JHS Standard (Grades 1–9)',
      isActive: true,
      passMarkThreshold: 50,
      tieBreakingPolicy: 'competition_lowest_aggregate',
    })
    .returning();

  const defaultBoundaries = [
    { gradeValue: 1, minMark: 80, maxMark: 100, description: 'Highest', remarks: 'Excellent' },
    { gradeValue: 2, minMark: 70, maxMark: 79, description: 'Higher', remarks: 'Very Good' },
    { gradeValue: 3, minMark: 65, maxMark: 69, description: 'High', remarks: 'Good' },
    { gradeValue: 4, minMark: 60, maxMark: 64, description: 'High Average', remarks: 'Credit' },
    { gradeValue: 5, minMark: 55, maxMark: 59, description: 'Average', remarks: 'Credit' },
    { gradeValue: 6, minMark: 50, maxMark: 54, description: 'Low Average', remarks: 'Pass' },
    { gradeValue: 7, minMark: 45, maxMark: 49, description: 'Low', remarks: 'Weak Pass' },
    { gradeValue: 8, minMark: 40, maxMark: 44, description: 'Lower', remarks: 'Marginal' },
    { gradeValue: 9, minMark: 0, maxMark: 39, description: 'Lowest', remarks: 'Fail' },
  ];

  await db
    .insert(gradeBoundaries)
    .values(defaultBoundaries.map((b) => ({ ...b, scaleId: scale.id })));

  // 9. Realistic Students across all 6 classes (24 students, 4 per class)
  const studentTemplates = [
    // JHS 1A
    { adm: 'PD1-25-001', name: 'Kwame Boateng Mensah', gender: 'Male', dob: '2013-04-12', cls: 'JHS 1A', guardian: 'Insp. Samuel Mensah', phone: '+233244889900', email: 'parent.demo@policedepot1jhs.edu.gh', linkProfile: true, base: 82 },
    { adm: 'PD1-25-002', name: 'Abena Serwaa Osei', gender: 'Female', dob: '2013-07-21', cls: 'JHS 1A', guardian: 'Sgt. Rebecca Osei', phone: '+233243118822', email: 'r.osei@example.com', base: 76 },
    { adm: 'PD1-25-003', name: 'Nii Armah Tagoe', gender: 'Male', dob: '2013-02-09', cls: 'JHS 1A', guardian: 'Mr. Daniel Tagoe', phone: '+233541990011', email: 'd.tagoe@example.com', base: 68 },
    { adm: 'PD1-25-004', name: 'Akosua Pokuaa Asare', gender: 'Female', dob: '2013-11-03', cls: 'JHS 1A', guardian: 'Mrs. Comfort Asare', phone: '+233208776655', email: 'c.asare@example.com', base: 57 },
    // JHS 1B
    { adm: 'PD1-25-005', name: 'Kofi Gyamfi Boateng', gender: 'Male', dob: '2013-05-18', cls: 'JHS 1B', guardian: 'Cpl. Joseph Boateng', phone: '+233245667788', email: 'j.boateng@example.com', base: 79 },
    { adm: 'PD1-25-006', name: 'Efua Mansa Quaye', gender: 'Female', dob: '2013-09-14', cls: 'JHS 1B', guardian: 'Mrs. Joyce Quaye', phone: '+233554332211', email: 'j.quaye@example.com', base: 73 },
    { adm: 'PD1-25-007', name: 'Yaw Sarpong Frimpong', gender: 'Male', dob: '2013-01-27', cls: 'JHS 1B', guardian: 'Mr. Isaac Frimpong', phone: '+233247654321', email: 'i.frimpong@example.com', base: 62 },
    { adm: 'PD1-25-008', name: 'Adwoa Nyarko Appiah', gender: 'Female', dob: '2013-08-30', cls: 'JHS 1B', guardian: 'ASP Bernice Appiah', phone: '+233242998877', email: 'b.appiah@example.com', base: 46 },
    // JHS 2A
    { adm: 'PD1-24-011', name: 'Kojo Annan Sackey', gender: 'Male', dob: '2012-03-19', cls: 'JHS 2A', guardian: 'Mr. Emmanuel Sackey', phone: '+233241234567', email: 'e.sackey@example.com', base: 85 },
    { adm: 'PD1-24-012', name: 'Esi Korkor Lartey', gender: 'Female', dob: '2012-06-25', cls: 'JHS 2A', guardian: 'Sgt. Mercy Lartey', phone: '+233501122334', email: 'm.lartey@example.com', base: 78 },
    { adm: 'PD1-24-013', name: 'Fiifi Baako Essien', gender: 'Male', dob: '2012-10-08', cls: 'JHS 2A', guardian: 'Mrs. Mary Essien', phone: '+233248887766', email: 'm.essien@example.com', base: 66 },
    { adm: 'PD1-24-014', name: 'Ama Dufie Acheampong', gender: 'Female', dob: '2012-12-15', cls: 'JHS 2A', guardian: 'Insp. Peter Acheampong', phone: '+233246119922', email: 'p.acheampong@example.com', base: 71 },
    // JHS 2B
    { adm: 'PD1-24-015', name: 'Nana Kwaku Agyemang', gender: 'Male', dob: '2012-04-04', cls: 'JHS 2B', guardian: 'Mrs. Doris Agyemang', phone: '+233249001122', email: 'd.agyemang@example.com', base: 75 },
    { adm: 'PD1-24-016', name: 'Mavis Adjoa Darko', gender: 'Female', dob: '2012-07-11', cls: 'JHS 2B', guardian: 'Mr. Patrick Darko', phone: '+233548881199', email: 'p.darko@example.com', base: 81 },
    { adm: 'PD1-24-017', name: 'Selorm Kofi Dzokoto', gender: 'Male', dob: '2012-02-22', cls: 'JHS 2B', guardian: 'Sgt. Francis Dzokoto', phone: '+233243778899', email: 'f.dzokoto@example.com', base: 59 },
    { adm: 'PD1-24-018', name: 'Maame Yaa Kwarteng', gender: 'Female', dob: '2012-09-29', cls: 'JHS 2B', guardian: 'Mrs. Hannah Kwarteng', phone: '+233207665544', email: 'h.kwarteng@example.com', base: 44 },
    // JHS 3A
    { adm: 'PD1-23-021', name: 'Daniel Nii Odartey Lamptey', gender: 'Male', dob: '2011-05-10', cls: 'JHS 3A', guardian: 'Insp. Samuel Mensah', phone: '+233244889900', email: 'parent.demo@policedepot1jhs.edu.gh', base: 87 },
    { adm: 'PD1-23-022', name: 'Priscilla Afia Yeboah', gender: 'Female', dob: '2011-08-17', cls: 'JHS 3A', guardian: 'Mrs. Linda Yeboah', phone: '+233244556611', email: 'l.yeboah@example.com', base: 84 },
    { adm: 'PD1-23-023', name: 'Gideon Kwesi Arthur', gender: 'Male', dob: '2011-11-23', cls: 'JHS 3A', guardian: 'Cpl. Stephen Arthur', phone: '+233543219876', email: 's.arthur@example.com', base: 72 },
    { adm: 'PD1-23-024', name: 'Beatrice Akua Nyantakyi', gender: 'Female', dob: '2011-01-14', cls: 'JHS 3A', guardian: 'Mr. George Nyantakyi', phone: '+233245009988', email: 'g.nyantakyi@example.com', base: 65 },
    // JHS 3B
    { adm: 'PD1-23-025', name: 'Emmanuel Tetteh Bortey', gender: 'Male', dob: '2011-06-02', cls: 'JHS 3B', guardian: 'Sgt. Paul Bortey', phone: '+233249887755', email: 'p.bortey@example.com', base: 80 },
    { adm: 'PD1-23-026', name: 'Linda Efia Amoako', gender: 'Female', dob: '2011-03-28', cls: 'JHS 3B', guardian: 'Mrs. Grace Amoako', phone: '+233557778899', email: 'g.amoako@example.com', base: 74 },
    { adm: 'PD1-23-027', name: 'Kelvin Kwabena Antwi', gender: 'Male', dob: '2011-10-19', cls: 'JHS 3B', guardian: 'Mr. Francis Antwi', phone: '+233241998822', email: 'f.antwi@example.com', base: 63 },
    { adm: 'PD1-23-028', name: 'Salomey Naa Ayeley Abbey', gender: 'Female', dob: '2011-12-06', cls: 'JHS 3B', guardian: 'Ms. Vivian Abbey', phone: '+233246778800', email: 'v.abbey@example.com', base: 52 },
  ];

  const classByName = new Map(insertedClasses.map((c) => [c.name, c]));

  const insertedStudents = await db
    .insert(students)
    .values(
      studentTemplates.map((st) => ({
        admissionNumber: st.adm,
        fullName: st.name,
        gender: st.gender,
        dateOfBirth: st.dob,
        classId: classByName.get(st.cls)!.id,
        academicYearId: year.id,
        guardianName: st.guardian,
        guardianPhone: st.phone,
        whatsappPhone: st.phone,
        guardianEmail: st.email,
        residentialAddress: 'Police Depot Barracks, Tesano, Accra',
        enrollmentDate: '2025-09-08',
        status: 'active',
        profileId: st.linkProfile ? studentProfile.id : null,
      }))
    )
    .returning();

  // Link demo parent (Insp. Samuel Mensah) to Kwame Boateng Mensah & Daniel Nii Odartey Lamptey
  const [demoParent] = await db
    .insert(parents)
    .values({
      profileId: parentProfile.id,
      fullName: 'Insp. Samuel Mensah',
      email: 'parent.demo@policedepot1jhs.edu.gh',
      phone: '+233244889900',
      whatsappPhone: '+233244889900',
      relationship: 'Father',
      address: 'Block C4, Police Depot Barracks, Tesano',
      consentWhatsapp: true,
    })
    .returning();

  const linkedStudents = insertedStudents.filter(
    (s) => s.admissionNumber === 'PD1-25-001' || s.admissionNumber === 'PD1-23-021'
  );
  if (linkedStudents.length > 0) {
    await db.insert(parentStudentLinks).values(
      linkedStudents.map((s) => ({
        parentId: demoParent.id,
        studentId: s.id,
        relationship: 'Father',
        verified: true,
        verifiedBy: schoolAdmin.id,
      }))
    );
  }

  // Notification preferences
  await db.insert(notificationPreferences).values(
    insertedStudents.map((s) => ({
      studentId: s.id,
      whatsappEnabled: true,
      emailEnabled: false,
      reportPublishedAlert: true,
      attendanceAlert: true,
    }))
  );

  // 10. Seed Assessments & Compute Real Best Six + Rankings for Term 1 (Published) & Term 2 (Published)
  const compInputs = insertedComponents.map((c) => ({
    code: c.code,
    name: c.name,
    weightPercent: c.weightPercent,
    maxMark: c.maxMark,
    isActive: c.isActive,
  }));

  const boundaryInputs = defaultBoundaries.map((b) => ({ ...b }));

  for (const term of [term1, term2]) {
    const termOffset = term.termNumber === 2 ? 2 : 0;
    const assessmentInserts: any[] = [];
    const perStudentScores = new Map<string, any[]>();

    for (let sIdx = 0; sIdx < insertedStudents.length; sIdx++) {
      const stu = insertedStudents[sIdx];
      const base = studentTemplates[sIdx].base + termOffset;
      const stuSubjectScores: any[] = [];

      for (let subIdx = 0; subIdx < insertedSubjects.length; subIdx++) {
        const subj = insertedSubjects[subIdx];
        // Deterministic realistic spread across subjects
        const variance = ((sIdx * 7 + subIdx * 5) % 15) - 6;
        const caRaw = Math.min(98, Math.max(28, base + variance));
        const examRaw = Math.min(98, Math.max(25, base + variance - (subIdx % 3 === 0 ? 2 : -1)));

        const calc = calculateWeightedSubjectScore(
          { CA: caRaw, EXAM: examRaw },
          compInputs
        );
        const grade = evaluateGrade(calc.totalScore, boundaryInputs);

        assessmentInserts.push({
          studentId: stu.id,
          classId: stu.classId,
          subjectId: subj.id,
          academicYearId: year.id,
          termId: term.id,
          componentScores: { CA: caRaw, EXAM: examRaw },
          weightedCa: calc.weightedCa,
          weightedExam: calc.weightedExam,
          totalScore: calc.totalScore,
          gradeValue: grade.gradeValue,
          remarks: grade.remarks,
          status: 'published',
          enteredBy: teacher1.id,
          approvedBy: schoolAdmin.id,
          approvedAt: new Date(),
          version: 1,
        });

        stuSubjectScores.push({
          subjectId: subj.id,
          subjectCode: subj.code,
          subjectName: subj.name,
          isCore: subj.isCore,
          isBestSixEligible: subj.isBestSixEligible,
          totalScore: calc.totalScore,
          weightedCa: calc.weightedCa,
          weightedExam: calc.weightedExam,
          gradeValue: grade.gradeValue,
          remarks: grade.remarks,
          status: 'published',
        });
      }
      perStudentScores.set(stu.id, stuSubjectScores);
    }

    await db.insert(studentAssessments).values(assessmentInserts);

    const [publication] = await db
      .insert(reportPublications)
      .values({
        academicYearId: year.id,
        termId: term.id,
        snapshotVersion: 1,
        status: 'published',
        publishedBy: schoolAdmin.id,
        notes: `${term.name} official publication snapshot`,
      })
      .returning();

    const snapshots: any[] = [];
    const bestSixMap = new Map<string, any>();
    const resultRows: any[] = [];

    for (const stu of insertedStudents) {
      const scores = perStudentScores.get(stu.id) ?? [];
      const totalMarks = Number(scores.reduce((acc, s) => acc + s.totalScore, 0).toFixed(2));
      const averageMark = Number((totalMarks / scores.length).toFixed(2));
      const b6 = calculateBestSix(scores, insertedSubjects);
      bestSixMap.set(stu.id, b6);

      snapshots.push({
        studentId: stu.id,
        classId: stu.classId,
        totalMarks,
        bestSixEligible: b6.isEligible,
        bestSixAggregate: b6.aggregateScore,
        subjectsCompleted: scores.length,
      });

      resultRows.push({
        studentId: stu.id,
        classId: stu.classId,
        academicYearId: year.id,
        termId: term.id,
        totalMarks,
        averageMark,
        subjectsCompleted: scores.length,
        conduct: averageMark >= 75 ? 'Exemplary conduct and leadership' : 'Respectful and cooperative',
        punctuality: 'Regular and punctual',
        classParticipation: averageMark >= 70 ? 'Highly engaged in lessons' : 'Participates steadily',
        teacherRemarks:
          averageMark >= 75
            ? 'Outstanding academic consistency across core and elective subjects. Keep it up.'
            : averageMark >= 60
              ? 'Commendable effort this term. Greater focus on core problem-solving will boost aggregate.'
              : 'Requires extra guided revision in weak subjects and regular homework review.',
        headteacherRemarks:
          b6.aggregateScore !== null && b6.aggregateScore <= 12
            ? 'Distinction performance. Proud ambassador of Police Depot 1 JHS.'
            : 'Satisfactory progress. Encouraged to aim higher next term.',
        status: 'published',
        snapshotVersion: 1,
      });
    }

    await db.insert(studentResults).values(resultRows);

    await db.insert(bestSixResults).values(
      insertedStudents.map((stu) => {
        const b6 = bestSixMap.get(stu.id);
        return {
          studentId: stu.id,
          classId: stu.classId,
          academicYearId: year.id,
          termId: term.id,
          isEligible: b6.isEligible,
          ineligibleReason: b6.ineligibleReason,
          coreSubjectsJson: b6.coreSubjects,
          bestAdditionalJson: b6.bestAdditional,
          excludedSubjectsJson: b6.excludedSubjects,
          aggregateScore: b6.aggregateScore,
          tieBreakerTotalScore: b6.tieBreakerTotalScore,
          sourceVersion: 1,
        };
      })
    );

    const rankings = calculateDualRankings(snapshots, 'competition_lowest_aggregate');
    await db.insert(studentRankings).values(
      rankings.map((r) => ({
        studentId: r.studentId,
        classId: r.classId,
        academicYearId: year.id,
        termId: term.id,
        bestSixClassPosition: r.bestSixClassPosition,
        bestSixSchoolPosition: r.bestSixSchoolPosition,
        bestSixAggregate: r.bestSixAggregate,
        totalScoreClassPosition: r.totalScoreClassPosition,
        totalScoreSchoolPosition: r.totalScoreSchoolPosition,
        totalMarks: r.totalMarks,
        classSize: r.classSize,
        schoolSize: r.schoolSize,
        snapshotVersion: 1,
      }))
    );

    const rankByStudent = new Map(rankings.map((r) => [r.studentId, r]));
    const resultByStudent = new Map(resultRows.map((r) => [r.studentId, r]));

    await db.insert(reportCards).values(
      insertedStudents.map((stu) => {
        const cls = insertedClasses.find((c) => c.id === stu.classId)!;
        const scores = perStudentScores.get(stu.id) ?? [];
        const b6 = bestSixMap.get(stu.id);
        const rk = rankByStudent.get(stu.id)!;
        const res = resultByStudent.get(stu.id)!;
        return {
          studentId: stu.id,
          classId: stu.classId,
          academicYearId: year.id,
          termId: term.id,
          publicationId: publication.id,
          templateStyle: 'classic_royal',
          isPublished: true,
          payloadJson: {
            studentName: stu.fullName,
            admissionNumber: stu.admissionNumber,
            gender: stu.gender,
            className: cls.name,
            academicYear: year.name,
            termName: term.name,
            nextTermReopeningDate: term.nextTermReopeningDate,
            subjects: scores,
            totalMarks: res.totalMarks,
            averageMark: res.averageMark,
            subjectsCompleted: res.subjectsCompleted,
            bestSix: b6,
            ranking: rk,
            evaluation: {
              conduct: res.conduct,
              punctuality: res.punctuality,
              classParticipation: res.classParticipation,
              teacherRemarks: res.teacherRemarks,
              headteacherRemarks: res.headteacherRemarks,
            },
          },
        };
      })
    );
  }

  // 11. Seed 10 days of realistic attendance for Second Term
  const sampleDates = [
    '2026-03-09',
    '2026-03-10',
    '2026-03-11',
    '2026-03-12',
    '2026-03-13',
    '2026-03-16',
    '2026-03-17',
    '2026-03-18',
    '2026-03-19',
    '2026-03-20',
  ];
  const attendanceRows: any[] = [];
  for (let sIdx = 0; sIdx < insertedStudents.length; sIdx++) {
    const stu = insertedStudents[sIdx];
    for (let dIdx = 0; dIdx < sampleDates.length; dIdx++) {
      const mod = (sIdx + dIdx * 3) % 20;
      const status = mod === 0 ? 'absent' : mod === 5 ? 'late' : mod === 14 ? 'excused' : 'present';
      attendanceRows.push({
        studentId: stu.id,
        classId: stu.classId,
        academicYearId: year.id,
        termId: term2.id,
        attendanceDate: sampleDates[dIdx],
        status,
        recordedBy: teacher1.id,
      });
    }
  }
  await db.insert(attendanceRecords).values(attendanceRows);
}

export async function getUserEffectiveProfile(uid: string, email: string, name?: string) {
  await ensureDatabaseSeeded();
  const normalizedEmail = email.toLowerCase().trim();

  // Check if profile exists by uid or email
  let existing = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, normalizedEmail))
    .limit(1);

  if (existing.length === 0) {
    existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
  }

  let profile = existing[0];
  if (!profile) {
    const [created] = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName: name || normalizedEmail.split('@')[0],
        status: 'active',
        lastLoginAt: new Date(),
      })
      .returning();
    profile = created;

    // Assign super_admin if matching project owner or first user
    const allSuperAdmins = await db
      .select()
      .from(userRoles)
      .where(eq(userRoles.role, 'super_admin'))
      .limit(1);

    const roleToAssign =
      normalizedEmail === 'daroyalenterprise@gmail.com' || allSuperAdmins.length === 0
        ? 'super_admin'
        : 'teacher';
    await db.insert(userRoles).values({ profileId: profile.id, role: roleToAssign });
  } else {
    const [updated] = await db
      .update(profiles)
      .set({
        uid,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
        avatarUrl: profile.avatarUrl,
      })
      .where(eq(profiles.id, profile.id))
      .returning();
    profile = updated;
  }

  const rolesRows = await db
    .select()
    .from(userRoles)
    .where(eq(userRoles.profileId, profile.id));

  const roles = rolesRows.map((r) => r.role);
  return { profile, roles };
}

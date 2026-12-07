import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicTerms,
  academicYears,
  attendanceRecords,
  bestSixResults,
  classes,
  gradingScales,
  reportCards,
  reportPublications,
  schoolSettings,
  studentAssessments,
  studentRankings,
  studentResults,
  students,
  subjects,
} from '../db/schema.ts';
import {
  calculateBestSix,
  calculateDualRankings,
  StudentSubjectScoreInput,
} from './academicEngine.ts';

export async function recalculateTermResults(params: {
  termId: string;
  onlyApproved?: boolean;
}) {
  const { termId, onlyApproved = false } = params;

  const [term] = await db
    .select()
    .from(academicTerms)
    .where(eq(academicTerms.id, termId))
    .limit(1);

  if (!term) {
    throw new Error('Academic term not found.');
  }

  const [year] = await db
    .select()
    .from(academicYears)
    .where(eq(academicYears.id, term.academicYearId))
    .limit(1);

  const activeSubjects = await db.select().from(subjects);
  const subjectById = new Map(activeSubjects.map((s) => [s.id, s]));

  const activeScaleRows = await db
    .select()
    .from(gradingScales)
    .where(eq(gradingScales.isActive, true))
    .limit(1);
  const tiePolicy =
    (activeScaleRows[0]?.tieBreakingPolicy as
      | 'competition_lowest_aggregate'
      | 'aggregate_then_total_score') ?? 'competition_lowest_aggregate';

  const allStudents = await db
    .select()
    .from(students)
    .where(eq(students.status, 'active'));

  const assessments = await db
    .select()
    .from(studentAssessments)
    .where(eq(studentAssessments.termId, termId));

  const validAssessments = onlyApproved
    ? assessments.filter((a) => a.status === 'approved' || a.status === 'published')
    : assessments;

  const assessmentsByStudent = new Map<string, typeof validAssessments>();
  for (const a of validAssessments) {
    const arr = assessmentsByStudent.get(a.studentId) ?? [];
    arr.push(a);
    assessmentsByStudent.set(a.studentId, arr);
  }

  const existingResults = await db
    .select()
    .from(studentResults)
    .where(eq(studentResults.termId, termId));
  const existingResultByStudent = new Map(existingResults.map((r) => [r.studentId, r]));

  const snapshots: {
    studentId: string;
    classId: string;
    totalMarks: number;
    bestSixEligible: boolean;
    bestSixAggregate: number | null;
    subjectsCompleted: number;
  }[] = [];

  for (const stu of allStudents) {
    const stuAssessments = assessmentsByStudent.get(stu.id) ?? [];
    const scoreInputs: StudentSubjectScoreInput[] = [];

    for (const a of stuAssessments) {
      const subj = subjectById.get(a.subjectId);
      if (!subj) continue;
      scoreInputs.push({
        subjectId: subj.id,
        subjectCode: subj.code,
        subjectName: subj.name,
        isCore: subj.isCore,
        isBestSixEligible: subj.isBestSixEligible,
        totalScore: a.totalScore,
        gradeValue: a.gradeValue,
        remarks: a.remarks,
        status: a.status,
      });
    }

    const totalMarks = Number(
      scoreInputs.reduce((acc, s) => acc + s.totalScore, 0).toFixed(2)
    );
    const averageMark =
      scoreInputs.length > 0 ? Number((totalMarks / scoreInputs.length).toFixed(2)) : 0;

    const b6 = calculateBestSix(scoreInputs, activeSubjects);

    const prevRes = existingResultByStudent.get(stu.id);
    const allPublished =
      stuAssessments.length > 0 && stuAssessments.every((a) => a.status === 'published');
    const allApproved =
      stuAssessments.length > 0 &&
      stuAssessments.every((a) => a.status === 'approved' || a.status === 'published');
    const derivedStatus = allPublished
      ? 'published'
      : allApproved
        ? 'approved'
        : 'draft';

    const nextVersion = (prevRes?.snapshotVersion ?? 0) + 1;

    await db
      .insert(studentResults)
      .values({
        studentId: stu.id,
        classId: stu.classId,
        academicYearId: term.academicYearId,
        termId,
        totalMarks,
        averageMark,
        subjectsCompleted: scoreInputs.length,
        conduct: prevRes?.conduct ?? 'Respectful and disciplined',
        punctuality: prevRes?.punctuality ?? 'Regular and punctual',
        classParticipation: prevRes?.classParticipation ?? 'Active participant',
        teacherRemarks:
          prevRes?.teacherRemarks ??
          (averageMark >= 75
            ? 'Outstanding academic performance across subjects.'
            : averageMark >= 60
              ? 'Good progress this term. Keep striving for excellence.'
              : 'Needs focused revision in core subjects.'),
        headteacherRemarks:
          prevRes?.headteacherRemarks ??
          (b6.aggregateScore !== null && b6.aggregateScore <= 12
            ? 'Distinction performance. Keep up the high standard.'
            : 'Satisfactory work. Aim higher next term.'),
        status: derivedStatus,
        snapshotVersion: nextVersion,
        calculatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [studentResults.studentId, studentResults.termId],
        set: {
          classId: stu.classId,
          totalMarks,
          averageMark,
          subjectsCompleted: scoreInputs.length,
          status: derivedStatus,
          snapshotVersion: nextVersion,
          calculatedAt: new Date(),
        },
      });

    await db
      .insert(bestSixResults)
      .values({
        studentId: stu.id,
        classId: stu.classId,
        academicYearId: term.academicYearId,
        termId,
        isEligible: b6.isEligible,
        ineligibleReason: b6.ineligibleReason,
        coreSubjectsJson: b6.coreSubjects,
        bestAdditionalJson: b6.bestAdditional,
        excludedSubjectsJson: b6.excludedSubjects,
        aggregateScore: b6.aggregateScore,
        tieBreakerTotalScore: b6.tieBreakerTotalScore,
        sourceVersion: nextVersion,
        calculatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [bestSixResults.studentId, bestSixResults.termId],
        set: {
          classId: stu.classId,
          isEligible: b6.isEligible,
          ineligibleReason: b6.ineligibleReason,
          coreSubjectsJson: b6.coreSubjects,
          bestAdditionalJson: b6.bestAdditional,
          excludedSubjectsJson: b6.excludedSubjects,
          aggregateScore: b6.aggregateScore,
          tieBreakerTotalScore: b6.tieBreakerTotalScore,
          sourceVersion: nextVersion,
          calculatedAt: new Date(),
        },
      });

    snapshots.push({
      studentId: stu.id,
      classId: stu.classId,
      totalMarks,
      bestSixEligible: b6.isEligible,
      bestSixAggregate: b6.aggregateScore,
      subjectsCompleted: scoreInputs.length,
    });
  }

  const rankings = calculateDualRankings(snapshots, tiePolicy);

  for (const r of rankings) {
    await db
      .insert(studentRankings)
      .values({
        studentId: r.studentId,
        classId: r.classId,
        academicYearId: term.academicYearId,
        termId,
        bestSixClassPosition: r.bestSixClassPosition,
        bestSixSchoolPosition: r.bestSixSchoolPosition,
        bestSixAggregate: r.bestSixAggregate,
        totalScoreClassPosition: r.totalScoreClassPosition,
        totalScoreSchoolPosition: r.totalScoreSchoolPosition,
        totalMarks: r.totalMarks,
        classSize: r.classSize,
        schoolSize: r.schoolSize,
        snapshotVersion: 1,
        calculatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [studentRankings.studentId, studentRankings.termId],
        set: {
          classId: r.classId,
          bestSixClassPosition: r.bestSixClassPosition,
          bestSixSchoolPosition: r.bestSixSchoolPosition,
          bestSixAggregate: r.bestSixAggregate,
          totalScoreClassPosition: r.totalScoreClassPosition,
          totalScoreSchoolPosition: r.totalScoreSchoolPosition,
          totalMarks: r.totalMarks,
          classSize: r.classSize,
          schoolSize: r.schoolSize,
          calculatedAt: new Date(),
        },
      });
  }

  return {
    studentsProcessed: allStudents.length,
    termName: term.name,
    yearName: year?.name ?? '',
  };
}

export async function publishTermReports(params: {
  termId: string;
  classId?: string;
  publishedBy: string;
  notes?: string;
}) {
  const { termId, classId, publishedBy, notes } = params;

  const [term] = await db
    .select()
    .from(academicTerms)
    .where(eq(academicTerms.id, termId))
    .limit(1);
  if (!term) throw new Error('Term not found.');

  const [year] = await db
    .select()
    .from(academicYears)
    .where(eq(academicYears.id, term.academicYearId))
    .limit(1);

  const [settings] = await db.select().from(schoolSettings).limit(1);

  // Verify no unapproved scores in scope before publishing
  const scopedAssessments = classId
    ? await db
        .select()
        .from(studentAssessments)
        .where(and(eq(studentAssessments.termId, termId), eq(studentAssessments.classId, classId)))
    : await db.select().from(studentAssessments).where(eq(studentAssessments.termId, termId));

  const unapproved = scopedAssessments.filter(
    (a) => a.status !== 'approved' && a.status !== 'published'
  );
  if (unapproved.length > 0) {
    throw new Error(
      `Cannot publish reports: ${unapproved.length} assessment score(s) are still in draft or awaiting approval.`
    );
  }

  // Mark assessments as published
  for (const a of scopedAssessments) {
    if (a.status !== 'published') {
      await db
        .update(studentAssessments)
        .set({ status: 'published', updatedAt: new Date() })
        .where(eq(studentAssessments.id, a.id));
    }
  }

  // Recalculate approved snapshot
  await recalculateTermResults({ termId, onlyApproved: true });

  const [publication] = await db
    .insert(reportPublications)
    .values({
      academicYearId: term.academicYearId,
      termId,
      classId: classId ?? null,
      snapshotVersion: 1,
      status: 'published',
      publishedBy,
      notes: notes ?? `Official report publication for ${term.name}`,
    })
    .returning();

  const targetStudents = classId
    ? await db
        .select()
        .from(students)
        .where(and(eq(students.classId, classId), eq(students.status, 'active')))
    : await db.select().from(students).where(eq(students.status, 'active'));

  const allClasses = await db.select().from(classes);
  const classMap = new Map(allClasses.map((c) => [c.id, c]));

  const allSubjects = await db.select().from(subjects);
  const subjectMap = new Map(allSubjects.map((s) => [s.id, s]));

  const allResults = await db
    .select()
    .from(studentResults)
    .where(eq(studentResults.termId, termId));
  const resultMap = new Map(allResults.map((r) => [r.studentId, r]));

  const allBestSix = await db
    .select()
    .from(bestSixResults)
    .where(eq(bestSixResults.termId, termId));
  const b6Map = new Map(allBestSix.map((b) => [b.studentId, b]));

  const allRankings = await db
    .select()
    .from(studentRankings)
    .where(eq(studentRankings.termId, termId));
  const rankMap = new Map(allRankings.map((r) => [r.studentId, r]));

  const allAttendance = await db
    .select()
    .from(attendanceRecords)
    .where(eq(attendanceRecords.termId, termId));

  let publishedCount = 0;

  for (const stu of targetStudents) {
    const stuScores = scopedAssessments
      .filter((a) => a.studentId === stu.id)
      .map((a) => {
        const subj = subjectMap.get(a.subjectId);
        return {
          subjectId: a.subjectId,
          subjectCode: subj?.code ?? '',
          subjectName: subj?.name ?? 'Subject',
          isCore: subj?.isCore ?? false,
          weightedCa: a.weightedCa,
          weightedExam: a.weightedExam,
          totalScore: a.totalScore,
          gradeValue: a.gradeValue,
          remarks: a.remarks,
        };
      });

    const res = resultMap.get(stu.id);
    const b6 = b6Map.get(stu.id);
    const rk = rankMap.get(stu.id);
    const cls = classMap.get(stu.classId);
    const stuAtt = allAttendance.filter((att) => att.studentId === stu.id);
    const daysPresent = stuAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
    const daysAbsent = stuAtt.filter((a) => a.status === 'absent').length;

    const payload = {
      studentName: stu.fullName,
      admissionNumber: stu.admissionNumber,
      gender: stu.gender,
      className: cls?.name ?? '',
      academicYear: year?.name ?? '',
      termName: term.name,
      nextTermReopeningDate: term.nextTermReopeningDate,
      subjects: stuScores,
      totalMarks: res?.totalMarks ?? 0,
      averageMark: res?.averageMark ?? 0,
      subjectsCompleted: res?.subjectsCompleted ?? stuScores.length,
      bestSix: b6
        ? {
            isEligible: b6.isEligible,
            ineligibleReason: b6.ineligibleReason,
            coreSubjects: b6.coreSubjectsJson,
            bestAdditional: b6.bestAdditionalJson,
            excludedSubjects: b6.excludedSubjectsJson,
            aggregateScore: b6.aggregateScore,
          }
        : null,
      ranking: rk ?? null,
      attendance: {
        totalDays: stuAtt.length,
        daysPresent,
        daysAbsent,
      },
      evaluation: {
        conduct: res?.conduct ?? 'Respectful and disciplined',
        punctuality: res?.punctuality ?? 'Regular and punctual',
        classParticipation: res?.classParticipation ?? 'Active participant',
        teacherRemarks: res?.teacherRemarks ?? '',
        headteacherRemarks: res?.headteacherRemarks ?? '',
      },
    };

    await db
      .update(studentResults)
      .set({ status: 'published' })
      .where(and(eq(studentResults.studentId, stu.id), eq(studentResults.termId, termId)));

    await db
      .insert(reportCards)
      .values({
        studentId: stu.id,
        classId: stu.classId,
        academicYearId: term.academicYearId,
        termId,
        publicationId: publication.id,
        templateStyle: settings?.reportTemplate ?? 'classic_royal',
        payloadJson: payload,
        isPublished: true,
        generatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [reportCards.studentId, reportCards.termId],
        set: {
          classId: stu.classId,
          publicationId: publication.id,
          templateStyle: settings?.reportTemplate ?? 'classic_royal',
          payloadJson: payload,
          isPublished: true,
          generatedAt: new Date(),
        },
      });

    publishedCount++;
  }

  return { publicationId: publication.id, publishedCount };
}

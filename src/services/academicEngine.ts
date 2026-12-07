export interface AssessmentComponentInput {
  code: string;
  name: string;
  weightPercent: number;
  maxMark: number;
  isActive: boolean;
}

export interface GradeBoundaryInput {
  gradeValue: number;
  minMark: number;
  maxMark: number;
  description: string;
  remarks: string;
}

export interface SubjectInput {
  id: string;
  code: string;
  name: string;
  category: string;
  isCore: boolean;
  isBestSixEligible: boolean;
  isActive: boolean;
}

export interface StudentSubjectScoreInput {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  isCore: boolean;
  isBestSixEligible: boolean;
  totalScore: number;
  gradeValue: number;
  remarks: string;
  status: string;
}

export interface BestSixOutput {
  isEligible: boolean;
  ineligibleReason: string | null;
  coreSubjects: StudentSubjectScoreInput[];
  bestAdditional: StudentSubjectScoreInput[];
  excludedSubjects: Array<StudentSubjectScoreInput & { reason: string }>;
  aggregateScore: number | null;
  tieBreakerTotalScore: number;
}

export interface StudentTermSnapshotInput {
  studentId: string;
  classId: string;
  totalMarks: number;
  bestSixEligible: boolean;
  bestSixAggregate: number | null;
  subjectsCompleted: number;
}

export interface StudentRankingOutput {
  studentId: string;
  classId: string;
  bestSixClassPosition: number | null;
  bestSixSchoolPosition: number | null;
  bestSixAggregate: number | null;
  totalScoreClassPosition: number | null;
  totalScoreSchoolPosition: number | null;
  totalMarks: number;
  classSize: number;
  schoolSize: number;
}

/**
 * Validates raw component marks and computes weighted contribution + total score (0-100).
 */
export function calculateWeightedSubjectScore(
  componentScores: Record<string, number>,
  components: AssessmentComponentInput[]
): {
  weightedCa: number;
  weightedExam: number;
  totalScore: number;
  breakdown: Record<string, number>;
} {
  const activeComponents = components.filter((c) => c.isActive);
  if (activeComponents.length === 0) {
    throw new Error('No active assessment components configured.');
  }

  const totalWeight = activeComponents.reduce((sum, c) => sum + c.weightPercent, 0);
  if (totalWeight !== 100) {
    throw new Error(`Active assessment component weights must sum to 100% (currently ${totalWeight}%).`);
  }

  let totalScore = 0;
  let weightedCa = 0;
  let weightedExam = 0;
  const breakdown: Record<string, number> = {};

  for (const comp of activeComponents) {
    const raw = componentScores[comp.code];
    if (raw === undefined || raw === null || Number.isNaN(Number(raw))) {
      throw new Error(`Missing score for component ${comp.name} (${comp.code}).`);
    }
    const numericRaw = Number(raw);
    if (numericRaw < 0 || numericRaw > comp.maxMark) {
      throw new Error(
        `Score for ${comp.name} (${numericRaw}) must be between 0 and ${comp.maxMark}.`
      );
    }

    const weighted = Number(((numericRaw / comp.maxMark) * comp.weightPercent).toFixed(2));
    breakdown[comp.code] = weighted;
    totalScore += weighted;

    if (comp.code.toUpperCase() === 'CA') {
      weightedCa += weighted;
    } else if (comp.code.toUpperCase() === 'EXAM') {
      weightedExam += weighted;
    } else {
      weightedCa += weighted;
    }
  }

  const clampedTotal = Math.min(100, Math.max(0, Number(totalScore.toFixed(2))));

  return {
    weightedCa: Number(weightedCa.toFixed(2)),
    weightedExam: Number(weightedExam.toFixed(2)),
    totalScore: clampedTotal,
    breakdown,
  };
}

/**
 * Evaluates numerical grade (1-9) using configurable institutional boundaries.
 */
export function evaluateGrade(
  totalScore: number,
  boundaries: GradeBoundaryInput[]
): { gradeValue: number; description: string; remarks: string } {
  const rounded = Math.round(totalScore);
  const sorted = [...boundaries].sort((a, b) => a.gradeValue - b.gradeValue);

  for (const b of sorted) {
    if (rounded >= b.minMark && rounded <= b.maxMark) {
      return {
        gradeValue: b.gradeValue,
        description: b.description,
        remarks: b.remarks,
      };
    }
  }

  // Fallback to lowest grade if boundaries have a gap
  const fallback = sorted[sorted.length - 1] ?? {
    gradeValue: 9,
    description: 'Lowest',
    remarks: 'Fail',
  };
  return {
    gradeValue: fallback.gradeValue,
    description: fallback.description,
    remarks: fallback.remarks,
  };
}

/**
 * DEPOT SCHOLAR360 Best Six Intelligence Engine.
 * Mandatory: All active Core Subjects + Best 2 Eligible Additional Subjects (lowest numerical grades).
 */
export function calculateBestSix(
  studentScores: StudentSubjectScoreInput[],
  allActiveSubjects: SubjectInput[],
  tieBreakingPolicy = 'highest_score_then_alpha'
): BestSixOutput {
  const requiredCoreSubjects = allActiveSubjects.filter((s) => s.isActive && s.isCore);
  const scoreMap = new Map<string, StudentSubjectScoreInput>();
  for (const score of studentScores) {
    scoreMap.set(score.subjectId, score);
  }

  const coreScores: StudentSubjectScoreInput[] = [];
  const missingCores: string[] = [];

  for (const core of requiredCoreSubjects) {
    const found = scoreMap.get(core.id);
    if (!found) {
      missingCores.push(core.name);
    } else {
      coreScores.push(found);
    }
  }

  const additionalCandidates: StudentSubjectScoreInput[] = [];
  const excludedSubjects: Array<StudentSubjectScoreInput & { reason: string }> = [];

  for (const sc of studentScores) {
    if (sc.isCore) continue;
    if (!sc.isBestSixEligible) {
      excludedSubjects.push({ ...sc, reason: 'Ineligible for Best Six' });
      continue;
    }
    additionalCandidates.push(sc);
  }

  // Sort additional subjects: lowest numerical grade first, then tie-break
  additionalCandidates.sort((a, b) => {
    if (a.gradeValue !== b.gradeValue) {
      return a.gradeValue - b.gradeValue;
    }
    if (tieBreakingPolicy === 'highest_score_then_alpha') {
      if (b.totalScore !== a.totalScore) {
        return b.totalScore - a.totalScore;
      }
    }
    return a.subjectName.localeCompare(b.subjectName);
  });

  const bestAdditional = additionalCandidates.slice(0, 2);
  for (const extra of additionalCandidates.slice(2)) {
    excludedSubjects.push({
      ...extra,
      reason: 'Ranked below top 2 additional subjects',
    });
  }

  const tieBreakerTotalScore = Number(
    studentScores.reduce((acc, s) => acc + s.totalScore, 0).toFixed(2)
  );

  if (missingCores.length > 0) {
    return {
      isEligible: false,
      ineligibleReason: `Missing required core subject(s): ${missingCores.join(', ')}`,
      coreSubjects: coreScores,
      bestAdditional,
      excludedSubjects,
      aggregateScore: null,
      tieBreakerTotalScore,
    };
  }

  if (bestAdditional.length < 2) {
    return {
      isEligible: false,
      ineligibleReason: `Insufficient eligible additional subjects (found ${bestAdditional.length}, requires 2)`,
      coreSubjects: coreScores,
      bestAdditional,
      excludedSubjects,
      aggregateScore: null,
      tieBreakerTotalScore,
    };
  }

  const coreGradeSum = coreScores.reduce((sum, s) => sum + s.gradeValue, 0);
  const additionalGradeSum = bestAdditional.reduce((sum, s) => sum + s.gradeValue, 0);

  return {
    isEligible: true,
    ineligibleReason: null,
    coreSubjects: coreScores,
    bestAdditional,
    excludedSubjects,
    aggregateScore: coreGradeSum + additionalGradeSum,
    tieBreakerTotalScore,
  };
}

/**
 * Dual Independent Ranking Engine:
 * A. Best Six Ranking (lowest aggregate = 1st, competition ranking 1,1,3 by default)
 * B. Total Score Ranking (highest total marks = 1st, competition ranking 1,1,3)
 */
export function calculateDualRankings(
  snapshots: StudentTermSnapshotInput[],
  bestSixTiePolicy: 'competition_lowest_aggregate' | 'aggregate_then_total_score' = 'competition_lowest_aggregate'
): StudentRankingOutput[] {
  const schoolSize = snapshots.length;

  // Group by class
  const byClass = new Map<string, StudentTermSnapshotInput[]>();
  for (const s of snapshots) {
    const arr = byClass.get(s.classId) ?? [];
    arr.push(s);
    byClass.set(s.classId, arr);
  }

  function rankBestSix(items: StudentTermSnapshotInput[]): Map<string, number | null> {
    const eligible = items.filter((i) => i.bestSixEligible && i.bestSixAggregate !== null);
    eligible.sort((a, b) => {
      const aggDiff = (a.bestSixAggregate ?? 999) - (b.bestSixAggregate ?? 999);
      if (aggDiff !== 0) return aggDiff;
      if (bestSixTiePolicy === 'aggregate_then_total_score') {
        return b.totalMarks - a.totalMarks;
      }
      return 0;
    });

    const positions = new Map<string, number | null>();
    for (const item of items) {
      positions.set(item.studentId, null);
    }

    let currentRank = 0;
    for (let i = 0; i < eligible.length; i++) {
      const curr = eligible[i];
      if (i === 0) {
        currentRank = 1;
      } else {
        const prev = eligible[i - 1];
        const sameAgg = curr.bestSixAggregate === prev.bestSixAggregate;
        const sameTotal =
          bestSixTiePolicy === 'aggregate_then_total_score'
            ? curr.totalMarks === prev.totalMarks
            : true;
        if (!(sameAgg && sameTotal)) {
          currentRank = i + 1;
        }
      }
      positions.set(curr.studentId, currentRank);
    }
    return positions;
  }

  function rankTotalScore(items: StudentTermSnapshotInput[]): Map<string, number | null> {
    const valid = items.filter((i) => i.subjectsCompleted > 0);
    valid.sort((a, b) => b.totalMarks - a.totalMarks);

    const positions = new Map<string, number | null>();
    for (const item of items) {
      positions.set(item.studentId, null);
    }

    let currentRank = 0;
    for (let i = 0; i < valid.length; i++) {
      const curr = valid[i];
      if (i === 0) {
        currentRank = 1;
      } else {
        const prev = valid[i - 1];
        if (Math.abs(curr.totalMarks - prev.totalMarks) > 0.0001) {
          currentRank = i + 1;
        }
      }
      positions.set(curr.studentId, currentRank);
    }
    return positions;
  }

  const schoolBestSixMap = rankBestSix(snapshots);
  const schoolTotalScoreMap = rankTotalScore(snapshots);

  const classBestSixMaps = new Map<string, Map<string, number | null>>();
  const classTotalScoreMaps = new Map<string, Map<string, number | null>>();

  for (const [classId, members] of byClass.entries()) {
    classBestSixMaps.set(classId, rankBestSix(members));
    classTotalScoreMaps.set(classId, rankTotalScore(members));
  }

  return snapshots.map((s) => {
    const classMembers = byClass.get(s.classId) ?? [];
    return {
      studentId: s.studentId,
      classId: s.classId,
      bestSixClassPosition: classBestSixMaps.get(s.classId)?.get(s.studentId) ?? null,
      bestSixSchoolPosition: schoolBestSixMap.get(s.studentId) ?? null,
      bestSixAggregate: s.bestSixAggregate,
      totalScoreClassPosition: classTotalScoreMaps.get(s.classId)?.get(s.studentId) ?? null,
      totalScoreSchoolPosition: schoolTotalScoreMap.get(s.studentId) ?? null,
      totalMarks: s.totalMarks,
      classSize: classMembers.length,
      schoolSize,
    };
  });
}

/**
 * Validates and normalizes Ghanaian telephone numbers to E.164 (+233XXXXXXXXX).
 */
export function normalizeGhanaPhone(phone: string | null | undefined): {
  valid: boolean;
  formatted: string | null;
  error?: string;
} {
  if (!phone) {
    return { valid: false, formatted: null, error: 'Telephone number is required.' };
  }
  const cleaned = phone.replace(/[\s\-().]/g, '');
  if (/^\+233[235][0-9]{8}$/.test(cleaned)) {
    return { valid: true, formatted: cleaned };
  }
  if (/^233[235][0-9]{8}$/.test(cleaned)) {
    return { valid: true, formatted: `+${cleaned}` };
  }
  if (/^0[235][0-9]{8}$/.test(cleaned)) {
    return { valid: true, formatted: `+233${cleaned.slice(1)}` };
  }
  return {
    valid: false,
    formatted: null,
    error: `Invalid Ghanaian telephone format (${phone}). Expected 024XXXXXXX or +23324XXXXXXX.`,
  };
}

export function formatOrdinal(n: number | null | undefined): string {
  if (n === null || n === undefined) return 'N/A';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

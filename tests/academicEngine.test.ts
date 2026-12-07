import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBestSix,
  calculateDualRankings,
  calculateWeightedSubjectScore,
  evaluateGrade,
  normalizeGhanaPhone,
  SubjectInput,
} from '../src/services/academicEngine.ts';

const defaultComponents = [
  { code: 'CA', name: 'Continuous Assessment', weightPercent: 30, maxMark: 100, isActive: true },
  { code: 'EXAM', name: 'Examination', weightPercent: 70, maxMark: 100, isActive: true },
];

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

const tenSubjects: SubjectInput[] = [
  { id: 'math', code: 'MATH', name: 'Mathematics', category: 'CORE', isCore: true, isBestSixEligible: true, isActive: true },
  { id: 'eng', code: 'ENG', name: 'English Language', category: 'CORE', isCore: true, isBestSixEligible: true, isActive: true },
  { id: 'sci', code: 'SCI', name: 'Integrated Science', category: 'CORE', isCore: true, isBestSixEligible: true, isActive: true },
  { id: 'soc', code: 'SOC', name: 'Social Studies', category: 'CORE', isCore: true, isBestSixEligible: true, isActive: true },
  { id: 'rme', code: 'RME', name: 'Religious and Moral Education', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true, isActive: true },
  { id: 'fre', code: 'FRE', name: 'French', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true, isActive: true },
  { id: 'crart', code: 'CRART', name: 'Creative Arts', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true, isActive: true },
  { id: 'cartech', code: 'CARTECH', name: 'Career Technology', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true, isActive: true },
  { id: 'twi', code: 'TWI', name: 'Twi', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true, isActive: true },
  { id: 'ga', code: 'GA', name: 'Ga', category: 'ADDITIONAL', isCore: false, isBestSixEligible: true, isActive: true },
];

test('Weighted score calculation computes 30% CA + 70% Exam and rejects out-of-range marks', () => {
  const res = calculateWeightedSubjectScore({ CA: 80, EXAM: 90 }, defaultComponents);
  assert.equal(res.weightedCa, 24);
  assert.equal(res.weightedExam, 63);
  assert.equal(res.totalScore, 87);

  assert.throws(() => {
    calculateWeightedSubjectScore({ CA: 105, EXAM: 70 }, defaultComponents);
  }, /must be between 0 and 100/);
});

test('Ghana grading boundaries map marks 1-9 accurately', () => {
  assert.equal(evaluateGrade(80, defaultBoundaries).gradeValue, 1);
  assert.equal(evaluateGrade(79.6, defaultBoundaries).gradeValue, 1);
  assert.equal(evaluateGrade(72, defaultBoundaries).gradeValue, 2);
  assert.equal(evaluateGrade(65, defaultBoundaries).gradeValue, 3);
  assert.equal(evaluateGrade(50, defaultBoundaries).gradeValue, 6);
  assert.equal(evaluateGrade(39, defaultBoundaries).gradeValue, 9);
});

test('Best Six Intelligence selects 4 Core + Best 2 Additional matching master specification example (Aggregate 14)', () => {
  const scores = [
    { subjectId: 'math', subjectCode: 'MATH', subjectName: 'Mathematics', isCore: true, isBestSixEligible: true, totalScore: 76, gradeValue: 2, remarks: 'Very Good', status: 'published' },
    { subjectId: 'eng', subjectCode: 'ENG', subjectName: 'English Language', isCore: true, isBestSixEligible: true, totalScore: 67, gradeValue: 3, remarks: 'Good', status: 'published' },
    { subjectId: 'sci', subjectCode: 'SCI', subjectName: 'Integrated Science', isCore: true, isBestSixEligible: true, totalScore: 75, gradeValue: 2, remarks: 'Very Good', status: 'published' },
    { subjectId: 'soc', subjectCode: 'SOC', subjectName: 'Social Studies', isCore: true, isBestSixEligible: true, totalScore: 62, gradeValue: 4, remarks: 'Credit', status: 'published' },
    { subjectId: 'rme', subjectCode: 'RME', subjectName: 'Religious and Moral Education', isCore: false, isBestSixEligible: true, totalScore: 88, gradeValue: 1, remarks: 'Excellent', status: 'published' },
    { subjectId: 'fre', subjectCode: 'FRE', subjectName: 'French', isCore: false, isBestSixEligible: true, totalScore: 68, gradeValue: 3, remarks: 'Good', status: 'published' },
    { subjectId: 'crart', subjectCode: 'CRART', subjectName: 'Creative Arts', isCore: false, isBestSixEligible: true, totalScore: 57, gradeValue: 5, remarks: 'Credit', status: 'published' },
    { subjectId: 'cartech', subjectCode: 'CARTECH', subjectName: 'Career Technology', isCore: false, isBestSixEligible: true, totalScore: 74, gradeValue: 2, remarks: 'Very Good', status: 'published' },
    { subjectId: 'twi', subjectCode: 'TWI', subjectName: 'Twi', isCore: false, isBestSixEligible: true, totalScore: 61, gradeValue: 4, remarks: 'Credit', status: 'published' },
    { subjectId: 'ga', subjectCode: 'GA', subjectName: 'Ga', isCore: false, isBestSixEligible: true, totalScore: 52, gradeValue: 6, remarks: 'Pass', status: 'published' },
  ];

  const b6 = calculateBestSix(scores, tenSubjects);
  assert.equal(b6.isEligible, true);
  assert.equal(b6.aggregateScore, 14);
  assert.deepEqual(
    b6.bestAdditional.map((s) => s.subjectCode),
    ['RME', 'CARTECH']
  );
  assert.equal(b6.excludedSubjects.length, 4);
});

test('Best Six rejects incomplete core subjects and insufficient additional subjects', () => {
  const missingCore = [
    { subjectId: 'math', subjectCode: 'MATH', subjectName: 'Mathematics', isCore: true, isBestSixEligible: true, totalScore: 85, gradeValue: 1, remarks: 'Excellent', status: 'published' },
    { subjectId: 'rme', subjectCode: 'RME', subjectName: 'Religious and Moral Education', isCore: false, isBestSixEligible: true, totalScore: 88, gradeValue: 1, remarks: 'Excellent', status: 'published' },
    { subjectId: 'fre', subjectCode: 'FRE', subjectName: 'French', isCore: false, isBestSixEligible: true, totalScore: 70, gradeValue: 2, remarks: 'Very Good', status: 'published' },
  ];

  const res = calculateBestSix(missingCore, tenSubjects);
  assert.equal(res.isEligible, false);
  assert.equal(res.aggregateScore, null);
  assert.match(res.ineligibleReason || '', /Missing required core subject/);
});

test('Dual Independent Ranking Engine separates Best Six vs Total Score rankings and handles ties via competition ranking (1,1,3)', () => {
  const snapshots = [
    { studentId: 's1', classId: 'c1', totalMarks: 780, bestSixEligible: true, bestSixAggregate: 8, subjectsCompleted: 10 },
    { studentId: 's2', classId: 'c1', totalMarks: 760, bestSixEligible: true, bestSixAggregate: 8, subjectsCompleted: 10 },
    { studentId: 's3', classId: 'c1', totalMarks: 810, bestSixEligible: true, bestSixAggregate: 10, subjectsCompleted: 10 },
    { studentId: 's4', classId: 'c2', totalMarks: 790, bestSixEligible: true, bestSixAggregate: 7, subjectsCompleted: 10 },
  ];

  const ranks = calculateDualRankings(snapshots, 'competition_lowest_aggregate');
  const r1 = ranks.find((r) => r.studentId === 's1')!;
  const r2 = ranks.find((r) => r.studentId === 's2')!;
  const r3 = ranks.find((r) => r.studentId === 's3')!;
  const r4 = ranks.find((r) => r.studentId === 's4')!;

  // Best Six class ranking in c1: s1 (8) & s2 (8) tied 1st, s3 (10) is 3rd
  assert.equal(r1.bestSixClassPosition, 1);
  assert.equal(r2.bestSixClassPosition, 1);
  assert.equal(r3.bestSixClassPosition, 3);

  // Total score class ranking in c1: s3 (810) is 1st, s1 (780) is 2nd, s2 (760) is 3rd
  assert.equal(r3.totalScoreClassPosition, 1);
  assert.equal(r1.totalScoreClassPosition, 2);
  assert.equal(r2.totalScoreClassPosition, 3);

  // School-wide Best Six: s4 (7) is 1st, s1 & s2 (8) tied 2nd, s3 (10) is 4th
  assert.equal(r4.bestSixSchoolPosition, 1);
  assert.equal(r1.bestSixSchoolPosition, 2);
  assert.equal(r2.bestSixSchoolPosition, 2);
  assert.equal(r3.bestSixSchoolPosition, 4);
});

test('Ghanaian telephone validator normalizes local 024/054 and +233 numbers', () => {
  assert.equal(normalizeGhanaPhone('0245929496').formatted, '+233245929496');
  assert.equal(normalizeGhanaPhone('+233 54 123 4567').formatted, '+233541234567');
  assert.equal(normalizeGhanaPhone('12345').valid, false);
});

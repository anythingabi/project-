import { supabase } from './supabase.js';

export const LEVELS = ['100', '200', '300', '400', '500', '600'];
export const SEMESTER_NAMES = ['First', 'Second'];

export function academicLevelLabel(level) {
  const map = { '100': '100 Level', '200': '200 Level', '300': '300 Level', '400': '400 Level', '500': '500 Level', '600': '600 Level' };
  return map[level] || level || '—';
}

export function feeApplies(fee, student) {
  if (!fee || !student) return false;
  return (
    (!fee.faculty_id || fee.faculty_id === student.faculty_id) &&
    (!fee.department_id || fee.department_id === student.department_id) &&
    (!fee.programme_id || fee.programme_id === student.programme_id) &&
    (!fee.academic_level || fee.academic_level === student.academic_level)
  );
}

// Aggregates published results into per-semester GPA and overall CGPA (5.0 scale).
export function summarizeResults(results) {
  const terms = new Map();
  let totalUnits = 0;
  let totalPoints = 0;

  for (const result of results || []) {
    const key = `${result.session_id}:${result.semester_id}`;
    if (!terms.has(key)) {
      terms.set(key, {
        key,
        sessionId: result.session_id,
        semesterId: result.semester_id,
        sessionName: result.academic_sessions?.name || 'Session',
        semesterName: result.semesters?.name || 'Semester',
        rows: [],
        units: 0,
        points: 0,
      });
    }
    const term = terms.get(key);
    const units = Number(result.credit_units || 0);
    const point = Number(result.grade_point || 0);
    term.rows.push(result);
    term.units += units;
    term.points += units * point;
    totalUnits += units;
    totalPoints += units * point;
  }

  const semesterOrder = { First: 1, Second: 2 };
  const grouped = [...terms.values()]
    .map((term) => ({ ...term, gpa: term.units ? term.points / term.units : 0 }))
    .sort((a, b) => {
      const session = String(b.sessionName).localeCompare(String(a.sessionName));
      if (session !== 0) return session;
      return (semesterOrder[b.semesterName] || 0) - (semesterOrder[a.semesterName] || 0);
    });

  return {
    terms: grouped,
    totalUnits,
    totalPoints,
    cgpa: totalUnits ? totalPoints / totalUnits : 0,
  };
}

export function classOfDegree(cgpa) {
  const value = Number(cgpa || 0);
  if (value >= 4.5) return 'First Class';
  if (value >= 3.5) return 'Second Class Upper';
  if (value >= 2.4) return 'Second Class Lower';
  if (value >= 1.5) return 'Third Class';
  if (value > 0) return 'Pass';
  return '—';
}

export async function fetchCurrentPeriod() {
  const [{ data: sessions }, { data: semesters }] = await Promise.all([
    supabase.from('academic_sessions').select('*').eq('is_current', true).limit(1),
    supabase.from('semesters').select('*, academic_sessions(id, name, is_current)').eq('is_current', true).limit(1),
  ]);
  return {
    session: sessions?.[0] || null,
    semester: semesters?.[0] || null,
  };
}

export function sortByName(a, b) {
  return String(a.name || a.title || a.code || '').localeCompare(String(b.name || b.title || b.code || ''));
}

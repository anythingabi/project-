import { supabase } from './supabase.js';

// Loads students joined with their profile (name/email). Works for admins
// (all rows) and for a signed-in student (own row only, through RLS).
export async function fetchDirectory() {
  const [studentsRes, profilesRes] = await Promise.all([
    supabase
      .from('students')
      .select('id, matric_number, faculty_id, department_id, programme_id, academic_level, created_at'),
    supabase.from('profiles').select('id, full_name, email, phone, role, created_at'),
  ]);
  if (studentsRes.error) throw studentsRes.error;
  if (profilesRes.error) throw profilesRes.error;

  const profiles = profilesRes.data || [];
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  const students = (studentsRes.data || []).map((student) => ({
    ...student,
    profile: byId.get(student.id) || null,
  }));

  return { students, profiles };
}

export function studentLabel(student) {
  if (!student) return 'Unknown student';
  const name = student.profile?.full_name || 'Unnamed student';
  return student.matric_number ? `${name} (${student.matric_number})` : name;
}

import CrudManager from '../../components/CrudManager.jsx';
import { Loading, Notice, PageHeader } from '../../components/ui.jsx';
import { useQuery } from '../../lib/hooks.js';
import { supabase } from '../../lib/supabase.js';
import { LEVELS, SEMESTER_NAMES, academicLevelLabel } from '../../lib/school.js';
import { formatDate, formatNaira } from '../../lib/format.js';

export function FacultiesAdmin() {
  return (
    <CrudManager
      eyebrow="Catalog"
      title="Faculties"
      description="Create and manage the faculties of the university."
      singular="faculty"
      table="faculties"
      order="name"
      ascending
      searchKeys={['name', 'code']}
      emptyText="No faculties yet. Add the first faculty above."
      columns={[
        { key: 'name', label: 'Faculty' },
        { key: 'code', label: 'Code' },
      ]}
      fields={[
        { name: 'name', label: 'Faculty name', required: true, placeholder: 'Faculty of Science' },
        { name: 'code', label: 'Short code', required: true, placeholder: 'SCI' },
      ]}
    />
  );
}

export function DepartmentsAdmin() {
  const { data: faculties, loading, error } = useQuery(async () => {
    const { data: rows, error: queryError } = await supabase.from('faculties').select('*').order('name');
    if (queryError) throw queryError;
    return rows || [];
  }, []);

  if (loading) return <Loading />;
  if (error) return <Notice tone="error">{error.message}</Notice>;

  return (
    <CrudManager
      eyebrow="Catalog"
      title="Departments"
      description="Departments belong to a faculty."
      singular="department"
      table="departments"
      select="*, faculties(name)"
      order="name"
      ascending
      searchKeys={['name', 'code']}
      emptyText="No departments yet."
      columns={[
        { key: 'name', label: 'Department' },
        { key: 'code', label: 'Code' },
        { key: 'faculty', label: 'Faculty', render: (row) => row.faculties?.name || '—' },
      ]}
      fields={[
        { name: 'name', label: 'Department name', required: true, placeholder: 'Computer Science' },
        { name: 'code', label: 'Short code', required: true, placeholder: 'CSC' },
        {
          name: 'faculty_id',
          label: 'Faculty',
          type: 'select',
          required: true,
          options: (faculties || []).map((faculty) => ({ value: faculty.id, label: faculty.name })),
        },
      ]}
    />
  );
}

export function ProgrammesAdmin() {
  const { data: departments, loading, error } = useQuery(async () => {
    const { data: rows, error: queryError } = await supabase
      .from('departments')
      .select('id, name, faculties(name)')
      .order('name');
    if (queryError) throw queryError;
    return rows || [];
  }, []);

  if (loading) return <Loading />;
  if (error) return <Notice tone="error">{error.message}</Notice>;

  return (
    <CrudManager
      eyebrow="Catalog"
      title="Programmes"
      description="Degree programmes offered by each department."
      singular="programme"
      table="programmes"
      select="*, departments(name, faculties(name))"
      order="name"
      ascending
      searchKeys={['name', 'degree']}
      emptyText="No programmes yet."
      columns={[
        { key: 'name', label: 'Programme' },
        { key: 'degree', label: 'Degree' },
        { key: 'duration_years', label: 'Duration', render: (row) => `${row.duration_years} years` },
        {
          key: 'department',
          label: 'Department',
          render: (row) =>
            row.departments ? `${row.departments.name}${row.departments.faculties ? ` · ${row.departments.faculties.name}` : ''}` : '—',
        },
      ]}
      fields={[
        { name: 'name', label: 'Programme name', required: true, placeholder: 'B.Sc. Computer Science' },
        {
          name: 'department_id',
          label: 'Department',
          type: 'select',
          required: true,
          options: (departments || []).map((dept) => ({
            value: dept.id,
            label: dept.faculties ? `${dept.name} — ${dept.faculties.name}` : dept.name,
          })),
        },
        { name: 'degree', label: 'Degree', required: true, default: 'B.Sc.', placeholder: 'B.Sc.' },
        { name: 'duration_years', label: 'Duration (years)', type: 'number', required: true, default: 4, min: 1, max: 7 },
      ]}
    />
  );
}

export function CoursesAdmin() {
  const { data: departments, loading, error } = useQuery(async () => {
    const { data: rows, error: queryError } = await supabase
      .from('departments')
      .select('id, name, faculties(name)')
      .order('name');
    if (queryError) throw queryError;
    return rows || [];
  }, []);

  if (loading) return <Loading />;
  if (error) return <Notice tone="error">{error.message}</Notice>;

  return (
    <CrudManager
      eyebrow="Catalog"
      title="Courses"
      description="Courses students can register for. Deactivate a course to hide it from registration."
      singular="course"
      table="courses"
      select="*, departments(name)"
      order="code"
      ascending
      searchKeys={['code', 'title']}
      emptyText="No courses yet."
      defaults={{ is_active: true }}
      columns={[
        { key: 'code', label: 'Code' },
        { key: 'title', label: 'Title' },
        { key: 'credit_units', label: 'Units' },
        { key: 'academic_level', label: 'Level', render: (row) => academicLevelLabel(row.academic_level) },
        { key: 'semester_name', label: 'Semester' },
        { key: 'department', label: 'Department', render: (row) => row.departments?.name || '—' },
        { key: 'is_active', label: 'Active', render: (row) => (row.is_active ? 'Yes' : 'No') },
      ]}
      fields={[
        { name: 'code', label: 'Course code', required: true, placeholder: 'CSC101' },
        { name: 'title', label: 'Course title', required: true, placeholder: 'Introduction to Computer Science' },
        { name: 'credit_units', label: 'Credit units', type: 'number', required: true, min: 1, max: 12, default: 3 },
        {
          name: 'department_id',
          label: 'Department',
          type: 'select',
          required: true,
          options: (departments || []).map((dept) => ({ value: dept.id, label: dept.name })),
        },
        {
          name: 'academic_level',
          label: 'Level',
          type: 'select',
          required: true,
          options: LEVELS.map((level) => ({ value: level, label: academicLevelLabel(level) })),
        },
        {
          name: 'semester_name',
          label: 'Semester',
          type: 'select',
          required: true,
          options: SEMESTER_NAMES.map((name) => ({ value: name, label: `${name} semester` })),
        },
        { name: 'description', label: 'Description', type: 'textarea', wide: true, placeholder: 'Optional short description' },
        { name: 'is_active', label: 'Availability', type: 'checkbox', checkboxLabel: 'Open for registration' },
      ]}
    />
  );
}

export function FeesAdmin() {
  const { data, loading, error } = useQuery(async () => {
    const [sessions, faculties, departments, programmes] = await Promise.all([
      supabase.from('academic_sessions').select('id, name').order('name', { ascending: false }),
      supabase.from('faculties').select('id, name').order('name'),
      supabase.from('departments').select('id, name').order('name'),
      supabase.from('programmes').select('id, name').order('name'),
    ]);
    const firstError = sessions.error || faculties.error || departments.error || programmes.error;
    if (firstError) throw firstError;
    return {
      sessions: sessions.data || [],
      faculties: faculties.data || [],
      departments: departments.data || [],
      programmes: programmes.data || [],
    };
  }, []);

  if (loading) return <Loading />;
  if (error) return <Notice tone="error">{error.message}</Notice>;

  const scopeLabel = (fee) => {
    const parts = [];
    if (fee.faculty_id) parts.push('Faculty');
    if (fee.department_id) parts.push('Department');
    if (fee.programme_id) parts.push('Programme');
    if (fee.academic_level) parts.push(`${fee.academic_level} Level`);
    return parts.length ? parts.join(' · ') : 'All students';
  };

  return (
    <CrudManager
      eyebrow="Finance"
      title="School Fees"
      description="Define fees per session. Leave the scope fields empty to apply a fee to all students."
      singular="fee"
      table="school_fees"
      select="*, academic_sessions(name)"
      order="created_at"
      searchKeys={['title']}
      emptyText="No school fees yet."
      defaults={{ is_active: true }}
      columns={[
        { key: 'title', label: 'Fee' },
        { key: 'session', label: 'Session', render: (row) => row.academic_sessions?.name || '—' },
        { key: 'amount', label: 'Amount', render: (row) => formatNaira(row.amount) },
        { key: 'deadline', label: 'Deadline', render: (row) => formatDate(row.deadline) },
        { key: 'scope', label: 'Applies to', render: scopeLabel },
        { key: 'is_active', label: 'Active', render: (row) => (row.is_active ? 'Yes' : 'No') },
      ]}
      fields={[
        { name: 'title', label: 'Fee title', required: true, placeholder: 'Tuition Fee (per session)' },
        {
          name: 'session_id',
          label: 'Academic session',
          type: 'select',
          required: true,
          options: data.sessions.map((session) => ({ value: session.id, label: session.name })),
        },
        { name: 'amount', label: 'Amount (NGN)', type: 'number', required: true, min: 1, step: '0.01', placeholder: '450000' },
        { name: 'deadline', label: 'Payment deadline', type: 'date', required: true },
        {
          name: 'faculty_id',
          label: 'Faculty (optional)',
          type: 'select',
          nullable: true,
          placeholder: 'All faculties',
          options: data.faculties.map((item) => ({ value: item.id, label: item.name })),
        },
        {
          name: 'department_id',
          label: 'Department (optional)',
          type: 'select',
          nullable: true,
          placeholder: 'All departments',
          options: data.departments.map((item) => ({ value: item.id, label: item.name })),
        },
        {
          name: 'programme_id',
          label: 'Programme (optional)',
          type: 'select',
          nullable: true,
          placeholder: 'All programmes',
          options: data.programmes.map((item) => ({ value: item.id, label: item.name })),
        },
        {
          name: 'academic_level',
          label: 'Level (optional)',
          type: 'select',
          nullable: true,
          placeholder: 'All levels',
          options: LEVELS.map((level) => ({ value: level, label: academicLevelLabel(level) })),
        },
        { name: 'is_active', label: 'Availability', type: 'checkbox', checkboxLabel: 'Visible to students' },
      ]}
    />
  );
}

export function AnnouncementsAdmin() {
  return (
    <CrudManager
      eyebrow="Communication"
      title="Announcements"
      description="Announcements appear on the student overview and also create a notification for every targeted user."
      singular="announcement"
      table="announcements"
      order="created_at"
      searchKeys={['title', 'body']}
      emptyText="No announcements yet."
      defaults={{ audience: 'all' }}
      columns={[
        { key: 'title', label: 'Title' },
        { key: 'body', label: 'Message', render: (row) => (row.body.length > 90 ? `${row.body.slice(0, 90)}…` : row.body) },
        { key: 'audience', label: 'Audience' },
        { key: 'created_at', label: 'Published', render: (row) => formatDate(row.created_at) },
      ]}
      fields={[
        { name: 'title', label: 'Title', required: true, wide: true, placeholder: 'Examination timetable released' },
        { name: 'body', label: 'Message', type: 'textarea', required: true, wide: true, rows: 4 },
        {
          name: 'audience',
          label: 'Audience',
          type: 'select',
          required: true,
          options: [
            { value: 'all', label: 'Everyone (students and admins)' },
            { value: 'students', label: 'Students only' },
          ],
        },
      ]}
    />
  );
}

-- Starter reference data. Safe to run more than once.
-- Edit or extend the catalog later from the admin dashboard.

insert into public.faculties (name, code) values
  ('Faculty of Science', 'SCI'),
  ('Faculty of Engineering', 'ENG'),
  ('Faculty of Management Sciences', 'MGT'),
  ('Faculty of Arts and Social Sciences', 'ART')
on conflict (code) do nothing;

insert into public.departments (faculty_id, name, code)
select f.id, d.name, d.code
from (values
  ('SCI', 'Computer Science', 'CSC'),
  ('SCI', 'Mathematics', 'MTH'),
  ('SCI', 'Physics', 'PHY'),
  ('ENG', 'Software Engineering', 'SWE'),
  ('ENG', 'Electrical Engineering', 'EEE'),
  ('MGT', 'Accounting', 'ACC'),
  ('MGT', 'Business Administration', 'BUS'),
  ('ART', 'Economics', 'ECO'),
  ('ART', 'Mass Communication', 'MAC')
) as d(faculty_code, name, code)
join public.faculties f on f.code = d.faculty_code
on conflict (code) do nothing;

insert into public.programmes (department_id, name, degree, duration_years)
select d.id, p.name, p.degree, p.years
from (values
  ('CSC', 'B.Sc. Computer Science', 'B.Sc.', 4),
  ('CSC', 'B.Sc. Information Technology', 'B.Sc.', 4),
  ('MTH', 'B.Sc. Mathematics', 'B.Sc.', 4),
  ('PHY', 'B.Sc. Physics', 'B.Sc.', 4),
  ('SWE', 'B.Eng. Software Engineering', 'B.Eng.', 5),
  ('EEE', 'B.Eng. Electrical and Electronics Engineering', 'B.Eng.', 5),
  ('ACC', 'B.Sc. Accounting', 'B.Sc.', 4),
  ('BUS', 'B.Sc. Business Administration', 'B.Sc.', 4),
  ('ECO', 'B.Sc. Economics', 'B.Sc.', 4),
  ('MAC', 'B.Sc. Mass Communication', 'B.Sc.', 4)
) as p(dept_code, name, degree, years)
join public.departments d on d.code = p.dept_code
on conflict (department_id, name) do nothing;

insert into public.academic_sessions (name, starts_on, ends_on, is_current)
values ('2025/2026', '2025-09-15', '2026-07-31', true)
on conflict (name) do nothing;

insert into public.semesters (session_id, name, starts_on, ends_on, is_current)
select s.id, v.name, v.starts_on::date, v.ends_on::date, v.is_current
from (values
  ('First', '2025-09-15', '2026-01-23', false),
  ('Second', '2026-02-09', '2026-07-10', true)
) as v(name, starts_on, ends_on, is_current)
join public.academic_sessions s on s.name = '2025/2026'
on conflict (session_id, name) do nothing;

insert into public.courses (code, title, credit_units, department_id, academic_level, semester_name)
select c.code, c.title, c.units, d.id, c.level, c.semester
from (values
  ('CSC101', 'Introduction to Computer Science', 3, 'CSC', '100', 'First'),
  ('CSC102', 'Programming Fundamentals', 4, 'CSC', '100', 'Second'),
  ('CSC201', 'Data Structures and Algorithms', 4, 'CSC', '200', 'First'),
  ('CSC202', 'Object Oriented Programming', 3, 'CSC', '200', 'Second'),
  ('CSC301', 'Database Management Systems', 3, 'CSC', '300', 'First'),
  ('CSC302', 'Operating Systems', 3, 'CSC', '300', 'Second'),
  ('CSC401', 'Software Engineering Project', 6, 'CSC', '400', 'Second'),
  ('MTH101', 'Elementary Mathematics I', 3, 'MTH', '100', 'First'),
  ('MTH102', 'Elementary Mathematics II', 3, 'MTH', '100', 'Second'),
  ('SWE101', 'Introduction to Software Engineering', 3, 'SWE', '100', 'First'),
  ('SWE201', 'Web Application Development', 4, 'SWE', '200', 'Second'),
  ('EEE101', 'Basic Electrical Engineering', 3, 'EEE', '100', 'First'),
  ('ACC101', 'Principles of Accounting', 3, 'ACC', '100', 'First'),
  ('ACC201', 'Financial Accounting', 3, 'ACC', '200', 'Second'),
  ('BUS101', 'Introduction to Business', 2, 'BUS', '100', 'First'),
  ('ECO101', 'Principles of Economics', 3, 'ECO', '100', 'First'),
  ('MAC101', 'Introduction to Mass Communication', 2, 'MAC', '100', 'First')
) as c(code, title, units, dept_code, level, semester)
join public.departments d on d.code = c.dept_code
on conflict (code) do nothing;

-- More courses so every seeded department and level has something to register.
insert into public.courses (code, title, credit_units, department_id, academic_level, semester_name)
select c.code, c.title, c.units, d.id, c.level, c.semester
from (values
  ('PHY101', 'General Physics I', 3, 'PHY', '100', 'First'),
  ('PHY102', 'General Physics II', 3, 'PHY', '100', 'Second'),
  ('PHY201', 'Classical Mechanics', 3, 'PHY', '200', 'First'),
  ('PHY202', 'Electricity and Magnetism', 3, 'PHY', '200', 'Second'),
  ('MTH201', 'Linear Algebra', 3, 'MTH', '200', 'First'),
  ('MTH202', 'Calculus II', 3, 'MTH', '200', 'Second'),
  ('MTH301', 'Real Analysis', 3, 'MTH', '300', 'First'),
  ('MTH302', 'Abstract Algebra', 3, 'MTH', '300', 'Second'),
  ('SWE301', 'Software Architecture', 3, 'SWE', '300', 'First'),
  ('SWE302', 'Mobile Application Development', 3, 'SWE', '300', 'Second'),
  ('SWE401', 'Software Testing and Quality Assurance', 4, 'SWE', '400', 'First'),
  ('SWE402', 'Final Year Software Project', 6, 'SWE', '400', 'Second'),
  ('EEE201', 'Circuit Theory', 4, 'EEE', '200', 'First'),
  ('EEE202', 'Digital Electronics', 3, 'EEE', '200', 'Second'),
  ('EEE301', 'Power Systems', 3, 'EEE', '300', 'First'),
  ('EEE401', 'Control Systems', 3, 'EEE', '400', 'First'),
  ('ACC301', 'Cost Accounting', 3, 'ACC', '300', 'First'),
  ('ACC401', 'Auditing and Assurance', 3, 'ACC', '400', 'First'),
  ('BUS201', 'Principles of Management', 3, 'BUS', '200', 'First'),
  ('BUS301', 'Marketing Management', 3, 'BUS', '300', 'First'),
  ('BUS401', 'Business Policy and Strategy', 3, 'BUS', '400', 'First'),
  ('ECO201', 'Microeconomics', 3, 'ECO', '200', 'First'),
  ('ECO301', 'Macroeconomics', 3, 'ECO', '300', 'First'),
  ('ECO401', 'Development Economics', 3, 'ECO', '400', 'First'),
  ('MAC201', 'News Writing and Reporting', 3, 'MAC', '200', 'First'),
  ('MAC301', 'Broadcast Journalism', 3, 'MAC', '300', 'First'),
  ('MAC401', 'Media Law and Ethics', 3, 'MAC', '400', 'First')
) as c(code, title, units, dept_code, level, semester)
join public.departments d on d.code = c.dept_code
on conflict (code) do nothing;

insert into public.school_fees (title, session_id, amount, deadline, is_active)
select 'Tuition Fee (per session)', s.id, 450000.00, '2026-03-31', true
from public.academic_sessions s
where s.name = '2025/2026'
  and not exists (select 1 from public.school_fees f where f.title = 'Tuition Fee (per session)' and f.session_id = s.id);

insert into public.school_fees (title, session_id, amount, deadline, is_active)
select 'ICT and Library Fee', s.id, 25000.00, '2026-03-31', true
from public.academic_sessions s
where s.name = '2025/2026'
  and not exists (select 1 from public.school_fees f where f.title = 'ICT and Library Fee' and f.session_id = s.id);

insert into public.announcements (title, body, audience)
select 'Welcome to the 2025/2026 session', 'Course registration is now open. Fund your wallet and clear your school fees before the deadline.', 'students'
where not exists (select 1 from public.announcements where title = 'Welcome to the 2025/2026 session');

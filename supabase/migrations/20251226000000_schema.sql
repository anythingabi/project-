-- Aurelia University Management Platform
-- Core schema: tables, indexes, functions, triggers and Row Level Security.
-- Apply with `supabase db push` or paste into the Supabase SQL editor.

create extension if not exists pgcrypto;

-- =====================================================================
-- 1. Reference tables
-- =====================================================================

create table public.faculties (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null references public.faculties(id) on delete cascade,
  name text not null,
  code text not null unique,
  created_at timestamptz not null default now(),
  unique (faculty_id, name)
);

create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  name text not null,
  degree text not null default 'B.Sc.',
  duration_years int not null default 4 check (duration_years between 1 and 7),
  created_at timestamptz not null default now(),
  unique (department_id, name)
);

create table public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  name text not null check (name in ('First', 'Second')),
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, name)
);

create unique index academic_sessions_one_current on public.academic_sessions (is_current) where is_current;
create unique index semesters_one_current on public.semesters (is_current) where is_current;

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  credit_units int not null check (credit_units between 1 and 12),
  department_id uuid not null references public.departments(id) on delete cascade,
  academic_level text not null check (academic_level in ('100', '200', '300', '400', '500', '600')),
  semester_name text not null check (semester_name in ('First', 'Second')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index courses_department_idx on public.courses (department_id);

-- =====================================================================
-- 2. People
-- =====================================================================

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text not null default '',
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key references public.profiles(id) on delete cascade,
  matric_number text not null unique,
  faculty_id uuid not null references public.faculties(id),
  department_id uuid not null references public.departments(id),
  programme_id uuid not null references public.programmes(id),
  academic_level text not null check (academic_level in ('100', '200', '300', '400', '500', '600')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.administrators (
  id uuid primary key references public.profiles(id) on delete cascade,
  title text not null default 'Administrator',
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 3. Academics
-- =====================================================================

create table public.course_registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id),
  semester_id uuid not null references public.semesters(id),
  status text not null default 'registered' check (status in ('registered', 'dropped')),
  created_at timestamptz not null default now(),
  unique (student_id, course_id, session_id, semester_id)
);

create index course_registrations_student_idx on public.course_registrations (student_id, session_id, semester_id);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id),
  semester_id uuid not null references public.semesters(id),
  score numeric(5, 2) not null check (score >= 0 and score <= 100),
  grade text not null default 'F',
  grade_point numeric(3, 2) not null default 0,
  credit_units int not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, course_id, session_id, semester_id)
);

create index results_student_idx on public.results (student_id, session_id, semester_id);

-- =====================================================================
-- 4. Money
-- =====================================================================

create table public.school_fees (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  session_id uuid not null references public.academic_sessions(id),
  faculty_id uuid references public.faculties(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  programme_id uuid references public.programmes(id) on delete set null,
  academic_level text check (academic_level in ('100', '200', '300', '400', '500', '600')),
  amount numeric(14, 2) not null check (amount > 0),
  deadline date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index school_fees_session_idx on public.school_fees (session_id);

create table public.wallets (
  student_id uuid primary key references public.students(id) on delete cascade,
  balance numeric(14, 2) not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  purpose text not null check (purpose in ('wallet_funding', 'school_fee')),
  fee_id uuid references public.school_fees(id) on delete set null,
  amount numeric(14, 2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  channel text not null check (channel in ('paystack', 'wallet')),
  reference text not null unique,
  paystack_reference text,
  receipt_number text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index payments_student_idx on public.payments (student_id, created_at desc);
create index payments_status_idx on public.payments (status);
create unique index payments_one_success_per_fee
  on public.payments (student_id, fee_id)
  where purpose = 'school_fee' and status = 'success';

create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  type text not null check (type in ('credit', 'debit')),
  amount numeric(14, 2) not null check (amount > 0),
  status text not null check (status in ('success', 'pending', 'failed')),
  reference text not null unique,
  description text not null,
  payment_id uuid references public.payments(id) on delete set null,
  created_at timestamptz not null default now()
);

create index wallet_transactions_student_idx on public.wallet_transactions (student_id, created_at desc);

-- =====================================================================
-- 5. Communication
-- =====================================================================

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null default 'all' check (audience in ('all', 'students')),
  author_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- =====================================================================
-- 6. Helper functions
-- =====================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.administrators a where a.id = auth.uid());
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- =====================================================================
-- 7. Triggers
-- =====================================================================

-- New auth user -> profile, student record and wallet.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_faculty uuid;
  v_department uuid;
  v_programme uuid;
  v_matric text;
  v_level text;
begin
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(trim(v_meta->>'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(v_meta->>'phone', ''),
    'student'
  )
  on conflict (id) do nothing;

  v_matric := nullif(trim(coalesce(v_meta->>'matric_number', '')), '');
  if v_matric is not null then
    begin
      v_faculty := (v_meta->>'faculty_id')::uuid;
      v_department := (v_meta->>'department_id')::uuid;
      v_programme := (v_meta->>'programme_id')::uuid;
    exception when others then
      raise exception 'Registration details are invalid.';
    end;

    v_level := coalesce(v_meta->>'academic_level', '');
    if v_level not in ('100', '200', '300', '400', '500', '600') then
      raise exception 'Academic level is invalid.';
    end if;

    insert into public.students (id, matric_number, faculty_id, department_id, programme_id, academic_level)
    values (new.id, upper(v_matric), v_faculty, v_department, v_programme, v_level);

    insert into public.wallets (student_id, balance) values (new.id, 0)
    on conflict (student_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profiles: students may edit only their own name and phone. Role changes need an admin.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();

  if new.role is distinct from old.role
     and not public.is_admin()
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only an administrator can change a role.';
  end if;

  if new.id is distinct from old.id then
    raise exception 'Profile id cannot change.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Results: grade and credit units are calculated from the score and the course.
create or replace function public.compute_result_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_units int;
begin
  select c.credit_units into v_units from public.courses c where c.id = new.course_id;
  if v_units is null then
    raise exception 'COURSE_NOT_FOUND';
  end if;

  new.credit_units := v_units;
  new.updated_at := now();

  if new.score >= 70 then
    new.grade := 'A'; new.grade_point := 5.00;
  elsif new.score >= 60 then
    new.grade := 'B'; new.grade_point := 4.00;
  elsif new.score >= 50 then
    new.grade := 'C'; new.grade_point := 3.00;
  elsif new.score >= 45 then
    new.grade := 'D'; new.grade_point := 2.00;
  elsif new.score >= 40 then
    new.grade := 'E'; new.grade_point := 1.00;
  else
    new.grade := 'F'; new.grade_point := 0.00;
  end if;

  return new;
end;
$$;

drop trigger if exists results_compute on public.results;
create trigger results_compute
  before insert or update of score, course_id on public.results
  for each row execute function public.compute_result_fields();

-- Announcements create a notification for every targeted user.
create or replace function public.notify_announcement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, title, body)
  select p.id, new.title, new.body
  from public.profiles p
  where new.audience = 'all'
     or (new.audience = 'students' and p.role = 'student');
  return new;
end;
$$;

drop trigger if exists announcements_notify on public.announcements;
create trigger announcements_notify
  after insert on public.announcements
  for each row execute function public.notify_announcement();

-- =====================================================================
-- 8. Secure money functions (callable by the Worker with the service role)
-- =====================================================================

create or replace function public.set_current_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  update public.academic_sessions set is_current = false where is_current and id <> p_session_id;
  update public.academic_sessions set is_current = true where id = p_session_id;
  if not found then
    raise exception 'SESSION_NOT_FOUND';
  end if;
end;
$$;

create or replace function public.set_current_semester(p_semester_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  update public.semesters set is_current = false where is_current and id <> p_semester_id;
  update public.semesters set is_current = true where id = p_semester_id;
  if not found then
    raise exception 'SEMESTER_NOT_FOUND';
  end if;
end;
$$;

grant execute on function public.set_current_session(uuid) to authenticated;
grant execute on function public.set_current_semester(uuid) to authenticated;

create or replace function public.pay_fee_with_wallet(
  p_student uuid,
  p_fee_id uuid,
  p_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fee public.school_fees;
  v_student public.students;
  v_wallet public.wallets;
  v_payment public.payments;
  v_receipt text;
begin
  if p_reference is null or length(trim(p_reference)) < 6 then
    raise exception 'INVALID_REFERENCE';
  end if;

  select * into v_student from public.students where id = p_student;
  if not found then
    raise exception 'STUDENT_NOT_FOUND';
  end if;

  select * into v_fee from public.school_fees where id = p_fee_id and is_active;
  if not found then
    raise exception 'FEE_NOT_FOUND';
  end if;

  if not (
    (v_fee.faculty_id is null or v_fee.faculty_id = v_student.faculty_id)
    and (v_fee.department_id is null or v_fee.department_id = v_student.department_id)
    and (v_fee.programme_id is null or v_fee.programme_id = v_student.programme_id)
    and (v_fee.academic_level is null or v_fee.academic_level = v_student.academic_level)
  ) then
    raise exception 'FEE_NOT_APPLICABLE';
  end if;

  if exists (
    select 1 from public.payments
    where student_id = p_student and fee_id = p_fee_id
      and purpose = 'school_fee' and status = 'success'
  ) then
    raise exception 'FEE_ALREADY_PAID';
  end if;

  insert into public.wallets (student_id, balance) values (p_student, 0)
  on conflict (student_id) do nothing;

  select * into v_wallet from public.wallets where student_id = p_student for update;

  if v_wallet.balance < v_fee.amount then
    raise exception 'INSUFFICIENT_FUNDS';
  end if;

  update public.wallets
    set balance = balance - v_fee.amount, updated_at = now()
    where student_id = p_student;

  v_receipt := 'AUL-RCPT-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));

  insert into public.payments
    (student_id, purpose, fee_id, amount, status, channel, reference, receipt_number, paid_at)
  values
    (p_student, 'school_fee', p_fee_id, v_fee.amount, 'success', 'wallet', p_reference, v_receipt, now())
  returning * into v_payment;

  insert into public.wallet_transactions
    (student_id, type, amount, status, reference, description, payment_id)
  values
    (p_student, 'debit', v_fee.amount, 'success', 'WTX-' || p_reference,
     'School fee payment: ' || v_fee.title, v_payment.id);

  insert into public.notifications (user_id, title, body)
  values
    (p_student, 'School fee payment successful',
     'Your payment of NGN ' || to_char(v_fee.amount, 'FM999,999,990.00') || ' for ' ||
     v_fee.title || ' was successful. Receipt: ' || v_receipt);

  return jsonb_build_object('status', 'success', 'payment', to_jsonb(v_payment));
end;
$$;

create or replace function public.settle_paystack_payment(
  p_reference text,
  p_paystack_reference text,
  p_amount_kobo bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments;
  v_fee public.school_fees;
  v_receipt text;
begin
  select * into v_payment from public.payments where reference = p_reference for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;

  if v_payment.status = 'success' then
    return jsonb_build_object('status', 'success', 'already_processed', true, 'payment', to_jsonb(v_payment));
  end if;

  if v_payment.status = 'failed' then
    return jsonb_build_object('status', 'failed', 'already_processed', true, 'payment', to_jsonb(v_payment));
  end if;

  if p_amount_kobo is distinct from round(v_payment.amount * 100)::bigint then
    raise exception 'AMOUNT_MISMATCH';
  end if;

  if v_payment.purpose = 'school_fee' then
    if exists (
      select 1 from public.payments p
      where p.student_id = v_payment.student_id and p.fee_id = v_payment.fee_id
        and p.purpose = 'school_fee' and p.status = 'success' and p.id <> v_payment.id
    ) then
      update public.payments
        set status = 'failed', paystack_reference = p_paystack_reference
        where id = v_payment.id
        returning * into v_payment;
      return jsonb_build_object('status', 'failed', 'reason', 'FEE_ALREADY_PAID', 'payment', to_jsonb(v_payment));
    end if;

    select * into v_fee from public.school_fees where id = v_payment.fee_id;
    if not found then
      raise exception 'FEE_NOT_FOUND';
    end if;
  end if;

  v_receipt := 'AUL-RCPT-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));

  update public.payments
    set status = 'success', paid_at = now(), paystack_reference = p_paystack_reference, receipt_number = v_receipt
    where id = v_payment.id
    returning * into v_payment;

  if v_payment.purpose = 'wallet_funding' then
    insert into public.wallets (student_id, balance) values (v_payment.student_id, v_payment.amount)
    on conflict (student_id) do update
      set balance = public.wallets.balance + excluded.balance, updated_at = now();

    insert into public.wallet_transactions
      (student_id, type, amount, status, reference, description, payment_id)
    values
      (v_payment.student_id, 'credit', v_payment.amount, 'success', 'WTX-' || p_reference,
       'Wallet funding via Paystack', v_payment.id);

    insert into public.notifications (user_id, title, body)
    values
      (v_payment.student_id, 'Wallet funded',
       'NGN ' || to_char(v_payment.amount, 'FM999,999,990.00') ||
       ' was added to your wallet. Reference: ' || p_reference);
  else
    insert into public.notifications (user_id, title, body)
    values
      (v_payment.student_id, 'School fee payment successful',
       'Your payment of NGN ' || to_char(v_payment.amount, 'FM999,999,990.00') || ' for ' ||
       v_fee.title || ' was successful. Receipt: ' || v_receipt);
  end if;

  return jsonb_build_object('status', 'success', 'already_processed', false, 'payment', to_jsonb(v_payment));
end;
$$;

create or replace function public.fail_payment(p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.payments
    set status = 'failed'
    where reference = p_reference and status = 'pending';
  return jsonb_build_object('ok', true);
end;
$$;

-- These functions move money. Only the Worker (service role) may call them.
revoke all on function public.pay_fee_with_wallet(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.settle_paystack_payment(text, text, bigint) from public, anon, authenticated;
revoke all on function public.fail_payment(text) from public, anon, authenticated;
grant execute on function public.pay_fee_with_wallet(uuid, uuid, text) to service_role;
grant execute on function public.settle_paystack_payment(text, text, bigint) to service_role;
grant execute on function public.fail_payment(text) to service_role;

-- =====================================================================
-- 9. Row Level Security
-- =====================================================================

alter table public.faculties enable row level security;
alter table public.departments enable row level security;
alter table public.programmes enable row level security;
alter table public.academic_sessions enable row level security;
alter table public.semesters enable row level security;
alter table public.courses enable row level security;
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.administrators enable row level security;
alter table public.course_registrations enable row level security;
alter table public.results enable row level security;
alter table public.school_fees enable row level security;
alter table public.wallets enable row level security;
alter table public.payments enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.announcements enable row level security;
alter table public.notifications enable row level security;

-- Catalog tables: anyone may read them so the sign-up form can load choices.
create policy faculties_read on public.faculties for select to anon, authenticated using (true);
create policy faculties_admin on public.faculties for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy departments_read on public.departments for select to anon, authenticated using (true);
create policy departments_admin on public.departments for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy programmes_read on public.programmes for select to anon, authenticated using (true);
create policy programmes_admin on public.programmes for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Academic sessions and semesters
create policy sessions_read on public.academic_sessions for select to authenticated using (true);
create policy sessions_admin on public.academic_sessions for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy semesters_read on public.semesters for select to authenticated using (true);
create policy semesters_admin on public.semesters for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Courses
create policy courses_read on public.courses for select to authenticated using (is_active or public.is_admin());
create policy courses_admin on public.courses for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Profiles: own row, or everything for admins.
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Note: no insert policy. The auth trigger creates profiles.

-- Students: own row read, academics are managed by admins.
create policy students_read on public.students for select to authenticated using (id = auth.uid() or public.is_admin());
create policy students_admin on public.students for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Administrators
create policy administrators_read on public.administrators for select to authenticated using (id = auth.uid() or public.is_admin());
create policy administrators_admin on public.administrators for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Course registrations: students read their own. Students write through the Worker only.
create policy registrations_read on public.course_registrations for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy registrations_admin on public.course_registrations for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Results: students read only their own published results.
create policy results_read on public.results for select to authenticated using ((student_id = auth.uid() and is_published) or public.is_admin());
create policy results_admin on public.results for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- School fees: active fees for students, everything for admins.
create policy fees_read on public.school_fees for select to authenticated using (is_active or public.is_admin());
create policy fees_admin on public.school_fees for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Wallets: read only. Balances change through secure functions only.
create policy wallets_read on public.wallets for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy wallet_transactions_read on public.wallet_transactions for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy payments_read on public.payments for select to authenticated using (student_id = auth.uid() or public.is_admin());

-- Announcements
create policy announcements_read on public.announcements for select to authenticated
  using (public.is_admin() or audience = 'all' or (audience = 'students' and exists (select 1 from public.students s where s.id = auth.uid())));
create policy announcements_admin on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Notifications
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy notifications_update_own on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_admin on public.notifications for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- 10. Hardening: least-privilege table grants
-- =====================================================================

revoke all on all tables in schema public from anon;
grant select on public.faculties, public.departments, public.programmes to anon;

revoke insert, update, delete on public.wallets, public.wallet_transactions, public.payments from anon, authenticated;
revoke insert, update, delete on public.wallet_transactions from authenticated;

-- Trigger-only tables: students are created by the auth trigger.
revoke insert, delete on public.profiles from authenticated;

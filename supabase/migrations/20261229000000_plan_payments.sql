-- Оплата тарифа счётом Kaspi.
--   1) plan_payments: счета школы. Админ их только читает; создаёт и закрывает Edge Functions (service_role).
--   2) Цена берётся здесь (private.plan_price), из браузера она не принимается.
--   3) Оплаченный счёт включает или продлевает тариф ровно один раз; полный возврат снимает купленный им срок.
-- Отказ — SQLSTATE US001 с готовым текстом для пользователя.

create table public.plan_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  plan text not null check (plan in ('lite', 'pro')),
  term text not null check (term in ('month', 'year')),
  amount integer not null check (amount > 0),
  phone text not null check (phone ~ '^\+7\d{10}$'),
  -- Номер платежа на стороне Kaspi Pay API: пуст, пока счёт не выставлен.
  payment_id text unique,
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'expired', 'failed', 'cancelled', 'refunded')),
  -- Купленный этим платежом отрезок срока: столько снимается при возврате.
  granted_from timestamptz,
  granted_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index plan_payments_school_idx on public.plan_payments (school_id, created_at desc);
alter table public.plan_payments enable row level security;
create policy plan_payments_select on public.plan_payments for select to authenticated
  using (private.is_school_admin(school_id));
revoke all on public.plan_payments from anon, authenticated;
grant select on public.plan_payments to authenticated;
grant all on public.plan_payments to service_role;

create function private.plan_price(p_plan text, p_term text) returns integer
language sql immutable set search_path = '' as $$
  select case p_plan || '/' || p_term
    when 'lite/month' then 9990
    when 'lite/year' then 119880
    when 'pro/month' then 19990
    when 'pro/year' then 167916
  end;
$$;

-- Заводит счёт перед обращением к Kaspi. p_test_amount — временная цена для проверки оплаты.
create function public.create_plan_payment(p_school uuid, p_user uuid, p_plan text, p_term text, p_phone text,
  p_test_amount integer default null)
returns table (order_id uuid, amount integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_current public.school_plans;
  v_price integer := private.plan_price(p_plan, p_term);
begin
  if not exists (select 1 from public.school_memberships m
      where m.school_id = p_school and m.user_id = p_user and m.role = 'admin' and m.is_active) then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;
  if v_price is null then raise exception 'Неизвестный тариф или срок' using errcode = 'US001'; end if;

  -- Блокировка строки тарифа: ограничение на число счетов не обойти одновременными запросами.
  select * into v_current from public.school_plans p where p.school_id = p_school for update;
  if v_current.plan = 'white_label' then
    raise exception 'Тариф White-label продлевается через команду USchool.' using errcode = 'US001';
  end if;
  if v_current.school_id is not null and v_current.paid_until is null then
    raise exception 'Ваш тариф бессрочный, платить не нужно.' using errcode = 'US001';
  end if;
  if p_plan = 'lite' and v_current.plan = 'pro' and not v_current.is_trial
     and v_current.paid_until > now() + interval '3 days' then
    raise exception 'Перейти на Lite можно, когда до конца Pro останется 3 дня.' using errcode = 'US001';
  end if;
  if (select count(*) from public.plan_payments x
      where x.school_id = p_school and x.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Слишком много счетов за час. Попробуйте позже.' using errcode = 'US001';
  end if;

  return query
    insert into public.plan_payments as x (school_id, created_by, plan, term, amount, phone)
    values (p_school, p_user, p_plan, p_term, coalesce(p_test_amount, v_price), p_phone)
    returning x.id, x.amount;
end $$;

-- Применяет состояние платежа, полученное от Kaspi. Повторный вызов ничего не меняет.
-- Возвращает статус счёта после вызова; null — такого счёта нет.
create function public.settle_plan_payment(p_order uuid, p_payment_id text, p_status text, p_amount numeric)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.plan_payments;
  v_current public.school_plans;
  v_from timestamptz := now();
  v_until timestamptz;
begin
  select * into v_pay from public.plan_payments x where x.id = p_order for update;
  if v_pay.id is null then return null; end if;
  if p_payment_id is not null and v_pay.payment_id is not null and v_pay.payment_id <> p_payment_id then
    raise exception 'Счёт % привязан к другому платежу', p_order;
  end if;
  update public.plan_payments set payment_id = coalesce(payment_id, p_payment_id) where id = p_order;

  if p_status = 'completed' then
    -- Деньги получены, даже если счёт у нас уже числился неудачным или просроченным.
    if v_pay.status in ('completed', 'refunded') then return v_pay.status; end if;
    if p_amount is distinct from v_pay.amount then
      raise exception 'Сумма платежа % не совпадает со счётом %', p_amount, p_order;
    end if;

    select * into v_current from public.school_plans p where p.school_id = v_pay.school_id for update;
    if v_current.paid_until > now() then
      if v_current.is_trial then
        -- Остаток пробного периода прибавляется к оплаченному сроку.
        v_from := v_current.paid_until;
      elsif v_current.plan = 'lite' and v_pay.plan = 'pro' then
        -- Остаток Lite переводится в дни Pro по отношению цен.
        v_from := now() + (v_current.paid_until - now())
          * (private.plan_price('lite', 'month')::double precision / private.plan_price('pro', 'month'));
      else
        v_from := v_current.paid_until;
      end if;
    end if;
    v_until := v_from + case v_pay.term when 'month' then interval '1 month' else interval '1 year' end;

    -- Бессрочный тариф (включён владельцем платформы после выставления счёта) оплата не укорачивает.
    if v_current.school_id is null or v_current.paid_until is not null then
      insert into public.school_plans (school_id, plan, period, paid_until)
        values (v_pay.school_id, v_pay.plan, v_pay.term, v_until)
        on conflict (school_id) do update
          set plan = excluded.plan, period = excluded.period, paid_until = excluded.paid_until,
              is_trial = false, updated_at = now();
    end if;
    update public.plan_payments
      set status = 'completed', granted_from = v_from, granted_until = v_until, updated_at = now()
      where id = p_order;
    return 'completed';
  end if;

  if p_status = 'refunded' then
    if v_pay.status = 'completed' then
      update public.school_plans p
        set paid_until = greatest(now(), p.paid_until - (v_pay.granted_until - v_pay.granted_from)), updated_at = now()
        where p.school_id = v_pay.school_id and p.plan = v_pay.plan and p.paid_until is not null;
    end if;
    update public.plan_payments set status = 'refunded', updated_at = now() where id = p_order;
    return 'refunded';
  end if;

  if p_status in ('expired', 'failed', 'cancelled') and v_pay.status = 'pending' then
    update public.plan_payments set status = p_status, updated_at = now() where id = p_order;
    return p_status;
  end if;
  return v_pay.status;
end $$;

revoke all on function public.create_plan_payment(uuid, uuid, text, text, text, integer),
  public.settle_plan_payment(uuid, text, text, numeric) from public, anon, authenticated;
grant execute on function public.create_plan_payment(uuid, uuid, text, text, text, integer),
  public.settle_plan_payment(uuid, text, text, numeric) to service_role;

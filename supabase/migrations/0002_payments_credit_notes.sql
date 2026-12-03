-- Pagamentos parciais e notas de crédito.

-- 1) Novos tipos e estados
do $$
declare r record;
begin
  for r in select conname from pg_constraint
    where conrelid = 'public.invoices'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%type = ANY%' or pg_get_constraintdef(oid) ilike '%status = ANY%' or pg_get_constraintdef(oid) ilike '%proforma%')
  loop
    execute format('alter table public.invoices drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.invoices
  add constraint invoices_type_check check (type in ('FT','FR','PP','NC')),
  add constraint invoices_status_check check (status in ('pendente','paga','anulada','proforma','regularizada','emitida')),
  add constraint invoices_kind_status_check check ((type = 'PP') = (status = 'proforma') and (type = 'NC') = (status = 'emitida')),
  add column ref_invoice_id uuid references public.invoices(id) on delete cascade,
  add column credit_reason text not null default '' check (length(credit_reason) <= 500),
  add constraint invoices_nc_ref_check check ((type = 'NC') = (ref_invoice_id is not null));
create index invoices_ref_idx on public.invoices(ref_invoice_id);

-- 2) Pagamentos
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount numeric(16,2) not null check (amount > 0),
  paid_date date not null,
  method text not null default 'Numerário' check (length(method) <= 60),
  created_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments(invoice_id);
create index payments_owner_idx on public.payments(owner_id);
alter table public.payments enable row level security;
create policy payments_select on public.payments for select to authenticated using (owner_id = (select auth.uid()));

-- Factura-recibo nasce paga: regista o pagamento automaticamente.
create or replace function public.fr_auto_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'FR' then
    insert into public.payments(owner_id, invoice_id, amount, paid_date, method)
    values (new.owner_id, new.id, new.total, new.issue_date, coalesce(new.pay_method, 'Numerário'));
  end if;
  return new;
end $$;
revoke all on function public.fr_auto_payment() from public, anon, authenticated;
create trigger invoices_fr_payment after insert on public.invoices for each row execute function public.fr_auto_payment();

-- Facturas já pagas antes desta migração
insert into public.payments(owner_id, invoice_id, amount, paid_date, method)
select i.owner_id, i.id, i.total, coalesce(i.paid_date, i.issue_date), coalesce(i.pay_method, 'Numerário')
from public.invoices i
where i.type in ('FT','FR') and i.status = 'paga' and not exists (select 1 from public.payments p where p.invoice_id = i.id);

-- 3) Saldo = total - pagamentos - notas de crédito
create or replace function public.invoice_balance(p_id uuid)
returns numeric language sql stable set search_path = '' as $$
  select i.total
       - coalesce((select sum(p.amount) from public.payments p where p.invoice_id = i.id), 0)
       - coalesce((select sum(n.total) from public.invoices n where n.ref_invoice_id = i.id and n.type = 'NC'), 0)
  from public.invoices i where i.id = p_id;
$$;
revoke all on function public.invoice_balance(uuid) from public, anon;
grant execute on function public.invoice_balance(uuid) to authenticated;

-- Recalcula o estado de uma factura (uso interno)
create or replace function public.refresh_invoice_status(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.invoices%rowtype; v_bal numeric; v_paid numeric; v_last date; v_method text; v_new text;
begin
  select * into v from public.invoices where id = p_id;
  if not found or v.type not in ('FT','FR') or v.status = 'anulada' then return; end if;
  v_bal := public.invoice_balance(p_id);
  select coalesce(sum(amount),0), max(paid_date) into v_paid, v_last from public.payments where invoice_id = p_id;
  select method into v_method from public.payments where invoice_id = p_id order by paid_date desc, created_at desc limit 1;
  v_new := case when v_bal > 0 then 'pendente' when v_paid > 0 then 'paga' else 'regularizada' end;
  perform set_config('app.rpc', '1', true);
  update public.invoices set status = v_new,
         paid_date = case when v_new = 'paga' then v_last else null end,
         pay_method = case when v_new = 'paga' then v_method else null end
   where id = p_id;
  perform set_config('app.rpc', '', true);
end $$;
revoke all on function public.refresh_invoice_status(uuid) from public, anon, authenticated;

create or replace function public.register_payment(p_invoice uuid, p_amount numeric, p_date date, p_method text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v public.invoices%rowtype; v_bal numeric;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v from public.invoices where id = p_invoice and owner_id = v_uid for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if v.type not in ('FT','FR') or v.status in ('anulada','proforma') then raise exception 'payment_not_allowed'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_date is null then raise exception 'date_required'; end if;
  if p_date < v.issue_date then raise exception 'payment_before_issue'; end if;
  v_bal := public.invoice_balance(p_invoice);
  if round(p_amount, 2) > v_bal then raise exception 'payment_exceeds_balance'; end if;
  insert into public.payments(owner_id, invoice_id, amount, paid_date, method)
  values (v_uid, p_invoice, round(p_amount, 2), p_date, left(coalesce(nullif(btrim(p_method), ''), 'Numerário'), 60));
  perform public.refresh_invoice_status(p_invoice);
end $$;
revoke all on function public.register_payment(uuid, numeric, date, text) from public, anon;
grant execute on function public.register_payment(uuid, numeric, date, text) to authenticated;

create or replace function public.remove_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); p public.payments%rowtype; v public.invoices%rowtype;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into p from public.payments where id = p_payment and owner_id = v_uid;
  if not found then raise exception 'payment_not_found'; end if;
  select * into v from public.invoices where id = p.invoice_id for update;
  if v.status = 'anulada' then raise exception 'invoice_annulled'; end if;
  if v.type = 'FR' then raise exception 'fr_payment_locked'; end if;
  delete from public.payments where id = p_payment;
  perform public.refresh_invoice_status(p.invoice_id);
end $$;
revoke all on function public.remove_payment(uuid) from public, anon;
grant execute on function public.remove_payment(uuid) to authenticated;

-- 4) Nota de crédito
create or replace function public.issue_credit_note(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); o public.invoices%rowtype;
  v_issue date := nullif(p->>'issue_date','')::date; v_reason text := btrim(coalesce(p->>'reason',''));
  v_full boolean := coalesce((p->>'full')::boolean, false);
  v_year int; v_seq int; v_id uuid := gen_random_uuid(); v_number text;
  v_net numeric; v_vat numeric; v_credited numeric; v_lines jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into o from public.invoices where id = nullif(p->>'invoice_id','')::uuid and owner_id = v_uid for update;
  if not found then raise exception 'invoice_not_found'; end if;
  if o.type not in ('FT','FR') or o.status = 'anulada' then raise exception 'credit_not_allowed'; end if;
  if length(v_reason) < 3 then raise exception 'reason_required'; end if;
  if v_issue is null then raise exception 'issue_date_required'; end if;
  if v_issue < o.issue_date then raise exception 'credit_before_issue'; end if;

  select coalesce(sum(n.total),0) into v_credited from public.invoices n where n.ref_invoice_id = o.id and n.type = 'NC';
  if v_full then
    if v_credited > 0 then raise exception 'full_after_credit'; end if;
    select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'price', l.price, 'discount', l.discount, 'vat', l.vat) order by l.position)
      into v_lines from public.invoice_lines l where l.invoice_id = o.id;
  else
    v_lines := p->'lines';
  end if;
  if coalesce(jsonb_typeof(v_lines), '') <> 'array' or jsonb_array_length(v_lines) = 0 then raise exception 'no_lines'; end if;
  if jsonb_array_length(v_lines) > 200 then raise exception 'too_many_lines'; end if;

  select coalesce(sum(n.net), 0), coalesce(sum(round(n.net * s.vt / 100, 2)), 0)
    into v_net, v_vat
  from (
    select (e.obj->>'qty')::numeric as q, (e.obj->>'price')::numeric as pr,
           coalesce((e.obj->>'discount')::numeric, 0) as dc, coalesce((e.obj->>'vat')::numeric, 14) as vt
    from jsonb_array_elements(v_lines) as e(obj)
  ) s,
  lateral (select round(s.q * s.pr, 2) as gross) g,
  lateral (select g.gross - round(g.gross * s.dc / 100, 2) as net) n;

  if v_net + v_vat <= 0 then raise exception 'invalid_amount'; end if;
  if v_net + v_vat > o.total - v_credited then raise exception 'credit_exceeds_invoice'; end if;

  v_year := extract(year from v_issue)::int;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || 'NC' || v_year::text || o.is_example::text, 0));
  select coalesce(max(i.seq), 0) + 1 into v_seq from public.invoices i
   where i.owner_id = v_uid and i.type = 'NC' and i.year = v_year and i.is_example = o.is_example;
  v_number := case when o.is_example then 'EX ' else '' end || 'NC ' || v_year::text || '/' || lpad(v_seq::text, 4, '0');

  insert into public.invoices(id, owner_id, client_id, client_snapshot, type, year, seq, number, issue_date, due_date, status,
                              currency, fx_rate, net, vat, total, total_aoa, notes, exemption_reason, is_example, ref_invoice_id, credit_reason)
  values (v_id, v_uid, o.client_id, o.client_snapshot, 'NC', v_year, v_seq, v_number, v_issue, v_issue, 'emitida',
          o.currency, o.fx_rate, v_net, v_vat, v_net + v_vat, round((v_net + v_vat) * o.fx_rate, 2),
          '', case when exists (select 1 from jsonb_array_elements(v_lines) e where coalesce((e.value->>'vat')::numeric,14) = 0) then o.exemption_reason else '' end,
          o.is_example, o.id, v_reason);

  insert into public.invoice_lines(invoice_id, owner_id, position, description, qty, price, discount, vat)
  select v_id, v_uid, e.ord::int, btrim(coalesce(e.obj->>'description','')), (e.obj->>'qty')::numeric,
         (e.obj->>'price')::numeric, coalesce((e.obj->>'discount')::numeric, 0), coalesce((e.obj->>'vat')::numeric, 14)
  from jsonb_array_elements(v_lines) with ordinality as e(obj, ord);

  perform public.refresh_invoice_status(o.id);
  return v_id;
end $$;
revoke all on function public.issue_credit_note(jsonb) from public, anon;
grant execute on function public.issue_credit_note(jsonb) to authenticated;

-- 5) Protecção: estado e pagamentos só pelos fluxos acima; anular só sem movimentos
create or replace function public.guard_invoice_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.type = 'NC' then raise exception 'invoice_immutable' using errcode = 'P0001'; end if;
  if old.type <> 'PP' then
    if new.owner_id is distinct from old.owner_id or new.type is distinct from old.type
      or new.year is distinct from old.year or new.seq is distinct from old.seq
      or new.number is distinct from old.number or new.issue_date is distinct from old.issue_date
      or new.due_date is distinct from old.due_date or new.client_snapshot is distinct from old.client_snapshot
      or new.currency is distinct from old.currency or new.fx_rate is distinct from old.fx_rate
      or new.net is distinct from old.net or new.vat is distinct from old.vat
      or new.total is distinct from old.total or new.total_aoa is distinct from old.total_aoa
      or new.public_token is distinct from old.public_token or new.exemption_reason is distinct from old.exemption_reason
      or new.ref_invoice_id is distinct from old.ref_invoice_id or new.credit_reason is distinct from old.credit_reason then
      raise exception 'invoice_immutable' using errcode = 'P0001';
    end if;
    if old.status = 'anulada' and new.status is distinct from old.status then
      raise exception 'invoice_annulled' using errcode = 'P0001';
    end if;
    if (new.status is distinct from old.status or new.paid_date is distinct from old.paid_date or new.pay_method is distinct from old.pay_method)
       and coalesce(current_setting('app.rpc', true), '') <> '1' then
      if new.status = 'anulada' and new.paid_date is not distinct from old.paid_date and new.pay_method is not distinct from old.pay_method then
        if exists (select 1 from public.invoices n where n.ref_invoice_id = old.id) then raise exception 'annul_blocked_credit' using errcode = 'P0001'; end if;
        if old.type = 'FT' and exists (select 1 from public.payments p where p.invoice_id = old.id) then raise exception 'annul_blocked_payments' using errcode = 'P0001'; end if;
      else
        raise exception 'use_payment_flow' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end $$;

-- 6) Página pública: saldo e referência
create or replace function public.get_public_invoice(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'invoice', jsonb_build_object(
      'number', i.number, 'type', i.type, 'issue_date', i.issue_date, 'due_date', i.due_date, 'status', i.status,
      'currency', i.currency, 'fx_rate', i.fx_rate, 'net', i.net, 'vat', i.vat, 'total', i.total, 'total_aoa', i.total_aoa,
      'notes', i.notes, 'exemption_reason', i.exemption_reason, 'paid_date', i.paid_date,
      'client_name', i.client_snapshot->>'name', 'client_nif', i.client_snapshot->>'nif',
      'credit_reason', i.credit_reason,
      'ref_number', (select r.number from public.invoices r where r.id = i.ref_invoice_id),
      'balance', case when i.type in ('FT','FR') then public.invoice_balance(i.id) end),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'price', l.price,
                'discount', l.discount, 'vat', l.vat) order by l.position), '[]'::jsonb)
              from public.invoice_lines l where l.invoice_id = i.id),
    'company', (select jsonb_build_object('name', c.name, 'nif', c.nif, 'address', c.address, 'phone', c.phone,
                'whatsapp', c.whatsapp, 'email', c.email, 'bank', c.bank, 'iban', c.iban, 'footer', c.footer)
                from public.companies c where c.owner_id = i.owner_id)
  )
  from public.invoices i
  where p_token is not null and length(p_token) >= 24 and i.public_token = p_token;
$$;

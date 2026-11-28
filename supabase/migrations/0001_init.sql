-- Factura Aqui: esquema inicial
-- Cada utilizador só vê e altera os seus próprios dados (RLS).
-- Facturas são emitidas por função no servidor (numeração sequencial, totais calculados no servidor).

create table public.companies (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '' check (length(name) <= 200),
  nif text not null default '' check (length(nif) <= 40),
  address text not null default '' check (length(address) <= 500),
  phone text not null default '' check (length(phone) <= 40),
  whatsapp text not null default '' check (length(whatsapp) <= 40),
  email text not null default '' check (length(email) <= 200),
  bank text not null default '' check (length(bank) <= 120),
  iban text not null default '' check (length(iban) <= 60),
  default_vat numeric(5,2) not null default 14 check (default_vat between 0 and 100),
  term_days int not null default 30 check (term_days between 0 and 365),
  usd_rate numeric(12,4) check (usd_rate is null or usd_rate > 0),
  footer text not null default 'Documento sem validade fiscal (software não certificado pela AGT).' check (length(footer) <= 500),
  created_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0 and length(name) <= 200),
  nif text not null default '' check (length(nif) <= 40),
  phone text not null default '' check (length(phone) <= 40),
  email text not null default '' check (length(email) <= 200),
  address text not null default '' check (length(address) <= 500),
  is_example boolean not null default false,
  created_at timestamptz not null default now()
);
create index clients_owner_idx on public.clients(owner_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0 and length(name) <= 200),
  price numeric(14,2) not null default 0 check (price >= 0),
  vat numeric(5,2) not null default 14 check (vat between 0 and 100),
  unit text not null default 'un' check (length(unit) <= 20),
  kind text not null default 'servico' check (kind in ('servico','produto')),
  is_example boolean not null default false,
  created_at timestamptz not null default now()
);
create index products_owner_idx on public.products(owner_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  client_snapshot jsonb not null,
  type text not null check (type in ('FT','FR','PP')),
  year int not null,
  seq int not null,
  number text not null,
  issue_date date not null,
  due_date date not null,
  status text not null check (status in ('pendente','paga','anulada','proforma')),
  currency text not null default 'AOA' check (currency in ('AOA','USD')),
  fx_rate numeric(12,4) not null default 1 check (fx_rate > 0),
  net numeric(16,2) not null,
  vat numeric(16,2) not null,
  total numeric(16,2) not null,
  total_aoa numeric(16,2) not null,
  notes text not null default '' check (length(notes) <= 2000),
  exemption_reason text not null default '' check (length(exemption_reason) <= 500),
  pay_method text check (pay_method is null or length(pay_method) <= 60),
  paid_date date,
  annulled_at date,
  public_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  check ((type = 'PP') = (status = 'proforma')),
  unique (owner_id, type, year, seq, is_example)
);
create index invoices_owner_date_idx on public.invoices(owner_id, issue_date desc);
create index invoices_client_idx on public.invoices(client_id);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  position int not null,
  description text not null check (length(btrim(description)) > 0 and length(description) <= 300),
  qty numeric(12,3) not null check (qty > 0),
  price numeric(14,2) not null check (price >= 0),
  discount numeric(5,2) not null default 0 check (discount between 0 and 100),
  vat numeric(5,2) not null default 14 check (vat between 0 and 100)
);
create index invoice_lines_invoice_idx on public.invoice_lines(invoice_id);
create index invoice_lines_owner_idx on public.invoice_lines(owner_id);

-- RLS
alter table public.companies enable row level security;
alter table public.clients enable row level security;
alter table public.products enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;

create policy companies_select on public.companies for select to authenticated using (owner_id = (select auth.uid()));
create policy companies_insert on public.companies for insert to authenticated with check (owner_id = (select auth.uid()));
create policy companies_update on public.companies for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy clients_all on public.clients for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy products_all on public.products for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy invoices_select on public.invoices for select to authenticated using (owner_id = (select auth.uid()));
create policy invoices_update on public.invoices for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy invoices_delete on public.invoices for delete to authenticated using (owner_id = (select auth.uid()) and (type = 'PP' or is_example));

create policy invoice_lines_select on public.invoice_lines for select to authenticated using (owner_id = (select auth.uid()));

-- Facturas emitidas não mudam de valor: só estado de pagamento, anulação e observações.
create or replace function public.guard_invoice_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.type <> 'PP' and (
       new.owner_id is distinct from old.owner_id or new.type is distinct from old.type
    or new.year is distinct from old.year or new.seq is distinct from old.seq
    or new.number is distinct from old.number or new.issue_date is distinct from old.issue_date
    or new.due_date is distinct from old.due_date or new.client_snapshot is distinct from old.client_snapshot
    or new.currency is distinct from old.currency or new.fx_rate is distinct from old.fx_rate
    or new.net is distinct from old.net or new.vat is distinct from old.vat
    or new.total is distinct from old.total or new.total_aoa is distinct from old.total_aoa
    or new.public_token is distinct from old.public_token or new.exemption_reason is distinct from old.exemption_reason
  ) then
    raise exception 'invoice_immutable' using errcode = 'P0001';
  end if;
  if old.status = 'anulada' and new.status is distinct from old.status then
    raise exception 'invoice_annulled' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_invoice_update() from public, anon, authenticated;
create trigger invoices_guard before update on public.invoices
  for each row execute function public.guard_invoice_update();

-- Emissão atómica: número sequencial por tipo/ano, totais calculados aqui.
create or replace function public.issue_invoice(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_type text := p->>'type';
  v_issue date := nullif(p->>'issue_date','')::date;
  v_due date;
  v_year int;
  v_seq int;
  v_id uuid := gen_random_uuid();
  v_cur text := coalesce(nullif(p->>'currency',''), 'AOA');
  v_fx numeric := 1;
  v_client uuid := nullif(p->>'client_id','')::uuid;
  v_snap jsonb;
  v_net numeric;
  v_vat numeric;
  v_example boolean := coalesce((p->>'is_example')::boolean, false);
  v_status text;
  v_number text;
  v_reason text := btrim(coalesce(p->>'exemption_reason',''));
  v_has_exempt boolean;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if v_type is null or v_type not in ('FT','FR','PP') then raise exception 'invalid_type'; end if;
  if v_issue is null then raise exception 'issue_date_required'; end if;
  if coalesce(jsonb_typeof(p->'lines'), '') <> 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'no_lines'; end if;
  if jsonb_array_length(p->'lines') > 200 then raise exception 'too_many_lines'; end if;
  if v_cur not in ('AOA','USD') then raise exception 'invalid_currency'; end if;
  if v_cur = 'USD' then
    v_fx := nullif(p->>'fx_rate','')::numeric;
    if v_fx is null or v_fx <= 0 then raise exception 'fx_required'; end if;
  end if;

  v_year := extract(year from v_issue)::int;
  v_due := case when v_type = 'FR' then v_issue else coalesce(nullif(p->>'due_date','')::date, v_issue) end;

  if v_client is not null then
    select jsonb_build_object('name', c.name, 'nif', c.nif, 'address', c.address, 'email', c.email, 'phone', c.phone)
      into v_snap from public.clients c where c.id = v_client and c.owner_id = v_uid;
    if v_snap is null then raise exception 'client_not_found'; end if;
  else
    v_snap := jsonb_build_object('name', 'Consumidor final', 'nif', '999999999', 'address', '', 'email', '', 'phone', '');
  end if;

  select coalesce(sum(n.net), 0), coalesce(sum(round(n.net * s.vt / 100, 2)), 0), coalesce(bool_or(s.vt = 0), false)
    into v_net, v_vat, v_has_exempt
  from (
    select (e.obj->>'qty')::numeric as q, (e.obj->>'price')::numeric as pr,
           coalesce((e.obj->>'discount')::numeric, 0) as dc, coalesce((e.obj->>'vat')::numeric, 14) as vt
    from jsonb_array_elements(p->'lines') as e(obj)
  ) s,
  lateral (select round(s.q * s.pr, 2) as gross) g,
  lateral (select g.gross - round(g.gross * s.dc / 100, 2) as net) n;

  if v_has_exempt and v_reason = '' then raise exception 'exemption_reason_required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || v_type || v_year::text || v_example::text, 0));
  select coalesce(max(i.seq), 0) + 1 into v_seq
    from public.invoices i where i.owner_id = v_uid and i.type = v_type and i.year = v_year and i.is_example = v_example;
  v_number := case when v_example then 'EX ' else '' end || v_type || ' ' || v_year::text || '/' || lpad(v_seq::text, 4, '0');
  v_status := case v_type when 'FT' then 'pendente' when 'FR' then 'paga' else 'proforma' end;

  insert into public.invoices(id, owner_id, client_id, client_snapshot, type, year, seq, number, issue_date, due_date,
                              status, currency, fx_rate, net, vat, total, total_aoa, notes, exemption_reason,
                              pay_method, paid_date, is_example)
  values (v_id, v_uid, v_client, v_snap, v_type, v_year, v_seq, v_number, v_issue, v_due,
          v_status, v_cur, v_fx, v_net, v_vat, v_net + v_vat, round((v_net + v_vat) * v_fx, 2),
          coalesce(p->>'notes', ''), case when v_has_exempt then v_reason else '' end,
          case when v_type = 'FR' then coalesce(nullif(p->>'pay_method',''), 'Numerário') end,
          case when v_type = 'FR' then v_issue end, v_example);

  insert into public.invoice_lines(invoice_id, owner_id, position, description, qty, price, discount, vat)
  select v_id, v_uid, e.ord::int, btrim(coalesce(e.obj->>'description','')), (e.obj->>'qty')::numeric,
         (e.obj->>'price')::numeric, coalesce((e.obj->>'discount')::numeric, 0), coalesce((e.obj->>'vat')::numeric, 14)
  from jsonb_array_elements(p->'lines') with ordinality as e(obj, ord);

  return v_id;
end;
$$;
revoke all on function public.issue_invoice(jsonb) from public, anon;
grant execute on function public.issue_invoice(jsonb) to authenticated;

-- Página pública da factura (link enviado ao cliente por WhatsApp). Só expõe o necessário.
create or replace function public.get_public_invoice(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'invoice', jsonb_build_object(
      'number', i.number, 'type', i.type, 'issue_date', i.issue_date, 'due_date', i.due_date, 'status', i.status,
      'currency', i.currency, 'fx_rate', i.fx_rate, 'net', i.net, 'vat', i.vat, 'total', i.total, 'total_aoa', i.total_aoa,
      'notes', i.notes, 'exemption_reason', i.exemption_reason, 'paid_date', i.paid_date,
      'client_name', i.client_snapshot->>'name', 'client_nif', i.client_snapshot->>'nif'),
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
revoke all on function public.get_public_invoice(text) from public;
grant execute on function public.get_public_invoice(text) to anon, authenticated;

-- RačuniAvto — Začetna shema baze podatkov, RLS pravila in zasebna shramba
-- Zaženite v Supabase SQL Editorju ali prek Supabase CLI (`supabase db push`)

create extension if not exists "pgcrypto";

-- 1. Tabela prejetih računov
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'uploaded' check (
    status in (
      'uploaded',
      'ocr_processing',
      'for_review',
      'confirmed',
      'exported',
      'ocr_error',
      'rejected'
    )
  ),
  rejection_reason text,

  -- Priložen dokument v zasebnem Storage bucketu
  file_path text,
  file_name text,
  file_mime text,
  file_size bigint,

  -- Izvlečeni in potrjeni podatki računa
  supplier_name text,
  supplier_vat_id text,
  invoice_number text,
  issue_date date,
  due_date date,
  net_amount numeric(12, 2),
  vat_rate numeric(5, 2),
  vat_amount numeric(12, 2),
  gross_amount numeric(12, 2),
  currency text not null default 'EUR',
  iban text,
  reference text,

  -- OCR metapodatki
  ocr_raw_text text,
  ocr_confidence jsonb not null default '{}'::jsonb,
  has_low_confidence boolean not null default false,
  ocr_error text,

  -- Časovni žigi življenjskega cikla
  confirmed_at timestamptz,
  exported_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_invoices_user_created
  on public.invoices (user_id, created_at desc);

create index if not exists idx_invoices_user_status
  on public.invoices (user_id, status);

create index if not exists idx_invoices_user_due_date
  on public.invoices (user_id, due_date);

create index if not exists idx_invoices_duplicate_lookup
  on public.invoices (user_id, lower(coalesce(supplier_name, '')), lower(coalesce(invoice_number, '')));

-- Samodejno posodabljanje updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row
  execute function public.set_updated_at();

-- 2. Dnevnik sprememb na računu
create table if not exists public.invoice_audit_logs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  changes jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_invoice_created
  on public.invoice_audit_logs (invoice_id, created_at desc);

-- 3. Zgodovina izvozov CSV
create table if not exists public.csv_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  invoice_count integer not null check (invoice_count >= 0),
  total_gross_amount numeric(12, 2) not null default 0,
  storage_path text,
  created_at timestamptz not null default now()
);

create index if not exists idx_csv_exports_user_created
  on public.csv_exports (user_id, created_at desc);

create table if not exists public.csv_export_items (
  export_id uuid not null references public.csv_exports(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  primary key (export_id, invoice_id)
);

-- 4. Row Level Security (RLS)
alter table public.invoices enable row level security;
alter table public.invoice_audit_logs enable row level security;
alter table public.csv_exports enable row level security;
alter table public.csv_export_items enable row level security;

-- Politike za invoices
drop policy if exists "Uporabnik vidi samo svoje racune" on public.invoices;
create policy "Uporabnik vidi samo svoje racune"
  on public.invoices for select
  using (auth.uid() = user_id);

drop policy if exists "Uporabnik dodaja samo svoje racune" on public.invoices;
create policy "Uporabnik dodaja samo svoje racune"
  on public.invoices for insert
  with check (auth.uid() = user_id);

drop policy if exists "Uporabnik ureja samo svoje racune" on public.invoices;
create policy "Uporabnik ureja samo svoje racune"
  on public.invoices for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Uporabnik brise samo svoje racune" on public.invoices;
create policy "Uporabnik brise samo svoje racune"
  on public.invoices for delete
  using (auth.uid() = user_id);

-- Politike za invoice_audit_logs
drop policy if exists "Uporabnik vidi dnevnik svojih racunov" on public.invoice_audit_logs;
create policy "Uporabnik vidi dnevnik svojih racunov"
  on public.invoice_audit_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Uporabnik dodaja zapise dnevnika svojih racunov" on public.invoice_audit_logs;
create policy "Uporabnik dodaja zapise dnevnika svojih racunov"
  on public.invoice_audit_logs for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.invoices i
      where i.id = invoice_id and i.user_id = auth.uid()
    )
  );

-- Politike za csv_exports
drop policy if exists "Uporabnik vidi svoje izvoze" on public.csv_exports;
create policy "Uporabnik vidi svoje izvoze"
  on public.csv_exports for select
  using (auth.uid() = user_id);

drop policy if exists "Uporabnik ustvarja svoje izvoze" on public.csv_exports;
create policy "Uporabnik ustvarja svoje izvoze"
  on public.csv_exports for insert
  with check (auth.uid() = user_id);

drop policy if exists "Uporabnik brise svoje izvoze" on public.csv_exports;
create policy "Uporabnik brise svoje izvoze"
  on public.csv_exports for delete
  using (auth.uid() = user_id);

-- Politike za csv_export_items
drop policy if exists "Uporabnik vidi postavke svojih izvozov" on public.csv_export_items;
create policy "Uporabnik vidi postavke svojih izvozov"
  on public.csv_export_items for select
  using (
    exists (
      select 1 from public.csv_exports e
      where e.id = export_id and e.user_id = auth.uid()
    )
  );

drop policy if exists "Uporabnik dodaja postavke svojih izvozov" on public.csv_export_items;
create policy "Uporabnik dodaja postavke svojih izvozov"
  on public.csv_export_items for insert
  with check (
    exists (
      select 1 from public.csv_exports e
      where e.id = export_id and e.user_id = auth.uid()
    )
    and exists (
      select 1 from public.invoices i
      where i.id = invoice_id and i.user_id = auth.uid()
    )
  );

-- 5. Zasebni Supabase Storage bucket 'invoices'
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'invoices',
  'invoices',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'text/csv']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'text/csv'];

-- Storage RLS pravila: datoteke so v mapi <user_id>/...
drop policy if exists "Uporabnik bere svoje datoteke racunov" on storage.objects;
create policy "Uporabnik bere svoje datoteke racunov"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'invoices'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Uporabnik nalaga svoje datoteke racunov" on storage.objects;
create policy "Uporabnik nalaga svoje datoteke racunov"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'invoices'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Uporabnik posodablja svoje datoteke racunov" on storage.objects;
create policy "Uporabnik posodablja svoje datoteke racunov"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'invoices'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'invoices'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Uporabnik brise svoje datoteke racunov" on storage.objects;
create policy "Uporabnik brise svoje datoteke racunov"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'invoices'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- =============================================================
--  Barbearia 1903 — banco de dados (Supabase)
--
--  Como usar: no painel da Supabase, abra "SQL Editor", cole
--  este arquivo inteiro e clique em "Run". Pode rodar de novo
--  sem problema (não apaga a fila).
--
--  >>> ANTES DE RODAR: troque o e-mail na linha marcada abaixo
--      pelo e-mail do login do barbeiro.
-- =============================================================

-- Quem pode mexer no painel
create table if not exists public.painel_admins (
  email text primary key
);
alter table public.painel_admins enable row level security; -- ninguém lê isso pelo site

insert into public.painel_admins (email)
values (lower('barbeiro@exemplo.com'))   -- <<< TROQUE PELO E-MAIL DO BARBEIRO
on conflict do nothing;


-- A fila (uma única linha)
create table if not exists public.fila (
  id            smallint primary key default 1 check (id = 1),
  atual         integer  not null default 0 check (atual between 0 and 9999),
  status        text     not null default 'fechado' check (status in ('aberto', 'pausa', 'fechado')),
  atualizado_em bigint   not null default 0,
  historico     jsonb    not null default '[]'::jsonb
);
insert into public.fila (id) values (1) on conflict do nothing;

-- Qualquer pessoa pode ver; ninguém altera direto (só pela função abaixo)
alter table public.fila enable row level security;
drop policy if exists "fila: leitura publica" on public.fila;
create policy "fila: leitura publica" on public.fila
  for select to anon, authenticated using (true);

-- Tempo real: avisa os navegadores quando a fila muda
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'fila'
  ) then
    alter publication supabase_realtime add table public.fila;
  end if;
end $$;


-- Ações do painel: proxima | voltar | definir | status | zerar
create or replace function public.fila_acao(
  p_tipo   text,
  p_n      integer default null,
  p_status text    default null
)
returns public.fila
language plpgsql
security definer
set search_path = public
as $$
declare
  s     public.fila;
  agora bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  n     integer;
begin
  if not exists (
    select 1 from public.painel_admins
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  ) then
    raise exception 'Sem permissão para alterar a fila.' using errcode = '42501';
  end if;

  select * into s from public.fila where id = 1 for update;

  if p_tipo = 'proxima' then
    n := least(9999, s.atual + 1);
    s.atual := n;
    if s.status = 'fechado' then s.status := 'aberto'; end if;
    s.historico := jsonb_build_array(jsonb_build_object('n', n, 't', agora)) || s.historico;

  elsif p_tipo = 'voltar' then
    if (s.historico -> 0 ->> 'n')::int = s.atual then
      s.historico := s.historico - 0;
    end if;
    s.atual := greatest(0, s.atual - 1);

  elsif p_tipo = 'definir' then
    if p_n is null or p_n < 0 or p_n > 9999 then
      raise exception 'Número inválido.' using errcode = '22023';
    end if;
    s.atual := p_n;
    if p_n > 0 then
      s.historico := jsonb_build_array(jsonb_build_object('n', p_n, 't', agora))
        || coalesce((select jsonb_agg(x) from jsonb_array_elements(s.historico) x
                     where (x ->> 'n')::int <> p_n), '[]'::jsonb);
    end if;

  elsif p_tipo = 'status' then
    if p_status is null or p_status not in ('aberto', 'pausa', 'fechado') then
      raise exception 'Status inválido.' using errcode = '22023';
    end if;
    s.status := p_status;

  elsif p_tipo = 'zerar' then
    s.atual := 0;
    s.historico := '[]'::jsonb;

  else
    raise exception 'Ação desconhecida.' using errcode = '22023';
  end if;

  -- guarda só as 8 últimas chamadas
  s.historico := coalesce((
    select jsonb_agg(e order by i)
    from jsonb_array_elements(s.historico) with ordinality as t(e, i)
    where i <= 8
  ), '[]'::jsonb);
  s.atualizado_em := agora;

  update public.fila
     set atual = s.atual, status = s.status, historico = s.historico, atualizado_em = s.atualizado_em
   where id = 1;

  return s;
end;
$$;

revoke all on function public.fila_acao(text, integer, text) from public, anon;
grant execute on function public.fila_acao(text, integer, text) to authenticated;

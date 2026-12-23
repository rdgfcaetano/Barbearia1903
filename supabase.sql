-- =============================================================
--  Barbearia 1903 — banco de dados (Supabase)
--
--  Como usar: no painel da Supabase, abra "SQL Editor", cole
--  este arquivo inteiro, troque o usuário e a senha no FINAL
--  (no editor, não aqui no arquivo) e clique em "Run".
--  Pode rodar de novo sem problema: a fila não é apagada.
-- =============================================================

create extension if not exists pgcrypto with schema extensions;

-- Limpa a versão anterior (login por e-mail)
drop function if exists public.fila_acao(text, integer, text);
drop table if exists public.painel_admins;


-- ---------- A fila (uma única linha) ----------
create table if not exists public.fila (
  id            smallint primary key default 1 check (id = 1),
  atual         integer  not null default 0 check (atual between 0 and 9999),
  status        text     not null default 'fechado' check (status in ('aberto', 'pausa', 'fechado')),
  atualizado_em bigint   not null default 0,
  historico     jsonb    not null default '[]'::jsonb
);
insert into public.fila (id) values (1) on conflict do nothing;

-- Qualquer pessoa pode ver; ninguém altera direto (só pelas funções abaixo)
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


-- ---------- Login do painel (usuário e senha) ----------
create table if not exists public.painel_login (
  id         smallint primary key default 1 check (id = 1),
  usuario    text not null,
  senha_hash text not null
);
create table if not exists public.painel_sessoes (
  token  text primary key,
  expira timestamptz not null
);
create table if not exists public.painel_tentativas (
  em timestamptz not null default now()
);
-- Sem políticas: essas tabelas não podem ser lidas pelo site
alter table public.painel_login      enable row level security;
alter table public.painel_sessoes    enable row level security;
alter table public.painel_tentativas enable row level security;


-- Entrar: devolve um código de sessão (ou null se errou)
create or replace function public.painel_entrar(p_usuario text, p_senha text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  ok    boolean;
  token text;
begin
  delete from painel_tentativas where em < now() - interval '15 minutes';
  if (select count(*) from painel_tentativas) >= 20 then
    raise exception 'Muitas tentativas. Espere alguns minutos.' using errcode = 'P0001';
  end if;

  select exists (
    select 1 from painel_login
    where usuario = lower(trim(p_usuario))
      and senha_hash = extensions.crypt(coalesce(p_senha, ''), senha_hash)
  ) into ok;

  if not ok then
    insert into painel_tentativas default values;
    return null;
  end if;

  delete from painel_sessoes where expira < now();
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into painel_sessoes (token, expira) values (token, now() + interval '60 days');
  return token;
end;
$$;

-- Sair
create or replace function public.painel_sair(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from painel_sessoes where token = p_token;
$$;


-- Ações do painel: proxima | voltar | definir | status | zerar
create or replace function public.fila_acao(
  p_token  text,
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
  if not exists (select 1 from painel_sessoes where token = p_token and expira > now()) then
    raise exception 'Sessão expirada. Entre novamente.' using errcode = '28000';
  end if;

  select * into s from fila where id = 1 for update;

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

  update fila
     set atual = s.atual, status = s.status, historico = s.historico, atualizado_em = s.atualizado_em
   where id = 1;

  return s;
end;
$$;

revoke all on function public.painel_entrar(text, text)                from public;
revoke all on function public.painel_sair(text)                        from public;
revoke all on function public.fila_acao(text, text, integer, text)     from public;
grant execute on function public.painel_entrar(text, text)             to anon, authenticated;
grant execute on function public.painel_sair(text)                     to anon, authenticated;
grant execute on function public.fila_acao(text, text, integer, text)  to anon, authenticated;


-- =============================================================
--  >>> USUÁRIO E SENHA DO PAINEL — troque aqui no SQL Editor
--  Para mudar a senha depois, rode só este bloco de novo.
-- =============================================================
insert into public.painel_login (id, usuario, senha_hash)
values (1, lower('barbeiro'), extensions.crypt('TROQUE-ESTA-SENHA', extensions.gen_salt('bf')))
on conflict (id) do update set usuario = excluded.usuario, senha_hash = excluded.senha_hash;

delete from public.painel_sessoes;  -- desconecta quem estava logado com a senha antiga

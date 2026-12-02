-- Micro no Controle — robô do WhatsApp
-- Rodar uma vez no Supabase (SQL Editor). Só o servidor (chave de serviço) acessa estas tabelas.

create table if not exists public.wa_clientes (
  telefone text primary key,
  nome text default '',
  plano text not null default 'teste',          -- teste | essencial | completo
  criado_em timestamptz not null default now()
);

create table if not exists public.wa_mensagens (
  id text primary key,                          -- id da mensagem da Meta (evita processar duas vezes)
  telefone text not null,
  criado_em timestamptz not null default now()
);

create table if not exists public.wa_pendentes (
  id uuid primary key default gen_random_uuid(),
  telefone text not null,
  itens jsonb not null,
  origem text default 'texto',
  criado_em timestamptz not null default now()
);

create table if not exists public.wa_lancamentos (
  id uuid primary key default gen_random_uuid(),
  telefone text not null references public.wa_clientes(telefone) on delete cascade,
  tipo text not null check (tipo in ('venda','despesa','retirada','receb','conta','horario')),
  valor numeric(12,2) not null default 0,
  nome text,
  descricao text,
  data date,
  hora text,
  forma text,
  categoria text,
  sem_data boolean not null default false,
  pago boolean not null default false,
  recorrencia text default 'nao',
  origem text default 'texto',                  -- texto | audio
  texto text,
  criado_em timestamptz not null default now()
);
create index if not exists wa_lanc_tel on public.wa_lancamentos (telefone, criado_em desc);

-- Sem políticas: com RLS ligado, ninguém de fora acessa. O servidor usa a chave de serviço.
alter table public.wa_clientes   enable row level security;
alter table public.wa_mensagens  enable row level security;
alter table public.wa_pendentes  enable row level security;
alter table public.wa_lancamentos enable row level security;

-- Limpeza: pedidos não confirmados somem depois de 2 dias e ids de mensagem depois de 7
create or replace function public.wa_limpar() returns void language sql security definer set search_path = public as $$
  delete from public.wa_pendentes where criado_em < now() - interval '2 days';
  delete from public.wa_mensagens where criado_em < now() - interval '7 days';
$$;
revoke all on function public.wa_limpar() from public, anon, authenticated;

-- Projetos novos do Supabase não dão acesso automático às tabelas criadas no SQL Editor:
-- liberar só para o servidor (service_role). anon e authenticated continuam sem acesso.
grant select, insert, update, delete on public.wa_clientes, public.wa_mensagens, public.wa_pendentes, public.wa_lancamentos to service_role;

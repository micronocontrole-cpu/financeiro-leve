-- Micro no Controle — agenda online comandada pelo robô do WhatsApp
-- O negócio pode pertencer a um cliente do robô (sem login no app): fica ligado ao número em robo_tel.
-- Rodar no Supabase: SQL Editor > New query > colar tudo > Run. Pode rodar de novo. Depende do 001_agenda.sql.
alter table public.negocios alter column dono drop not null;
alter table public.negocios add column if not exists robo_tel text;
create unique index if not exists negocios_robo_tel on public.negocios(robo_tel) where robo_tel is not null;
-- o servidor (chave de serviço) precisa ler e gravar a agenda dos clientes do robô
grant select, insert, update, delete on public.negocios, public.servicos, public.expediente, public.horarios to service_role;

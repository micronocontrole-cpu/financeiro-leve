-- Micro no Controle — lembrete das 8h (horário de Brasília = 11h UTC).
-- O agendador do próprio Supabase chama https://micronocontrole.com/api/lembretes a cada 2 minutos entre 8:00 e 8:58.
-- Cada chamada atende até 8 clientes; o endpoint nunca repete o mesmo cliente no dia.
-- A chave (config:cron_chave) é sorteada aqui e fica só no banco: não vai para o código nem para a Cloudflare.
create extension if not exists pg_cron;
create extension if not exists pg_net;

insert into public.wa_mensagens (id, telefone, criado_em)
values ('config:cron_chave', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), '2099-01-01T00:00:00Z')
on conflict (id) do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'mnc-lembretes';
select cron.schedule('mnc-lembretes', '*/2 11 * * *', $job$
  select net.http_post(
    url := 'https://micronocontrole.com/api/lembretes',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-chave', (select telefone from public.wa_mensagens where id = 'config:cron_chave')),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
$job$);

-- Para conferir:  select jobname, schedule, active from cron.job;
-- Últimas execuções: select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;
-- Respostas do site: select status_code, content from net._http_response order by created desc limit 10;
-- Para desligar:  select cron.unschedule('mnc-lembretes');

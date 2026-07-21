-- Nárnia Açaí Gestão v6.2
-- Restaura o login exclusivamente pelo nome, conforme a regra do aplicativo familiar.
-- Preserva usuários, sessões, vendas, despesas, estoque e auditoria.

alter table public.app_users drop column if exists pin_hash;
drop table if exists public.auth_login_attempts;

update public.app_settings
set setting_value = jsonb_set(
  setting_value,
  '{security}',
  jsonb_build_object(
    'session_hours',
    case
      when coalesce(setting_value #>> '{security,session_hours}', '') ~ '^\d+$'
        then greatest(1, least(72, (setting_value #>> '{security,session_hours}')::int))
      else 12
    end
  ),
  true
),
updated_at = now()
where setting_key = 'application';

insert into public.audit_logs(action, entity_type, new_data)
values ('migration', 'authentication', jsonb_build_object('login_mode', 'name_only', 'version', '6.2'));

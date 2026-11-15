-- Миграция: переход от cloud-init к SSH-провижинингу.
-- Выполняется при первом старте postgres (init-скрипт), но только если
-- таблицы ещё существуют в старой схеме. Для уже поднятой БД — выполнить
-- вручную или пересоздать volume.

DO $$
BEGIN
    -- Переименовываем cloud_init → provision_script, если ещё не сделано
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'machine_templates' AND column_name = 'cloud_init'
    ) THEN
        ALTER TABLE machine_templates RENAME COLUMN cloud_init TO provision_script;
    END IF;

    -- SSH-поля для АРМ в scenarios
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'scenarios' AND column_name = 'arm_host_ip'
    ) THEN
        ALTER TABLE scenarios
            ADD COLUMN arm_host_ip TEXT,
            ADD COLUMN arm_ssh_user TEXT,
            ADD COLUMN arm_ssh_key TEXT,
            ADD COLUMN arm_ssh_password TEXT,
            ADD COLUMN arm_vnc_port INT NOT NULL DEFAULT 5900;
    END IF;

    -- SSH-поля для target-машин
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'scenario_target_machines' AND column_name = 'host_ip'
    ) THEN
        ALTER TABLE scenario_target_machines
            ADD COLUMN host_ip TEXT,
            ADD COLUMN ssh_user TEXT,
            ADD COLUMN ssh_key TEXT,
            ADD COLUMN ssh_password TEXT;
    END IF;
END $$;

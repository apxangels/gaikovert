-- Новая упрощённая модель: scripts вместо service_templates + machine_templates
-- Сценарий = хост + скрипт(ы) + fault

CREATE TABLE IF NOT EXISTS scripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('arm', 'target', 'both')),
    script TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT now()
);

-- Связь сценария со скриптами (many-to-many)
CREATE TABLE IF NOT EXISTS scenario_scripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    script_id UUID NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
    target_role TEXT NOT NULL CHECK (target_role IN ('arm', 'target')),
    position INT NOT NULL DEFAULT 0
);

-- Миграция: переносим machine_templates.provision_script в scripts
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'machine_templates') THEN
        INSERT INTO scripts (name, role, script)
        SELECT name, role, provision_script FROM machine_templates
        WHERE NOT EXISTS (SELECT 1 FROM scripts);
    END IF;
END $$;

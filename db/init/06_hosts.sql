-- Таблица зарегистрированных хостов (АРМ и target).
-- Админ добавляет машину один раз, потом выбирает её в сценарии.
CREATE TABLE IF NOT EXISTS hosts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('arm', 'target')),
    host_ip TEXT NOT NULL,
    ssh_user TEXT NOT NULL,
    ssh_key TEXT,
    ssh_password TEXT,
    vnc_port INT DEFAULT 5900,
    created_at TIMESTAMP DEFAULT now()
);

-- Сценарий ссылается на АРМ-хост
ALTER TABLE scenarios ADD COLUMN IF NOT EXISTS arm_host_id UUID REFERENCES hosts(id);

-- Target-машина сценария ссылается на хост
ALTER TABLE scenario_target_machines ADD COLUMN IF NOT EXISTS host_id UUID REFERENCES hosts(id);

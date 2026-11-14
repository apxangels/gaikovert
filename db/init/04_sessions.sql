-- Сессия сценария: результат вызова Constructor (CLAUDE.md, "Panel → Constructor").
-- id этой записи = session_id, который Panel передаёт Constructor-у в POST /sessions.
CREATE TABLE scenario_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending',
    guacamole_base_url TEXT,

    -- PIN, который интервьюер передаёт кандидату устно/в чате (Front → Panel
    -- POST /pin-redeem меняет его на креды ниже). NULL, пока сессия не готова.
    candidate_pin TEXT UNIQUE,
    candidate_username TEXT,
    candidate_password TEXT,
    candidate_connection_identifier TEXT,

    -- Для интервьюера в PanelUI — read-only connection на ту же машину-АРМ.
    interviewer_username TEXT,
    interviewer_password TEXT,
    interviewer_connection_identifier TEXT,

    error_message TEXT,
    created_at TIMESTAMP DEFAULT now()
);

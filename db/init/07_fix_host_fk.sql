-- Fix FK constraints: allow deleting hosts even if referenced by scenarios.
-- The scenario will keep working but show "host not selected" for that slot.

ALTER TABLE scenarios DROP CONSTRAINT IF EXISTS scenarios_arm_host_id_fkey;
ALTER TABLE scenarios ADD CONSTRAINT scenarios_arm_host_id_fkey
    FOREIGN KEY (arm_host_id) REFERENCES hosts(id) ON DELETE SET NULL;

ALTER TABLE scenario_target_machines DROP CONSTRAINT IF EXISTS scenario_target_machines_host_id_fkey;
ALTER TABLE scenario_target_machines ADD CONSTRAINT scenario_target_machines_host_id_fkey
    FOREIGN KEY (host_id) REFERENCES hosts(id) ON DELETE SET NULL;

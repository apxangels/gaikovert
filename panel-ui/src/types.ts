// Отражают Pydantic-схемы Panel (panel/schemas.py). id — UUID в виде строки.

export type Role = "arm" | "target";
export type ScriptRole = "arm" | "target" | "both";

export interface ServiceTemplate {
  id: string;
  name: string;
  type: string;
  base_config: Record<string, unknown>;
  created_at: string;
}

export interface ServiceTemplateInput {
  name: string;
  type: string;
  base_config: Record<string, unknown>;
}

export interface MachineTemplate {
  id: string;
  name: string;
  role: Role;
  provision_script: string;
  created_at: string;
}

export interface MachineTemplateInput {
  name: string;
  role: Role;
  provision_script: string;
}

export interface Host {
  id: string;
  name: string;
  role: Role;
  host_ip: string;
  ssh_user: string;
  ssh_key: string | null;
  ssh_password: string | null;
  vnc_port: number;
  created_at: string;
}

export interface HostInput {
  name: string;
  role: Role;
  host_ip: string;
  ssh_user: string;
  ssh_key?: string | null;
  ssh_password?: string | null;
  vnc_port?: number;
}

export interface Script {
  id: string;
  name: string;
  role: ScriptRole;
  script: string;
  created_at: string;
}

export interface ScriptInput {
  name: string;
  role: ScriptRole;
  script: string;
}

export interface ScenarioScriptInput {
  script_id: string;
  target_role: Role;
}

export interface ScenarioScriptOut {
  id: string;
  script_id: string;
  script_name: string;
  target_role: string;
}

export interface ScenarioServiceInput {
  service_template_id: string;
  override?: Record<string, unknown> | null;
}

export interface ScenarioServiceOut {
  id: string;
  service_template_id: string;
  service_template_name: string;
  override: Record<string, unknown> | null;
}

export interface ScenarioTargetMachineIn {
  name: string;
  machine_template_id: string;
  host_id?: string | null;
  machine_override?: Record<string, unknown> | null;
  fault?: Record<string, unknown> | null;
  services: ScenarioServiceInput[];
}

export interface ScenarioTargetMachineOut {
  id: string;
  name: string;
  machine_template_id: string;
  machine_template_name: string;
  host_id: string | null;
  host_name: string | null;
  host_ip: string | null;
  ssh_user: string | null;
  machine_override: Record<string, unknown> | null;
  fault: Record<string, unknown> | null;
  services: ScenarioServiceOut[];
}

export interface ScenarioInput {
  slug: string;
  title: string;
  arm_machine_template_id: string;
  arm_host_id?: string | null;
  arm_override?: Record<string, unknown> | null;
  briefing_root_cause?: string | null;
  briefing_expected_steps: string[];
  target_machines: ScenarioTargetMachineIn[];
  scenario_scripts: ScenarioScriptInput[];
}

export interface ScenarioCard {
  id: string;
  slug: string;
  title: string;
  created_at: string;
}

export interface ScenarioDetail {
  id: string;
  slug: string;
  title: string;
  arm_machine_template_id: string;
  arm_machine_template_name: string;
  arm_host_id: string | null;
  arm_host_name: string | null;
  arm_host_ip: string | null;
  arm_ssh_user: string | null;
  arm_vnc_port: number;
  arm_override: Record<string, unknown> | null;
  briefing_root_cause: string | null;
  briefing_expected_steps: string[];
  target_machines: ScenarioTargetMachineOut[];
  scenario_scripts: ScenarioScriptOut[];
  created_at: string;
}

export interface ScenarioSession {
  id: string;
  scenario_id: string;
  status: string;
  guacamole_base_url: string | null;
  candidate_pin: string | null;
  candidate_username: string | null;
  candidate_password: string | null;
  candidate_connection_identifier: string | null;
  interviewer_username: string | null;
  interviewer_password: string | null;
  interviewer_connection_identifier: string | null;
  error_message: string | null;
  created_at: string;
}

export interface GuacamoleTokenIn {
  guacamole_base_url: string;
  username: string;
  password: string;
}

export interface GuacamoleTokenOut {
  authToken: string;
  username: string;
  dataSource?: string;
  availableDataSources?: string[];
}

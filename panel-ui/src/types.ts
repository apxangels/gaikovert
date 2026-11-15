// Отражают Pydantic-схемы Panel (panel/schemas.py). id — UUID в виде строки.

export type Role = "arm" | "target";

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

export interface ScenarioTargetMachineInput {
  name: string;
  machine_template_id: string;
  machine_override?: Record<string, unknown> | null;
  fault?: Record<string, unknown> | null;
  services: ScenarioServiceInput[];
  host_ip?: string | null;
  ssh_user?: string | null;
  ssh_key?: string | null;
  ssh_password?: string | null;
}

export interface ScenarioTargetMachineOut {
  id: string;
  name: string;
  machine_template_id: string;
  machine_template_name: string;
  machine_override: Record<string, unknown> | null;
  fault: Record<string, unknown> | null;
  services: ScenarioServiceOut[];
  host_ip: string | null;
  ssh_user: string | null;
  ssh_key: string | null;
  ssh_password: string | null;
}

export interface ScenarioInput {
  slug: string;
  title: string;
  arm_machine_template_id: string;
  arm_override?: Record<string, unknown> | null;
  arm_host_ip?: string | null;
  arm_ssh_user?: string | null;
  arm_ssh_key?: string | null;
  arm_ssh_password?: string | null;
  arm_vnc_port?: number;
  briefing_root_cause?: string | null;
  briefing_expected_steps: string[];
  target_machines: ScenarioTargetMachineInput[];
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
  arm_override: Record<string, unknown> | null;
  arm_host_ip: string | null;
  arm_ssh_user: string | null;
  arm_ssh_key: string | null;
  arm_ssh_password: string | null;
  arm_vnc_port: number;
  briefing_root_cause: string | null;
  briefing_expected_steps: string[];
  target_machines: ScenarioTargetMachineOut[];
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

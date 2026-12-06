export type PermissionLevel = 'full' | 'assigned' | 'view' | 'none';

export type CrestRoleKey =
  | 'admin'
  | 'hr'
  | 'manager'
  | 'supervisor'
  | 'project staff'
  | 'storekeeper'
  | 'office-staff'
  | 'sales'
  | 'client';

export type CrestModuleKey =
  | 'dashboard'
  | 'projects'
  | 'projects_create'
  | 'amc_field'
  | 'troubleshooting'
  | 'troubleshooting_alerts'
  | 'general_tasks'
  | 'tools_assets'
  | 'schedule'
  | 'hr_module'
  | 'attendance'
  | 'sales_crm'
  | 'clients'
  | 'reports'
  | 'users'
  | 'settings'
  | 'settings_company_profile'
  | 'settings_permissions'
  | 'settings_points'
  | 'settings_projects'
  | 'settings_work_scopes'
  | 'settings_task_templates'
  | 'settings_devices'
  | 'settings_push'
  | 'settings_database'
  | 'settings_server_port'
  | 'mobile_app'
  | 'mobile_module_create'
  | 'mobile_user_management';

export type PermissionMatrix = Record<CrestRoleKey, Record<CrestModuleKey, PermissionLevel>>;

export const CREST_ROLES: Array<{
  key: CrestRoleKey;
  label: string;
  shortLabel: string;
  description: string;
  locked?: boolean;
}> = [
  {
    key: 'admin',
    label: 'Admin (Super Admin)',
    shortLabel: 'Admin',
    description: 'Full system control including Users, Roles, Settings, Points & Database.',
    locked: true,
  },
  {
    key: 'hr',
    label: 'HR',
    shortLabel: 'HR',
    description: 'Human Resources — Attendance, Payroll, Advances, Holidays, Users & Staff Requests.',
  },
  {
    key: 'manager',
    label: 'Manager',
    shortLabel: 'Manager',
    description: 'Operations & HR leader — Projects, Schedule, Approvals, Reports & Tools.',
  },
  {
    key: 'supervisor',
    label: 'Site Supervisor',
    shortLabel: 'Supervisor',
    description: 'Field team lead — manages assigned Projects, daily logs, visits & tool transfers.',
  },
  {
    key: 'project staff',
    label: 'Project Staff',
    shortLabel: 'Staff',
    description: 'Field engineers & technicians — executes assigned jobs, attendance & tool returns.',
  },
  {
    key: 'storekeeper',
    label: 'Storekeeper',
    shortLabel: 'Store',
    description: 'Inventory controller — full Tools & Assets management and Purchase Requests.',
  },
  {
    key: 'office-staff',
    label: 'Office Staff',
    shortLabel: 'Office',
    description: 'Back-office & HR coordinator — Schedule, Attendance, Clients & Reports.',
  },
  {
    key: 'sales',
    label: 'Sales',
    shortLabel: 'Sales',
    description: 'CRM executive — Leads, Enquiries, Follow-Ups, Meetings & Sales Reports.',
  },
  {
    key: 'client',
    label: 'Client Portal',
    shortLabel: 'Client',
    description: 'External client — restricted view of own company Projects, AMCs & Tickets.',
  },
];

export const CREST_MODULES: Array<{
  key: CrestModuleKey;
  label: string;
  category: 'Operations' | 'Field & Store' | 'HR & Admin' | 'Settings & Catalogs' | 'Business & Mobile';
}> = [
  { key: 'dashboard', label: 'Dashboard & KPIs', category: 'Operations' },
  { key: 'projects', label: 'Projects & Deliverables', category: 'Operations' },
  { key: 'projects_create', label: 'Projects: Create New Project', category: 'Operations' },
  { key: 'amc_field', label: 'AMC / PPM / Site Visits / Inspections', category: 'Field & Store' },
  { key: 'troubleshooting', label: 'Troubleshooting & Tickets', category: 'Operations' },
  { key: 'troubleshooting_alerts', label: 'Module Completion Alerts & Reminders (TS / Tasks / Visits / Inspections)', category: 'Operations' },
  { key: 'general_tasks', label: 'General Tasks', category: 'Operations' },
  { key: 'tools_assets', label: 'Tools & Assets / Store', category: 'Field & Store' },
  { key: 'schedule', label: 'Daily Schedule & Dispatch', category: 'HR & Admin' },
  { key: 'hr_module', label: 'HR Module (Attendance, Advances & Payroll)', category: 'HR & Admin' },
  { key: 'attendance', label: 'Attendance & Staff Requests', category: 'HR & Admin' },
  { key: 'sales_crm', label: 'Sales CRM (Leads/Enquiry/Meetings)', category: 'Business & Mobile' },
  { key: 'clients', label: 'Clients Directory', category: 'Business & Mobile' },
  { key: 'reports', label: 'Executive Reports', category: 'Business & Mobile' },
  { key: 'users', label: 'Users & Passwords / Role Management', category: 'HR & Admin' },
  { key: 'settings', label: 'Settings Hub (Overview)', category: 'Settings & Catalogs' },
  { key: 'settings_company_profile', label: 'Settings: Company Profile & Branding', category: 'Settings & Catalogs' },
  { key: 'settings_permissions', label: 'Settings: Roles & Permission Matrix', category: 'Settings & Catalogs' },
  { key: 'settings_points', label: 'Settings: Involvement & Points', category: 'Settings & Catalogs' },
  { key: 'settings_projects', label: 'Settings: Project Management', category: 'Settings & Catalogs' },
  { key: 'settings_work_scopes', label: 'Settings: Work Scope Templates', category: 'Settings & Catalogs' },
  { key: 'settings_task_templates', label: 'Settings: Task Templates', category: 'Settings & Catalogs' },
  { key: 'settings_devices', label: 'Settings: Device Brand & Model Catalog', category: 'Settings & Catalogs' },
  { key: 'settings_push', label: 'Settings: Push Notifications (Firebase FCM)', category: 'Settings & Catalogs' },
  { key: 'settings_database', label: 'Settings: Database Backup & Restore', category: 'Settings & Catalogs' },
  { key: 'settings_server_port', label: 'Settings: Server Port & Network', category: 'Settings & Catalogs' },
  { key: 'mobile_app', label: 'Mobile App (Android & iOS)', category: 'Business & Mobile' },
  { key: 'mobile_module_create', label: 'Mobile App: Create Module Entries (TS / Tasks / Visits / Inspections)', category: 'Business & Mobile' },
  { key: 'mobile_user_management', label: 'Mobile App: User Management (Add / Edit / Role / Status)', category: 'HR & Admin' },
];

export const DEFAULT_PERMISSION_MATRIX: PermissionMatrix = {
  admin: {
    dashboard: 'full',
    projects: 'full',
    projects_create: 'full',
    amc_field: 'full',
    troubleshooting: 'full',
    troubleshooting_alerts: 'full',
    general_tasks: 'full',
    tools_assets: 'full',
    schedule: 'full',
    hr_module: 'full',
    attendance: 'full',
    sales_crm: 'full',
    clients: 'full',
    reports: 'full',
    users: 'full',
    settings: 'full',
    settings_company_profile: 'full',
    settings_permissions: 'full',
    settings_points: 'full',
    settings_projects: 'full',
    settings_work_scopes: 'full',
    settings_task_templates: 'full',
    settings_devices: 'full',
    settings_push: 'full',
    settings_database: 'full',
    settings_server_port: 'full',
    mobile_app: 'full',
    mobile_module_create: 'full',
    mobile_user_management: 'full',
  },
  hr: {
    dashboard: 'full',
    projects: 'none',
    projects_create: 'none',
    amc_field: 'none',
    troubleshooting: 'none',
    troubleshooting_alerts: 'none',
    general_tasks: 'assigned',
    tools_assets: 'none',
    schedule: 'view',
    hr_module: 'full',
    attendance: 'full',
    sales_crm: 'none',
    clients: 'none',
    reports: 'view',
    users: 'full',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'assigned',
    mobile_module_create: 'none',
    mobile_user_management: 'full',
  },
  manager: {
    dashboard: 'full',
    projects: 'full',
    projects_create: 'full',
    amc_field: 'full',
    troubleshooting: 'full',
    troubleshooting_alerts: 'full',
    general_tasks: 'full',
    tools_assets: 'full',
    schedule: 'full',
    hr_module: 'none',
    attendance: 'full',
    sales_crm: 'view',
    clients: 'full',
    reports: 'full',
    users: 'view',
    settings: 'assigned',
    settings_company_profile: 'none',
    settings_permissions: 'view',
    settings_points: 'full',
    settings_projects: 'full',
    settings_work_scopes: 'full',
    settings_task_templates: 'full',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'full',
    mobile_module_create: 'full',
    mobile_user_management: 'full',
  },
  supervisor: {
    dashboard: 'assigned',
    projects: 'assigned',
    projects_create: 'none',
    amc_field: 'assigned',
    troubleshooting: 'assigned',
    troubleshooting_alerts: 'none',
    general_tasks: 'assigned',
    tools_assets: 'assigned',
    schedule: 'view',
    hr_module: 'none',
    attendance: 'assigned',
    sales_crm: 'none',
    clients: 'view',
    reports: 'assigned',
    users: 'none',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'full',
    mobile_module_create: 'none',
    mobile_user_management: 'none',
  },
  'project staff': {
    dashboard: 'assigned',
    projects: 'assigned',
    projects_create: 'none',
    amc_field: 'assigned',
    troubleshooting: 'assigned',
    troubleshooting_alerts: 'none',
    general_tasks: 'assigned',
    tools_assets: 'assigned',
    schedule: 'view',
    hr_module: 'none',
    attendance: 'assigned',
    sales_crm: 'none',
    clients: 'none',
    reports: 'none',
    users: 'none',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'full',
    mobile_module_create: 'none',
    mobile_user_management: 'none',
  },
  storekeeper: {
    dashboard: 'view',
    projects: 'view',
    projects_create: 'none',
    amc_field: 'none',
    troubleshooting: 'none',
    troubleshooting_alerts: 'none',
    general_tasks: 'assigned',
    tools_assets: 'full',
    schedule: 'none',
    hr_module: 'none',
    attendance: 'assigned',
    sales_crm: 'none',
    clients: 'none',
    reports: 'assigned',
    users: 'none',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'assigned',
    mobile_module_create: 'none',
    mobile_user_management: 'none',
  },
  'office-staff': {
    dashboard: 'full',
    projects: 'full',
    projects_create: 'none',
    amc_field: 'view',
    troubleshooting: 'full',
    troubleshooting_alerts: 'none',
    general_tasks: 'full',
    tools_assets: 'view',
    schedule: 'full',
    hr_module: 'none',
    attendance: 'full',
    sales_crm: 'view',
    clients: 'full',
    reports: 'full',
    users: 'none',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'assigned',
    mobile_module_create: 'none',
    mobile_user_management: 'none',
  },
  sales: {
    dashboard: 'assigned',
    projects: 'view',
    projects_create: 'none',
    amc_field: 'none',
    troubleshooting: 'none',
    troubleshooting_alerts: 'none',
    general_tasks: 'assigned',
    tools_assets: 'none',
    schedule: 'none',
    hr_module: 'none',
    attendance: 'assigned',
    sales_crm: 'full',
    clients: 'full',
    reports: 'assigned',
    users: 'none',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'assigned',
    mobile_module_create: 'none',
    mobile_user_management: 'none',
  },
  client: {
    dashboard: 'assigned',
    projects: 'view',
    projects_create: 'none',
    amc_field: 'view',
    troubleshooting: 'assigned',
    troubleshooting_alerts: 'none',
    general_tasks: 'none',
    tools_assets: 'none',
    schedule: 'none',
    hr_module: 'none',
    attendance: 'none',
    sales_crm: 'none',
    clients: 'view',
    reports: 'none',
    users: 'none',
    settings: 'none',
    settings_company_profile: 'none',
    settings_permissions: 'none',
    settings_points: 'none',
    settings_projects: 'none',
    settings_work_scopes: 'none',
    settings_task_templates: 'none',
    settings_devices: 'none',
    settings_push: 'none',
    settings_database: 'none',
    settings_server_port: 'none',
    mobile_app: 'none',
    mobile_module_create: 'none',
    mobile_user_management: 'none',
  },
};

export function mergeWithDefaultMatrix(saved: any): PermissionMatrix {
  const result: any = {};
  for (const role of CREST_ROLES) {
    result[role.key] = {};
    for (const mod of CREST_MODULES) {
      if (role.locked) {
        result[role.key][mod.key] = 'full';
      } else {
        const candidate = saved?.[role.key]?.[mod.key];
        result[role.key][mod.key] = ['full', 'assigned', 'view', 'none'].includes(candidate)
          ? candidate
          : DEFAULT_PERMISSION_MATRIX[role.key][mod.key];
      }
    }
  }
  return result as PermissionMatrix;
}

export function normalizeRoleForMatrix(role?: string | null): CrestRoleKey | null {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'administrator') return 'admin';
  const match = CREST_ROLES.find((item) => item.key === r);
  return match ? match.key : null;
}

export function getRoleModulePermission(
  matrix: PermissionMatrix,
  role?: string | null,
  mod?: CrestModuleKey
): PermissionLevel {
  if (!mod) return 'none';
  const key = normalizeRoleForMatrix(role);
  if (!key) return 'none';
  return matrix[key]?.[mod] || 'none';
}

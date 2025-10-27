// Role-based access control configuration

export type RoleType = 'Developer' | 'Admin' | 'Business User';

export interface RoutePermission {
  path: string;
  label: string;
  allowedRoles: RoleType[];
  description: string;
}

// Define which screens each role can access
export const ROLE_ROUTES: RoutePermission[] = [
  {
    path: '/',
    label: 'Dashboard',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'Main dashboard with metrics and KPIs'
  },
  {
    path: '/records',
    label: 'Data Records',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'View and manage master data records'
  },
  {
    path: '/golden-records',
    label: 'Golden Records',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'View consolidated golden records'
  },
  {
    path: '/deduplication',
    label: 'Deduplication',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'Review and manage duplicate records'
  },
  {
    path: '/survivorship',
    label: 'Survivorship Rules',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'Define rules for merging duplicate records'
  },
  {
    path: '/monitoring',
    label: 'Job Monitoring',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'Monitor pipeline executions and view logs'
  },
  {
    path: '/pipelines',
    label: 'Pipeline Designer',
    allowedRoles: ['Developer', 'Admin'],
    description: 'Technical pipeline designer with drag-drop nodes'
  },
  {
    path: '/pipeline-wizard',
    label: 'Run Pipeline',
    allowedRoles: ['Business User', 'Admin'],
    description: 'Simplified pipeline wizard to run data processing'
  },
  {
    path: '/domains',
    label: 'Domains',
    allowedRoles: ['Developer', 'Admin'],
    description: 'Manage data domains'
  },
  {
    path: '/entities',
    label: 'Entities',
    allowedRoles: ['Developer', 'Admin'],
    description: 'Manage entity definitions and schemas'
  },
  {
    path: '/quality',
    label: 'Data Quality Rules',
    allowedRoles: ['Developer', 'Admin', 'Business User'],
    description: 'Configure data quality validation rules'
  },
  {
    path: '/lovs',
    label: 'List of Values',
    allowedRoles: ['Developer', 'Admin'],
    description: 'Manage reference tables and picklists'
  },
  {
    path: '/profiling',
    label: 'Data Profiling',
    allowedRoles: ['Developer', 'Admin'],
    description: 'Analyze data quality and patterns'
  },
  {
    path: '/audit',
    label: 'Audit History',
    allowedRoles: ['Developer', 'Admin'],
    description: 'View audit logs and change history'
  },
  {
    path: '/users',
    label: 'User Management',
    allowedRoles: ['Admin'],
    description: 'Manage users and role assignments'
  },
  {
    path: '/admin/import',
    label: 'Admin Import',
    allowedRoles: ['Admin'],
    description: 'Administrative data import tools'
  }
];

// Role definitions with descriptions
export const ROLE_DEFINITIONS = {
  'Developer': {
    name: 'Developer',
    description: 'Technical users who configure schemas, rules, and pipelines',
    color: 'blue',
    permissions: [
      'Configure entity schemas',
      'Design data pipelines', 
      'Create quality rules',
      'Manage LOVs and mappings',
      'View all data and logs'
    ]
  },
  'Admin': {
    name: 'Admin',
    description: 'System administrators with full access including user management',
    color: 'purple',
    permissions: [
      'All Developer permissions',
      'Manage users and roles',
      'Administrative import tools',
      'Full system access'
    ]
  },
  'Business User': {
    name: 'Business User',
    description: 'Business users who define rules and run pipelines to process data',
    color: 'green',
    permissions: [
      'Define quality validation rules',
      'Define survivorship merge rules',
      'Run pipelines via simplified wizard',
      'View and edit data records',
      'Review duplicate matches',
      'Monitor pipeline executions'
    ]
  }
} as const;

// Helper function to check if a role has access to a route
export function hasRouteAccess(userRole: string | null, routePath: string): boolean {
  if (!userRole) return false;
  
  const route = ROLE_ROUTES.find(r => r.path === routePath);
  if (!route) return true; // Allow access to undefined routes (404 handling)
  
  return route.allowedRoles.includes(userRole as RoleType);
}

// Get all allowed routes for a role
export function getAllowedRoutes(userRole: string | null): RoutePermission[] {
  if (!userRole) return [];
  
  return ROLE_ROUTES.filter(route => 
    route.allowedRoles.includes(userRole as RoleType)
  );
}

// Check if user has specific permission
export function hasPermission(userRole: string | null, permission: string): boolean {
  if (!userRole) return false;
  
  const roleDef = ROLE_DEFINITIONS[userRole as RoleType];
  if (!roleDef) return false;
  
  return roleDef.permissions.some(p => p === permission);
}

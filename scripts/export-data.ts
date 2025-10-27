#!/usr/bin/env tsx

/**
 * Data Migration Export Script
 * 
 * This script exports all data from the development database into JSON files
 * for migration to production. Tables are exported in dependency order to 
 * maintain foreign key relationships.
 * 
 * Usage: tsx scripts/export-data.ts [output-directory]
 * 
 * Output: Creates JSON files in specified directory (default: ./migration-data)
 */

import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from 'ws';
import fs from 'fs/promises';
import path from 'path';
import * as schema from '../shared/schema';

// Type definitions
interface TableConfig {
  table: string;
  schema: any;
  name: string;
}

interface ExportResult {
  table: string;
  count: number;
  success: boolean;
  error?: string;
}

interface TableSchema {
  table: string;
  name: string;
  columns: Array<{
    column_name: string;
    data_type: string;
    is_nullable: string;
    column_default: string | null;
  }>;
}

// Configure neon for Node.js environment
neonConfig.webSocketConstructor = ws;

// Database connection setup
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });
const db = drizzle({ client: pool, schema });

// Table export order - respects foreign key dependencies
const EXPORT_ORDER = [
  // Base tables (no dependencies)
  { table: 'users', schema: schema.users, name: 'Users' },
  { table: 'roles', schema: schema.roles, name: 'Roles' },
  
  // Tables dependent on users/roles
  { table: 'userRoles', schema: schema.userRoles, name: 'User Roles' },
  { table: 'dataDomains', schema: schema.dataDomains, name: 'Data Domains' },
  { table: 'rolePermissions', schema: schema.rolePermissions, name: 'Role Permissions' },
  
  // Tables dependent on domains
  { table: 'entityDefinitions', schema: schema.entityDefinitions, name: 'Entity Definitions' },
  
  // Tables dependent on entities
  { table: 'dataRecords', schema: schema.dataRecords, name: 'Data Records' },
  { table: 'qualityRules', schema: schema.qualityRules, name: 'Quality Rules' },
  { table: 'matchRules', schema: schema.matchRules, name: 'Match Rules' },
  { table: 'survivorshipRules', schema: schema.survivorshipRules, name: 'Survivorship Rules' },
  
  // Tables dependent on records/rules
  { table: 'auditLog', schema: schema.auditLog, name: 'Audit Log' },
  { table: 'qualityValidationResults', schema: schema.qualityValidationResults, name: 'Quality Validation Results' },
  { table: 'matchGroups', schema: schema.matchGroups, name: 'Match Groups' },
  
  // Tables dependent on match groups
  { table: 'matchGroupMembers', schema: schema.matchGroupMembers, name: 'Match Group Members' },
  { table: 'survivorshipReviews', schema: schema.survivorshipReviews, name: 'Survivorship Reviews' },
  
  // Pipeline related tables
  { table: 'dataPipelines', schema: schema.dataPipelines, name: 'Data Pipelines' },
  { table: 'pipelineRuns', schema: schema.pipelineRuns, name: 'Pipeline Runs' },
  
  // Product related tables
  { table: 'products', schema: schema.products, name: 'Products' },
  
  // Notification tables
  { table: 'notifications', schema: schema.notifications, name: 'Notifications' }
];

/**
 * Ensures output directory exists
 */
async function ensureOutputDirectory(outputDir: string): Promise<void> {
  try {
    await fs.access(outputDir);
  } catch {
    await fs.mkdir(outputDir, { recursive: true });
    console.log(`📁 Created output directory: ${outputDir}`);
  }
}

/**
 * Exports data from a single table
 */
async function exportTable(tableConfig: TableConfig, outputDir: string): Promise<ExportResult> {
  const { table, schema: tableSchema, name } = tableConfig;
  
  try {
    console.log(`📤 Exporting ${name}...`);
    
    // Query all records from the table
    const records = await db.select().from(tableSchema);
    
    // Prepare output file path
    const outputFile = path.join(outputDir, `${table}.json`);
    
    // Write data to JSON file
    const exportData = {
      table: table,
      name: name,
      count: records.length,
      exportedAt: new Date().toISOString(),
      data: records
    };
    
    await fs.writeFile(outputFile, JSON.stringify(exportData, null, 2), 'utf8');
    
    console.log(`✅ Exported ${records.length} records from ${name} to ${table}.json`);
    return { table, count: records.length, success: true };
    
  } catch (error) {
    console.error(`❌ Failed to export ${name}:`, error.message);
    return { table, count: 0, success: false, error: error.message };
  }
}

/**
 * Collects schema metadata for all tables
 */
async function collectSchemaMetadata(): Promise<Record<string, TableSchema>> {
  const schemas: Record<string, TableSchema> = {};
  
  console.log('📊 Collecting schema metadata...');
  
  for (const tableConfig of EXPORT_ORDER) {
    const { table, name } = tableConfig;
    
    try {
      // Get column information for this table
      const columnsResult = await pool.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position;
      `, [table]);
      
      schemas[table] = {
        table,
        name,
        columns: columnsResult.rows
      };
      
    } catch (error) {
      console.warn(`⚠️  Could not collect schema for table '${table}': ${error.message}`);
      schemas[table] = {
        table,
        name,
        columns: []
      };
    }
  }
  
  console.log(`✅ Collected schema metadata for ${Object.keys(schemas).length} tables`);
  return schemas;
}

/**
 * Creates export manifest with metadata and schema information
 */
async function createExportManifest(results: ExportResult[], outputDir: string, schemaMetadata: Record<string, TableSchema>) {
  const manifest = {
    exportedAt: new Date().toISOString(),
    totalTables: results.length,
    successfulTables: results.filter(r => r.success).length,
    failedTables: results.filter(r => !r.success).length,
    totalRecords: results.reduce((sum, r) => sum + r.count, 0),
    tables: results,
    exportOrder: EXPORT_ORDER.map(t => t.table),
    schemas: schemaMetadata, // Include schema metadata for import validation
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      databaseVersion: null, // Will be populated below
    },
    compatibility: {
      minImportScriptVersion: '2.0.0', // Minimum version that supports schema validation
      features: ['transactions', 'schema-validation', 'uuid-primary-keys']
    }
  };
  
  // Get database version for compatibility checks
  try {
    const versionResult = await pool.query('SELECT version();');
    manifest.environment.databaseVersion = versionResult.rows[0]?.version || 'unknown';
  } catch (error) {
    console.warn(`⚠️  Could not get database version: ${error.message}`);
  }
  
  const manifestFile = path.join(outputDir, 'export-manifest.json');
  await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2), 'utf8');
  
  console.log(`📋 Created export manifest: export-manifest.json`);
  console.log(`📊 Schema metadata included for ${Object.keys(schemaMetadata).length} tables`);
  return manifest;
}

/**
 * Main export function
 */
async function exportData() {
  const outputDir = process.argv[2] || './migration-data';
  
  console.log('🚀 Starting data export...');
  console.log(`📁 Output directory: ${path.resolve(outputDir)}`);
  console.log(`📊 Tables to export: ${EXPORT_ORDER.length}`);
  console.log('');
  
  try {
    // Ensure output directory exists
    await ensureOutputDirectory(outputDir);
    
    // Test database connection
    console.log('🔌 Testing database connection...');
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');
    console.log('');
    
    // Collect schema metadata
    const schemaMetadata = await collectSchemaMetadata();
    console.log('');
    
    // Export each table in order
    const results: ExportResult[] = [];
    for (const tableConfig of EXPORT_ORDER) {
      const result = await exportTable(tableConfig, outputDir);
      results.push(result);
    }
    
    console.log('');
    
    // Create export manifest with schema metadata
    const manifest = await createExportManifest(results, outputDir, schemaMetadata);
    
    // Summary
    console.log('📈 Export Summary:');
    console.log(`   Total tables: ${manifest.totalTables}`);
    console.log(`   Successful: ${manifest.successfulTables}`);
    console.log(`   Failed: ${manifest.failedTables}`);
    console.log(`   Total records: ${manifest.totalRecords}`);
    
    if (manifest.failedTables > 0) {
      console.log('');
      console.log('❌ Failed tables:');
      results.filter(r => !r.success).forEach(r => {
        console.log(`   - ${r.table}: ${r.error}`);
      });
    }
    
    console.log('');
    console.log(`✅ Export completed! Files saved to: ${path.resolve(outputDir)}`);
    
    // Exit with error code if any exports failed
    process.exit(manifest.failedTables > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('💥 Export failed with error:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Handle unhandled rejections
process.on('unhandledRejection', (error) => {
  console.error('💥 Unhandled rejection:', error);
  process.exit(1);
});

// Run the export
exportData();
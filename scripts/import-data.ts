#!/usr/bin/env tsx

/**
 * Data Migration Import Script
 * 
 * This script imports data from JSON files exported by export-data.ts into
 * the production database. Tables are imported in dependency order to 
 * maintain foreign key relationships.
 * 
 * Usage: tsx scripts/import-data.ts [input-directory] [options]
 * 
 * Options:
 *   --dry-run     Preview import without making changes
 *   --skip-existing  Skip tables that already have data
 *   --force       Override safety checks for non-empty database
 * 
 * Input: Reads JSON files from specified directory (default: ./migration-data)
 */

import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from 'ws';
import fs from 'fs/promises';
import path from 'path';
import { sql } from 'drizzle-orm';
import * as schema from '../shared/schema';

// Type definitions
interface TableConfig {
  table: string;
  schema: any;
  name: string;
}

interface TableCount {
  table: string;
  name: string;
  count: number;
}

interface ImportResult {
  table: string;
  imported: number;
  success: boolean;
  skipped?: boolean;
  dryRun?: boolean;
  error?: string;
}

interface ImportOptions {
  dryRun: boolean;
  skipExisting: boolean;
  force: boolean;
}

interface DatabaseState {
  tableCounts: TableCount[];
  totalRecords: number;
  nonEmptyTables: TableCount[];
}

interface SchemaValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  tableSchemas: Record<string, any>;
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

// Parse command line arguments
const args = process.argv.slice(2);
const inputDir = args.find(arg => !arg.startsWith('--')) || './migration-data';
const options = {
  dryRun: args.includes('--dry-run'),
  skipExisting: args.includes('--skip-existing'),
  force: args.includes('--force')
};

// Import order - same as export order to maintain dependencies
const IMPORT_ORDER = [
  { table: 'users', schema: schema.users, name: 'Users' },
  { table: 'roles', schema: schema.roles, name: 'Roles' },
  { table: 'userRoles', schema: schema.userRoles, name: 'User Roles' },
  { table: 'dataDomains', schema: schema.dataDomains, name: 'Data Domains' },
  { table: 'rolePermissions', schema: schema.rolePermissions, name: 'Role Permissions' },
  { table: 'entityDefinitions', schema: schema.entityDefinitions, name: 'Entity Definitions' },
  { table: 'dataRecords', schema: schema.dataRecords, name: 'Data Records' },
  { table: 'qualityRules', schema: schema.qualityRules, name: 'Quality Rules' },
  { table: 'matchRules', schema: schema.matchRules, name: 'Match Rules' },
  { table: 'survivorshipRules', schema: schema.survivorshipRules, name: 'Survivorship Rules' },
  { table: 'auditLog', schema: schema.auditLog, name: 'Audit Log' },
  { table: 'qualityValidationResults', schema: schema.qualityValidationResults, name: 'Quality Validation Results' },
  { table: 'matchGroups', schema: schema.matchGroups, name: 'Match Groups' },
  { table: 'matchGroupMembers', schema: schema.matchGroupMembers, name: 'Match Group Members' },
  { table: 'survivorshipReviews', schema: schema.survivorshipReviews, name: 'Survivorship Reviews' },
  { table: 'dataPipelines', schema: schema.dataPipelines, name: 'Data Pipelines' },
  { table: 'pipelineRuns', schema: schema.pipelineRuns, name: 'Pipeline Runs' },
  { table: 'products', schema: schema.products, name: 'Products' },
  { table: 'notifications', schema: schema.notifications, name: 'Notifications' }
];

/**
 * Validates database schema compatibility
 */
async function validateSchemaCompatibility(manifest: any): Promise<SchemaValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const tableSchemas: Record<string, any> = {};
  
  console.log('🔍 Validating schema compatibility...');
  
  try {
    // Get database schema information
    for (const tableConfig of IMPORT_ORDER) {
      const { table, name } = tableConfig;
      
      try {
        // Check if table exists
        const tableExistsResult = await pool.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = $1
          );
        `, [table]);
        
        if (!tableExistsResult.rows[0]?.exists) {
          errors.push(`Table '${table}' (${name}) does not exist in target database`);
          continue;
        }
        
        // Get column information
        const columnsResult = await pool.query(`
          SELECT column_name, data_type, is_nullable, column_default
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position;
        `, [table]);
        
        tableSchemas[table] = {
          name,
          exists: true,
          columns: columnsResult.rows
        };
        
        // If manifest includes schema info, validate compatibility
        if (manifest?.schemas?.[table]) {
          const exportSchema = manifest.schemas[table];
          const dbColumns = columnsResult.rows;
          
          // Check for missing columns in database
          if (exportSchema.columns) {
            for (const exportColumn of exportSchema.columns) {
              const dbColumn = dbColumns.find(col => col.column_name === exportColumn.column_name);
              if (!dbColumn) {
                warnings.push(`Column '${exportColumn.column_name}' exists in export but not in database table '${table}'`);
              } else if (dbColumn.data_type !== exportColumn.data_type) {
                warnings.push(`Column '${exportColumn.column_name}' in table '${table}' has different types: export='${exportColumn.data_type}', database='${dbColumn.data_type}'`);
              }
            }
          }
        }
        
      } catch (error) {
        errors.push(`Failed to validate table '${table}': ${error.message}`);
      }
    }
    
    // Check for critical errors
    const hasTable = (tableName: string) => tableSchemas[tableName]?.exists;
    
    // Validate core tables exist
    const coreTables = ['users', 'roles'];
    for (const coreTable of coreTables) {
      if (!hasTable(coreTable)) {
        errors.push(`Critical table '${coreTable}' is missing from database`);
      }
    }
    
    const isValid = errors.length === 0;
    
    console.log(`📊 Schema validation completed:`);
    console.log(`   - Tables checked: ${IMPORT_ORDER.length}`);
    console.log(`   - Errors: ${errors.length}`);
    console.log(`   - Warnings: ${warnings.length}`);
    
    if (errors.length > 0) {
      console.log('❌ Schema validation errors:');
      errors.forEach(error => console.log(`   - ${error}`));
    }
    
    if (warnings.length > 0) {
      console.log('⚠️  Schema validation warnings:');
      warnings.forEach(warning => console.log(`   - ${warning}`));
    }
    
    if (isValid) {
      console.log('✅ Schema validation passed');
    }
    
    return { isValid, errors, warnings, tableSchemas };
    
  } catch (error) {
    errors.push(`Schema validation failed: ${error.message}`);
    return { isValid: false, errors, warnings, tableSchemas };
  }
}

/**
 * Validates import directory and files
 */
async function validateImportDirectory(inputDir: string) {
  try {
    await fs.access(inputDir);
  } catch {
    throw new Error(`Import directory does not exist: ${inputDir}`);
  }
  
  // Check for manifest file
  const manifestFile = path.join(inputDir, 'export-manifest.json');
  try {
    const manifestContent = await fs.readFile(manifestFile, 'utf8');
    const manifest = JSON.parse(manifestContent);
    console.log(`📋 Found export manifest from: ${manifest.exportedAt}`);
    console.log(`📊 Expected tables: ${manifest.totalTables}, Total records: ${manifest.totalRecords}`);
    return manifest;
  } catch {
    console.warn('⚠️  No export manifest found, proceeding without validation');
    return null;
  }
}

/**
 * Checks if database has existing data
 */
async function checkDatabaseState(): Promise<DatabaseState> {
  const tableCounts: TableCount[] = [];
  
  for (const tableConfig of IMPORT_ORDER) {
    try {
      const result = await db.select({ count: sql`count(*)::int` }).from(tableConfig.schema);
      const count = (result[0]?.count as number) || 0;
      tableCounts.push({ table: tableConfig.table, name: tableConfig.name, count });
    } catch (error) {
      console.warn(`⚠️  Could not check ${tableConfig.name}: ${error.message}`);
      tableCounts.push({ table: tableConfig.table, name: tableConfig.name, count: 0 });
    }
  }
  
  const totalRecords = tableCounts.reduce((sum, t) => sum + t.count, 0);
  const nonEmptyTables = tableCounts.filter(t => t.count > 0);
  
  return { tableCounts, totalRecords, nonEmptyTables };
}

/**
 * Loads data from JSON file
 */
async function loadTableData(table: string, inputDir: string) {
  const filePath = path.join(inputDir, `${table}.json`);
  
  try {
    const content = await fs.readFile(filePath, 'utf8');
    const data = JSON.parse(content);
    return data;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null; // File doesn't exist
    }
    throw new Error(`Failed to load ${table}.json: ${error.message}`);
  }
}

/**
 * Imports data for a single table with transaction support
 */
async function importTable(tableConfig: TableConfig, inputDir: string, options: ImportOptions): Promise<ImportResult> {
  const { table, schema: tableSchema, name } = tableConfig;
  
  try {
    // Load data from file
    const tableData = await loadTableData(table, inputDir);
    
    if (!tableData) {
      console.log(`⏭️  Skipping ${name} - no data file found`);
      return { table, imported: 0, skipped: true, success: true };
    }
    
    if (!tableData.data || tableData.data.length === 0) {
      console.log(`⏭️  Skipping ${name} - no records to import`);
      return { table, imported: 0, skipped: true, success: true };
    }
    
    // Check if table already has data
    if (options.skipExisting) {
      const existingResult = await db.select({ count: sql`count(*)::int` }).from(tableSchema);
      const existingCount = (existingResult[0]?.count as number) || 0;
      
      if (existingCount > 0) {
        console.log(`⏭️  Skipping ${name} - already has ${existingCount} records`);
        return { table, imported: 0, skipped: true, success: true };
      }
    }
    
    console.log(`📥 Importing ${name} (${tableData.data.length} records)...`);
    
    if (options.dryRun) {
      console.log(`🔍 DRY RUN: Would import ${tableData.data.length} records to ${name}`);
      return { table, imported: tableData.data.length, dryRun: true, success: true };
    }
    
    // Import data in batches with transaction support
    const batchSize = 1000;
    let imported = 0;
    
    // Wrap entire table import in a transaction
    return await db.transaction(async (tx) => {
      try {
        for (let i = 0; i < tableData.data.length; i += batchSize) {
          const batch = tableData.data.slice(i, i + batchSize);
          
          try {
            await tx.insert(tableSchema).values(batch);
            imported += batch.length;
            
            if (tableData.data.length > batchSize) {
              process.stdout.write(`\r   Progress: ${imported}/${tableData.data.length} records`);
            }
          } catch (error) {
            // Handle specific constraint violations gracefully
            if (error.code === '23505') { // unique_violation
              console.warn(`\n   ⚠️  Unique constraint violation in batch starting at record ${i + 1}`);
              // Try inserting records one by one in this batch
              for (const record of batch) {
                try {
                  await tx.insert(tableSchema).values([record]);
                  imported++;
                } catch (singleError) {
                  if (singleError.code === '23505') {
                    console.warn(`   ⚠️  Skipping duplicate record`);
                  } else {
                    throw singleError;
                  }
                }
              }
            } else {
              throw error;
            }
          }
        }
        
        if (tableData.data.length > batchSize) {
          console.log(''); // New line after progress indicator
        }
        
        console.log(`✅ Imported ${imported} records to ${name}`);
        return { table, imported, success: true };
        
      } catch (error) {
        // Transaction will automatically rollback on error
        console.error(`❌ Transaction failed for ${name}:`, error.message);
        console.log(`🔄 Rolling back ${name} import...`);
        throw error;
      }
    });
    
  } catch (error) {
    console.error(`❌ Failed to import ${name}:`, error.message);
    return { table, imported: 0, success: false, error: error.message };
  }
}

/**
 * Creates import report
 */
async function createImportReport(results: ImportResult[], inputDir: string, options: ImportOptions) {
  const report = {
    importedAt: new Date().toISOString(),
    inputDirectory: path.resolve(inputDir),
    options: options,
    totalTables: results.length,
    successfulTables: results.filter(r => r.success).length,
    failedTables: results.filter(r => !r.success).length,
    skippedTables: results.filter(r => r.skipped).length,
    totalRecordsImported: results.reduce((sum, r) => sum + (r.imported || 0), 0),
    tables: results,
    importOrder: IMPORT_ORDER.map(t => t.table),
    environment: {
      nodeVersion: process.version,
      platform: process.platform
    }
  };
  
  const reportFile = path.join(inputDir, 'import-report.json');
  await fs.writeFile(reportFile, JSON.stringify(report, null, 2), 'utf8');
  
  console.log(`📋 Created import report: import-report.json`);
  return report;
}

/**
 * Main import function
 */
async function importData() {
  console.log('🚀 Starting data import...');
  console.log(`📁 Input directory: ${path.resolve(inputDir)}`);
  console.log(`📊 Tables to import: ${IMPORT_ORDER.length}`);
  
  if (options.dryRun) {
    console.log('🔍 DRY RUN MODE - No data will be modified');
  }
  if (options.skipExisting) {
    console.log('⏭️  SKIP EXISTING MODE - Tables with data will be skipped');
  }
  if (options.force) {
    console.log('💪 FORCE MODE - Safety checks disabled');
  }
  
  console.log('');
  
  try {
    // Validate input directory
    const manifest = await validateImportDirectory(inputDir);
    console.log('');
    
    // Validate schema compatibility
    const schemaValidation = await validateSchemaCompatibility(manifest);
    console.log('');
    
    if (!schemaValidation.isValid) {
      console.error('❌ Schema validation failed. Import cannot proceed.');
      console.error('Please ensure the target database schema matches the export source.');
      process.exit(1);
    }
    
    if (schemaValidation.warnings.length > 0) {
      console.log('⚠️  Schema validation found warnings but import can continue.');
      console.log('Review the warnings above to ensure data compatibility.');
      console.log('');
    }
    
    // Test database connection
    console.log('🔌 Testing database connection...');
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');
    console.log('');
    
    // Check database state
    console.log('🔍 Checking database state...');
    const dbState = await checkDatabaseState();
    
    if (dbState.totalRecords > 0 && !options.force && !options.skipExisting) {
      console.log(`⚠️  Database contains ${dbState.totalRecords} records across ${dbState.nonEmptyTables.length} tables:`);
      dbState.nonEmptyTables.forEach(t => {
        console.log(`   - ${t.name}: ${t.count} records`);
      });
      console.log('');
      console.log('Use --force to override this safety check or --skip-existing to skip tables with data');
      process.exit(1);
    }
    
    if (dbState.totalRecords === 0) {
      console.log('✅ Database is empty, ready for import');
    } else {
      console.log(`📊 Database has ${dbState.totalRecords} existing records`);
    }
    console.log('');
    
    // Import each table in order
    const results: ImportResult[] = [];
    for (const tableConfig of IMPORT_ORDER) {
      const result = await importTable(tableConfig, inputDir, options);
      results.push(result);
    }
    
    console.log('');
    
    // Create import report
    const report = await createImportReport(results, inputDir, options);
    
    // Summary
    console.log('📈 Import Summary:');
    console.log(`   Total tables: ${report.totalTables}`);
    console.log(`   Successful: ${report.successfulTables}`);
    console.log(`   Failed: ${report.failedTables}`);
    console.log(`   Skipped: ${report.skippedTables}`);
    console.log(`   Records imported: ${report.totalRecordsImported}`);
    
    if (report.failedTables > 0) {
      console.log('');
      console.log('❌ Failed tables:');
      results.filter(r => !r.success).forEach(r => {
        console.log(`   - ${r.table}: ${r.error}`);
      });
    }
    
    console.log('');
    if (options.dryRun) {
      console.log('🔍 DRY RUN completed - no data was modified');
    } else {
      console.log('✅ Import completed successfully!');
    }
    
    // Exit with error code if any imports failed
    process.exit(report.failedTables > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('💥 Import failed with error:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

/**
 * Show usage information
 */
function showUsage() {
  console.log('Data Migration Import Script');
  console.log('');
  console.log('Usage: node scripts/import-data.js [input-directory] [options]');
  console.log('');
  console.log('Options:');
  console.log('  --dry-run       Preview import without making changes');
  console.log('  --skip-existing Skip tables that already have data');
  console.log('  --force         Override safety checks for non-empty database');
  console.log('  --help          Show this help message');
  console.log('');
  console.log('Examples:');
  console.log('  node scripts/import-data.js                    # Import from ./migration-data');
  console.log('  node scripts/import-data.js /path/to/data      # Import from specific directory');
  console.log('  node scripts/import-data.js --dry-run          # Preview import');
  console.log('  node scripts/import-data.js --skip-existing    # Skip tables with existing data');
}

// Handle help option
if (args.includes('--help')) {
  showUsage();
  process.exit(0);
}

// Handle unhandled rejections
process.on('unhandledRejection', (error) => {
  console.error('💥 Unhandled rejection:', error);
  process.exit(1);
});

// Run the import
importData();
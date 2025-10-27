import { storage } from "./storage";
import { DataPipeline, PipelineRun } from "@shared/schema";
import * as csv from 'csv-parser';
import { Readable } from 'stream';
import { deduplicationEngine } from "./deduplicationEngine";
import { survivorshipEngine } from "./survivorshipEngine";

export interface PipelineExecutionResult {
  runId: string;
  status: 'SUCCESS' | 'FAILED';
  recordsProcessed: number;
  recordsSuccess: number;
  recordsFailed: number;
  errorMessage?: string;
  logs: string;
}

export interface CSVRow {
  [key: string]: string;
}

export interface ValidationError {
  row: number;
  field: string;
  message: string;
  value?: string;
}

export interface StageMetrics {
  stage: string;
  recordsIn: number;
  recordsOut: number;
  recordsFailed: number;
  errors: Array<{
    recordIdentifier: string;
    rowNumber?: number;
    errorMessage: string;
    field?: string;
    value?: string;
  }>;
  duration?: number;
  startTime: string;
  endTime?: string;
}

export interface ExecutionDetails {
  stages: StageMetrics[];
  summary: {
    totalStages: number;
    successfulStages: number;
    failedStages: number;
  };
}

class PipelineEngine {
  private logs: string[] = [];
  private pipelineRun?: PipelineRun;
  private executionDetails: ExecutionDetails = {
    stages: [],
    summary: { totalStages: 0, successfulStages: 0, failedStages: 0 }
  };
  private overrideLoadMode?: "APPEND" | "REPLACE";
  private sourceSystemId?: string;

  private startStage(stageName: string, recordsIn: number): void {
    this.executionDetails.stages.push({
      stage: stageName,
      recordsIn,
      recordsOut: 0,
      recordsFailed: 0,
      errors: [],
      startTime: new Date().toISOString()
    });
    this.executionDetails.summary.totalStages++;
  }

  private endStage(recordsOut: number, errors: Array<{ recordIdentifier: string; rowNumber?: number; errorMessage: string; field?: string; value?: string; }> = []): void {
    const currentStage = this.executionDetails.stages[this.executionDetails.stages.length - 1];
    if (currentStage) {
      currentStage.recordsOut = recordsOut;
      currentStage.recordsFailed = errors.length;
      currentStage.errors = errors;
      currentStage.endTime = new Date().toISOString();
      currentStage.duration = new Date(currentStage.endTime).getTime() - new Date(currentStage.startTime).getTime();
      
      if (errors.length === 0) {
        this.executionDetails.summary.successfulStages++;
      } else {
        this.executionDetails.summary.failedStages++;
      }
    }
  }

  private async log(message: string) {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${message}`;
    this.logs.push(logMessage);
    console.log(logMessage);
    
    // Persist logs incrementally to storage for real-time monitoring
    if (this.pipelineRun) {
      try {
        await storage.updatePipelineRun(this.pipelineRun.id, {
          logs: this.logs.join('\n'),
          executionDetails: this.executionDetails as any
        });
      } catch (error) {
        console.error('Failed to persist incremental log:', error);
      }
    }
  }

  async executePipeline(pipelineId: string, csvData: string, overrideLoadMode?: "APPEND" | "REPLACE", sourceSystemId?: string): Promise<PipelineExecutionResult> {
    this.logs = [];
    this.executionDetails = {
      stages: [],
      summary: { totalStages: 0, successfulStages: 0, failedStages: 0 }
    };
    
    // Store override load mode and source system ID for use during execution
    this.overrideLoadMode = overrideLoadMode;
    this.sourceSystemId = sourceSystemId;
    
    // Log source system information if provided
    if (sourceSystemId) {
      try {
        const sourceSystem = await storage.getSourceSystem(sourceSystemId);
        if (sourceSystem) {
          await this.log(`Source System: ${sourceSystem.name}${sourceSystem.systemType ? ` (${sourceSystem.systemType})` : ''} - Priority ${sourceSystem.priority}`);
        }
      } catch (error) {
        await this.log(`Source System ID: ${sourceSystemId} (unable to fetch details)`);
      }
    }
    let pipelineRun: PipelineRun | undefined;

    try {
      // Get pipeline configuration
      const pipeline = await storage.getDataPipeline(pipelineId);
      if (!pipeline) {
        throw new Error(`Pipeline ${pipelineId} not found`);
      }

      // Create pipeline run record
      pipelineRun = await storage.createPipelineRun({
        pipelineId,
        status: 'RUNNING',
        startTime: new Date(),
        endTime: null,
        recordsProcessed: 0,
        recordsSuccess: 0,
        recordsFailed: 0,
        errorMessage: null,
        logs: '',
        executionDetails: null
      });
      
      // Store reference for incremental logging
      this.pipelineRun = pipelineRun;

      await this.log(`Starting pipeline execution: ${pipeline.name}`);

      const config = typeof pipeline.config === 'string' ? JSON.parse(pipeline.config) : pipeline.config;
      
      // Step 1: Parse CSV data
      this.startStage("CSV Parsing", 0);
      await this.log("Step 1: Parsing CSV data");
      const parsedData = await this.parseCSV(csvData);
      await this.log(`Parsed ${parsedData.length} rows from CSV`);
      this.endStage(parsedData.length, []);

      // Step 2: Standardize/Normalize data (if configured)
      this.startStage("Data Standardization", parsedData.length);
      await this.log("Step 2: Standardizing and normalizing data");
      const standardizedData = this.standardizeData(parsedData, config);
      await this.log(`Standardization complete: ${standardizedData.length} rows processed`);
      this.endStage(standardizedData.length, []);

      // Step 3: Validate data using selected quality rules
      this.startStage("Data Validation", standardizedData.length);
      await this.log("Step 3: Validating data");
      const { validRows, validationErrors } = await this.validateData(standardizedData, config);
      await this.log(`Validation complete: ${validRows.length} valid rows, ${validationErrors.length} errors`);
      
      // Map validation errors to detailed error format
      const validationDetailedErrors = validationErrors.map(err => ({
        recordIdentifier: `Row ${err.row}`,
        rowNumber: err.row,
        errorMessage: err.message,
        field: err.field,
        value: err.value
      }));
      
      if (validationErrors.length > 0) {
        await this.log(`Validation failures by record:\n${validationErrors.slice(0, 10).map(e => 
          `  - Row ${e.row}, Field: ${e.field}, Error: ${e.message}${e.value ? `, Value: "${e.value}"` : ''}`
        ).join('\n')}${validationErrors.length > 10 ? `\n  ... and ${validationErrors.length - 10} more errors` : ''}`);
      }
      this.endStage(validRows.length, validationDetailedErrors);

      // Step 4: Insert valid records
      this.startStage("Record Insertion", validRows.length);
      await this.log("Step 4: Inserting valid records");
      const insertResults = await this.insertRecords(validRows, config);
      await this.log(`Insertion complete: ${insertResults.success} successful, ${insertResults.failed} failed`);
      this.endStage(insertResults.success, insertResults.errors || []);

      // Step 5: Run deduplication using selected match rules  
      if (insertResults.success > 0) {
        await this.log("Step 5: Running deduplication analysis");
        try {
          const entityId = await this.getEntityIdFromConfig(config);
          const selectedMatchRuleIds = config.settings?.matchRuleIds || [];
          const deduplicationResult = await deduplicationEngine.executeDeduplication(
            entityId, 
            async (msg) => await this.log(msg),
            selectedMatchRuleIds
          );
          // Enhanced deduplication logging
          if (deduplicationResult.matchGroups.length > 0) {
            await this.log(`Deduplication complete: ${deduplicationResult.matchGroups.length} match groups found with ${deduplicationResult.totalDuplicates} duplicates`);
            
            // Calculate actual confidence distribution from match groups
            const confidenceCounts = { high: 0, medium: 0, low: 0, veryLow: 0 };
            deduplicationResult.matchGroups.forEach(group => {
              const conf = parseFloat(group.confidence);
              if (conf >= 90) confidenceCounts.high++;
              else if (conf >= 80) confidenceCounts.medium++;  
              else if (conf >= 70) confidenceCounts.low++;
              else confidenceCounts.veryLow++;
            });
            
            await this.log(`Confidence distribution: ${confidenceCounts.high} high-confidence (90%+), ${confidenceCounts.medium} medium (80-89%), ${confidenceCounts.low} low (70-79%)`);
            
            // Log which groups will be processed for survivorship
            const autoResolveGroups = deduplicationResult.matchGroups.filter(g => parseFloat(g.confidence) >= 90);
            if (autoResolveGroups.length > 0) {
              await this.log(`${autoResolveGroups.length} high-confidence groups will be processed for survivorship (final golden record creation depends on 95% survivorship confidence)`);
            }
          } else {
            await this.log("Deduplication complete: No duplicates found - all records appear to be unique");
          }
          
          // Step 6: Auto-resolve high-confidence matches using selected survivorship rules
          await this.log("Step 6: Applying survivorship rules to high-confidence matches");
          const selectedSurvivorshipRuleIds = config.settings?.survivorshipRuleIds || [];
          let goldenRecordsCreated = 0;
          let flaggedForReview = 0;
          
          for (const matchGroup of deduplicationResult.matchGroups) {
            const confidence = parseFloat(matchGroup.confidence);
            
            // Get the match rule to check its threshold
            const matchRule = await storage.getMatchRule(matchGroup.matchRuleId);
            const ruleThreshold = matchRule ? parseFloat(matchRule.threshold) : 90;
            
            // Auto-merge if confidence meets or exceeds the match rule threshold
            if (confidence >= ruleThreshold) {
              try {
                const survivorshipResult = await survivorshipEngine.executeSurvivorship(
                  matchGroup.id,
                  selectedSurvivorshipRuleIds
                );
                
                if (survivorshipResult.goldenRecord && survivorshipResult.goldenRecord.id) {
                  await this.log(`Created golden record ${survivorshipResult.goldenRecord.id} for match group ${matchGroup.id} (${confidence}% confidence >= ${ruleThreshold}% threshold)`);
                  goldenRecordsCreated++;
                } else {
                  await this.log(`Match group ${matchGroup.id} flagged for manual review - survivorship confidence below threshold`);
                  flaggedForReview++;
                }
              } catch (error) {
                await this.log(`Failed to create golden record for match group ${matchGroup.id}: ${error instanceof Error ? error.message : error}`);
              }
            } else {
              // Flag matches below threshold for manual review
              await this.log(`Match group ${matchGroup.id} (${confidence}% confidence) flagged for manual review - below ${ruleThreshold}% threshold`);
              flaggedForReview++;
            }
          }
          
          await this.log(`Survivorship complete: ${goldenRecordsCreated} golden records created automatically, ${flaggedForReview} groups flagged for manual review`);
          
        } catch (error) {
          await this.log(`Warning: Deduplication failed: ${error instanceof Error ? error.message : error}`);
        }
      }

      // Update pipeline run with success
      const updatedRun = await storage.updatePipelineRun(pipelineRun.id, {
        status: 'SUCCESS',
        endTime: new Date(),
        recordsProcessed: parsedData.length,
        recordsSuccess: insertResults.success,
        recordsFailed: parsedData.length - insertResults.success,
        logs: this.logs.join('\n'),
        executionDetails: this.executionDetails as any
      });

      // Update pipeline last run - remove as field doesn't exist in schema

      return {
        runId: updatedRun.id,
        status: 'SUCCESS',
        recordsProcessed: parsedData.length,
        recordsSuccess: insertResults.success,
        recordsFailed: parsedData.length - insertResults.success,
        logs: this.logs.join('\n')
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      await this.log(`Pipeline execution failed: ${errorMessage}`);
      
      if (pipelineRun) {
        await storage.updatePipelineRun(pipelineRun.id, {
          status: 'FAILED',
          endTime: new Date(),
          errorMessage: errorMessage,
          logs: this.logs.join('\n'),
          executionDetails: this.executionDetails as any
        });
      }

      return {
        runId: pipelineRun?.id || 'unknown',
        status: 'FAILED',
        recordsProcessed: 0,
        recordsSuccess: 0,
        recordsFailed: 0,
        errorMessage: errorMessage,
        logs: this.logs.join('\n')
      };
    }
  }

  private parseCSV(csvData: string): Promise<CSVRow[]> {
    return new Promise((resolve, reject) => {
      const results: CSVRow[] = [];
      let stream: any = null;
      
      try {
        // Add timeout to prevent hanging and properly cleanup
        const timeout = setTimeout(() => {
          if (stream) {
            stream.destroy();
          }
          reject(new Error('CSV parsing timeout - file may be too large or malformed. Consider splitting large files.'));
        }, 60000); // Increased to 60 second timeout

        stream = Readable.from(csvData);

        stream
          .pipe(csv.default())
          .on('data', (data: CSVRow) => {
            try {
              results.push(data);
            } catch (error) {
              console.error('Error processing CSV row:', error);
            }
          })
          .on('end', () => {
            clearTimeout(timeout);
            resolve(results);
          })
          .on('error', (error: any) => {
            clearTimeout(timeout);
            if (stream) {
              stream.destroy();
            }
            console.error('CSV parsing error:', error);
            reject(error);
          });
      } catch (error) {
        console.error('CSV parsing setup error:', error);
        reject(error);
      }
    });
  }

  private async validateData(rows: CSVRow[], config: any): Promise<{ validRows: CSVRow[], validationErrors: ValidationError[] }> {
    const validRows: CSVRow[] = [];
    const validationErrors: ValidationError[] = [];

    // Get selected quality rule IDs from pipeline configuration
    const selectedQualityRuleIds = config.settings?.qualityRuleIds || [];
    
    // Fetch LOV validation rules from entity schema
    const lovValidationMap = new Map<string, Set<string>>();
    if (config.settings?.entityId) {
      try {
        const entity = await storage.getEntityDefinition(config.settings.entityId);
        if (entity && entity.schema) {
          const schema = typeof entity.schema === 'string' ? JSON.parse(entity.schema) : entity.schema;
          if (schema.properties) {
            // Extract LOV references and fetch values
            const lovFields: Array<{ field: string; lovId: string }> = [];
            Object.entries(schema.properties).forEach(([fieldName, fieldDef]: [string, any]) => {
              if (fieldDef['x-lov-id']) {
                lovFields.push({ field: fieldName, lovId: fieldDef['x-lov-id'] });
              }
            });
            
            // Fetch all LOV values in parallel
            if (lovFields.length > 0) {
              await this.log(`Found ${lovFields.length} fields with LOV references - fetching valid values`);
              const lovValuesPromises = lovFields.map(async ({ field, lovId }) => {
                const values = await storage.getLovValues(lovId);
                const validValues = new Set(values.filter(v => v.isActive).map(v => v.value));
                lovValidationMap.set(field, validValues);
                await this.log(`  - ${field}: ${validValues.size} valid values from LOV`);
              });
              await Promise.all(lovValuesPromises);
            }
          }
        }
      } catch (error) {
        await this.log(`Warning: Could not fetch LOV validation rules: ${error}`);
      }
    }

    // If no quality rules selected and no LOV rules, accept all rows
    if ((!selectedQualityRuleIds || selectedQualityRuleIds.length === 0) && lovValidationMap.size === 0) {
      await this.log("No quality rules or LOV validations configured - skipping validation");
      return { validRows: rows, validationErrors: [] };
    }

    // Fetch the selected quality rules from storage
    const qualityRules = await Promise.all(
      selectedQualityRuleIds.map((id: string) => storage.getQualityRule(id))
    );
    
    // Filter out any rules that weren't found and extract validation rules
    const validationRules = qualityRules
      .filter(rule => rule && rule.isActive)
      .map(rule => rule!.ruleConfig);

    await this.log(`Applying ${validationRules.length} quality rules and ${lovValidationMap.size} LOV validations to ${rows.length} rows`);

    rows.forEach((row, index) => {
      let isValid = true;
      const rowErrors: ValidationError[] = [];

      // Apply each validation rule from the selected quality rules
      if (Array.isArray(validationRules)) {
        validationRules.forEach((rule: any) => {
          const value = row[rule.field];
          
          // Skip validation if field is empty and not required
          if (!value || value.trim() === '') {
            return;
          }

          switch (rule.type) {
            case 'email':
              const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
              if (!emailRegex.test(value)) {
                rowErrors.push({
                  row: index + 1,
                  field: rule.field,
                  message: rule.errorMessage || `Invalid email format for ${rule.field}`,
                  value
                });
                isValid = false;
              }
              break;
              
            case 'positive':
              const numValue = parseFloat(value);
              if (isNaN(numValue) || numValue <= 0) {
                rowErrors.push({
                  row: index + 1,
                  field: rule.field,
                  message: rule.errorMessage || `${rule.field} must be a positive number`,
                  value
                });
                isValid = false;
              }
              break;
              
            case 'enum':
              if (rule.values && Array.isArray(rule.values) && !rule.values.includes(value)) {
                rowErrors.push({
                  row: index + 1,
                  field: rule.field,
                  message: rule.errorMessage || `${rule.field} must be one of: ${rule.values.join(', ')}`,
                  value
                });
                isValid = false;
              }
              break;
              
            case 'date':
              const dateFormat = rule.format || 'YYYY-MM-DD';
              if (dateFormat === 'YYYY-MM-DD') {
                if (!value.match(/^\d{4}-\d{2}-\d{2}$/)) {
                  rowErrors.push({
                    row: index + 1,
                    field: rule.field,
                    message: rule.errorMessage || `${rule.field} must be in YYYY-MM-DD format`,
                    value
                  });
                  isValid = false;
                }
              }
              break;
              
            case 'required':
              // This is handled above in the requiredFields check
              // but keeping for backward compatibility
              if (!value || value.trim() === '') {
                rowErrors.push({
                  row: index + 1,
                  field: rule.field,
                  message: rule.errorMessage || `${rule.field} is required`,
                  value
                });
                isValid = false;
              }
              break;
          }
        });
      }

      // Apply LOV validations
      lovValidationMap.forEach((validValues, field) => {
        const value = row[field];
        
        // Skip if field is empty
        if (!value || value.trim() === '') {
          return;
        }

        // Check if value is in the allowed LOV values
        if (!validValues.has(value)) {
          rowErrors.push({
            row: index + 1,
            field,
            message: `Invalid value for ${field}. Must be one of the predefined reference values.`,
            value
          });
          isValid = false;
        }
      });

      if (isValid) {
        validRows.push(row);
      } else {
        validationErrors.push(...rowErrors);
      }
    });

    return { validRows, validationErrors };
  }

  private standardizeData(rows: CSVRow[], config: any): CSVRow[] {
    // Find standardization node configuration
    const standardizationNode = config.nodes.find((node: any) => node.type === 'transform' && node.id === 'data-standardization');
    if (!standardizationNode || !standardizationNode.config) {
      // No standardization configured, return original data
      return rows;
    }

    const { normalizationRules = [], trimWhitespace = false, standardizeDateFormat = null } = standardizationNode.config;

    return rows.map(row => {
      const standardizedRow = { ...row };

      // Trim whitespace if configured
      if (trimWhitespace) {
        Object.keys(standardizedRow).forEach(key => {
          if (typeof standardizedRow[key] === 'string') {
            standardizedRow[key] = standardizedRow[key].trim();
          }
        });
      }

      // Apply normalization rules - with null safety
      if (Array.isArray(normalizationRules)) {
        normalizationRules.forEach((rule: any) => {
          const { field, normalizations = [] } = rule;
          if (standardizedRow[field] && Array.isArray(normalizations)) {
            normalizations.forEach((norm: any) => {
              const { from = [], to } = norm;
              if (Array.isArray(from) && from.includes(standardizedRow[field])) {
                standardizedRow[field] = to;
              }
            });
          }
        });
      }

      // Standardize date format for any date fields dynamically
      if (standardizeDateFormat) {
        Object.keys(standardizedRow).forEach(key => {
          const value = standardizedRow[key];
          if (value && typeof value === 'string') {
            // Check if it looks like a date
            if (value.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
              // Convert MM/DD/YYYY to YYYY-MM-DD
              const [month, day, year] = value.split('/');
              standardizedRow[key] = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
            } else if (value.match(/^\d{4}-\d{1,2}-\d{1,2}$/)) {
              // Already in YYYY-MM-DD format, but ensure zero-padding
              const [year, month, day] = value.split('-');
              standardizedRow[key] = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
            }
          }
        });
      }

      return standardizedRow;
    });
  }

  private async insertRecords(rows: CSVRow[], config: any): Promise<{ 
    success: number; 
    failed: number; 
    errors: Array<{ recordIdentifier: string; rowNumber?: number; errorMessage: string; field?: string; value?: string; }> 
  }> {
    let success = 0;
    let failed = 0;
    const errors: Array<{ recordIdentifier: string; rowNumber?: number; errorMessage: string; field?: string; value?: string; }> = [];

    // Extract entity configuration from new wizard format or old node-based format
    let entityId;
    let entityType;
    
    // First, check new wizard format (config.settings.targetDomain)
    if (config.settings?.targetDomain) {
      const targetDomainId = config.settings.targetDomain;
      
      // targetDomain could be either a domain ID or entity ID, check both
      const allEntities = await storage.getEntityDefinitions();
      
      // First try as entity ID
      let entity = allEntities.find(e => e.id === targetDomainId);
      
      // If not found, try as domain ID and get first entity in that domain
      if (!entity) {
        const entitiesInDomain = allEntities.filter(e => e.domainId === targetDomainId);
        if (entitiesInDomain.length > 0) {
          entity = entitiesInDomain[0]; // Use first entity in domain
        }
      }
      
      if (entity) {
        entityId = entity.id;
      }
    }
    
    // Fallback to old node-based format
    if (!entityId) {
      const destinationNode = config.nodes?.find((node: any) => node.type === 'destination');
      if (destinationNode) {
        const nodeConfig = destinationNode.data?.config || destinationNode.config || {};
        entityId = nodeConfig.entityId;
        entityType = nodeConfig.entityType;
      }
    }

    // Get entity definition - support both entityId and entityType
    let entityDefinition;
    let resolvedEntityId = entityId;
    
    if (entityId) {
      entityDefinition = await storage.getEntityDefinition(entityId);
    } else if (entityType) {
      // Look up entity by name/type
      const entities = await storage.getEntityDefinitions();
      entityDefinition = entities.find(e => e.name === entityType);
      if (entityDefinition) {
        resolvedEntityId = entityDefinition.id; // Set the resolved entity ID
      }
    }
    
    if (!entityDefinition) {
      throw new Error(`Entity definition not found. Please ensure the pipeline has a valid target entity configured.`);
    }

    this.log(`Processing records for entity: ${entityDefinition.name}`);
    
    // Check load mode: APPEND (incremental) or REPLACE (clear old data)
    // Use override if provided, otherwise use config setting, default to APPEND
    const loadMode = this.overrideLoadMode || config.settings?.loadMode || 'APPEND';
    
    if (loadMode === 'REPLACE') {
      // REPLACE mode: Clear ALL old data before importing (keep only latest import)
      try {
        // First, clear all match groups to prevent orphaned references
        const existingMatchGroups = await storage.getMatchGroups(resolvedEntityId);
        if (existingMatchGroups.length > 0) {
          await this.log(`[REPLACE MODE] Clearing ${existingMatchGroups.length} old match groups for ${entityDefinition.name}...`);
          for (const group of existingMatchGroups) {
            await storage.deleteMatchGroup(group.id);
          }
        }
        
        // Delete ALL records in batches to avoid memory issues
        // Strategy: Always query offset=0, delete that batch, repeat until no records remain
        // After each deletion, remaining records shift up to offset=0, so we get the next batch
        let totalDeleted = 0;
        const batchSize = 1000;
        let batchNum = 1;
        
        while (true) {
          const batch = await storage.getDataRecords(resolvedEntityId, batchSize, 0);
          
          // No more records to delete - we're done
          if (batch.records.length === 0) {
            await this.log(`[REPLACE MODE] Deletion complete - no more records found`);
            break;
          }
          
          await this.log(`[REPLACE MODE] Processing deletion batch #${batchNum}: ${batch.records.length} records (Total deleted so far: ${totalDeleted})`);
          
          // Delete all records in this batch
          for (const record of batch.records) {
            await storage.deleteDataRecord(record.id);
            totalDeleted++;
          }
          
          batchNum++;
          
          // Continue looping - next query at offset=0 will get the next batch (shifted up after deletion)
        }
        
        if (totalDeleted > 0) {
          await this.log(`[REPLACE MODE] Successfully cleared ${totalDeleted} existing records - ready for fresh import`);
        }
      } catch (error) {
        await this.log(`Warning: Failed to clear old data: ${error instanceof Error ? error.message : error}`);
      }
    } else {
      // APPEND mode: Add new records to existing data (incremental loading)
      try {
        const existingData = await storage.getDataRecords(resolvedEntityId, 10000, 0);
        await this.log(`[APPEND MODE] Adding new records to ${existingData.records.length} existing records. Deduplication will identify duplicates across all data.`);
      } catch (error) {
        await this.log(`[APPEND MODE] Starting incremental data load`);
      }
    }
    
    // Parse the entity schema to understand expected fields - handle string or object schema
    let entitySchema;
    try {
      entitySchema = typeof entityDefinition.schema === 'string' 
        ? JSON.parse(entityDefinition.schema) 
        : entityDefinition.schema;
    } catch (error) {
      throw new Error(`Invalid entity schema for ${entityDefinition.name}: ${error}`);
    }
    
    const requiredFields = entitySchema.required || [];
    const schemaProperties = entitySchema.properties || {};

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 1;
      
      try {
        // Dynamic field mapping - map CSV headers to entity schema fields
        const mappedData = this.mapCsvRowToEntitySchema(row, schemaProperties);
        
        // Validate required fields
        for (const requiredField of requiredFields) {
          if (!mappedData[requiredField] || mappedData[requiredField].toString().trim() === '') {
            throw new Error(`Required field '${requiredField}' is missing or empty`);
          }
        }

        // NOTE: Removed specialized table insertion to keep pipeline completely generic
        // All data goes to generic data_records table for true entity-agnostic processing

        // Always insert into generic data_records table for UI visibility
        const createdRecord = await storage.createDataRecord({
          entityId: resolvedEntityId,
          data: mappedData,
          sourceSystem: this.sourceSystemId || 'CSV Import',
          sourceId: `csv-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          isGolden: false,
          createdBy: 'admin-user'
        });

        success++;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.log(`Failed to insert record at row ${rowNumber}: ${errorMessage}`);
        errors.push({
          recordIdentifier: `Row ${rowNumber}`,
          rowNumber,
          errorMessage
        });
        failed++;
      }
    }

    return { success, failed, errors };
  }

  private mapCsvRowToEntitySchema(row: CSVRow, schemaProperties: any): any {
    const mappedData: any = {};

    // Smart field mapping based on common variations
    for (const [schemaField, fieldDef] of Object.entries(schemaProperties)) {
      const possibleCsvHeaders = this.generateFieldVariations(schemaField);
      
      // Find the first matching CSV header
      for (const csvHeader of possibleCsvHeaders) {
        if (row[csvHeader] !== undefined && row[csvHeader] !== null && row[csvHeader] !== '') {
          mappedData[schemaField] = this.transformFieldValue(row[csvHeader], fieldDef);
          break;
        }
      }
    }

    return mappedData;
  }

  private generateFieldVariations(fieldName: string): string[] {
    const variations = [
      fieldName, // exact match
      fieldName.toLowerCase(),
      fieldName.toUpperCase(),
      this.camelToSnake(fieldName),
      this.snakeToCamel(fieldName),
      this.camelToPascal(fieldName),
    ];

    // Add specific common mappings
    const commonMappings: Record<string, string[]> = {
      'name': ['ProductName', 'product_name', 'Name', 'PRODUCTNAME'],
      'sku': ['SKU', 'Sku', 'sku'],
      'productId': ['ProductID', 'product_id', 'PRODUCTID', 'id'],
      'price': ['Price', 'PRICE', 'cost', 'Cost'],
      'category': ['Category', 'CATEGORY', 'type', 'Type'],
      'description': ['Description', 'DESCRIPTION', 'desc', 'Desc'],
      'firstName': ['FirstName', 'first_name', 'fname', 'FName'],
      'lastName': ['LastName', 'last_name', 'lname', 'LName'],
      'email': ['Email', 'EMAIL', 'emailAddress', 'email_address'],
      'phone': ['Phone', 'PHONE', 'phoneNumber', 'phone_number']
    };

    if (commonMappings[fieldName]) {
      variations.push(...commonMappings[fieldName]);
    }

    return Array.from(new Set(variations)); // Remove duplicates
  }

  private transformFieldValue(value: any, fieldDef: any): any {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const fieldType = fieldDef?.type;
    
    switch (fieldType) {
      case 'number':
        return parseFloat(value) || 0;
      case 'integer':
        return parseInt(value) || 0;
      case 'boolean':
        return value === 'true' || value === '1' || value === 'yes';
      case 'array':
        if (typeof value === 'string') {
          return value.split(',').map(v => v.trim());
        }
        return Array.isArray(value) ? value : [value];
      default:
        return value.toString().trim();
    }
  }

  private camelToSnake(str: string): string {
    return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
  }

  private snakeToCamel(str: string): string {
    return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  }

  private camelToPascal(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }


  /**
   * Extract entity ID from pipeline configuration
   * Supports both new wizard format (config.settings.targetDomain) and old node-based format
   */
  private async getEntityIdFromConfig(config: any): Promise<string> {
    let entityId;
    let entityType;
    
    // First, check new wizard format (config.settings.targetDomain)
    if (config.settings?.targetDomain) {
      const targetDomainId = config.settings.targetDomain;
      
      // targetDomain could be either a domain ID or entity ID, check both
      const allEntities = await storage.getEntityDefinitions();
      
      // First try as entity ID
      let entity = allEntities.find(e => e.id === targetDomainId);
      
      // If not found, try as domain ID and get first entity in that domain
      if (!entity) {
        const entitiesInDomain = allEntities.filter(e => e.domainId === targetDomainId);
        if (entitiesInDomain.length > 0) {
          entity = entitiesInDomain[0]; // Use first entity in domain
        }
      }
      
      if (entity) {
        return entity.id;
      }
    }
    
    // Fallback to old node-based format
    const destinationNode = config.nodes?.find((node: any) => node.type === 'destination');
    if (destinationNode) {
      const nodeConfig = destinationNode.data?.config || destinationNode.config || {};
      entityId = nodeConfig.entityId;
      entityType = nodeConfig.entityType;
    }
    
    // If we have an entityId, use it directly
    if (entityId) return entityId;
    
    // If we have entityType, look up the entity by name
    if (entityType) {
      try {
        const entities = await storage.getEntityDefinitions();
        const entity = entities.find(e => e.name === entityType);
        if (entity) return entity.id;
      } catch (error) {
        console.error('Error looking up entity by type:', error);
      }
    }
    
    return 'unknown-entity';
  }
}

export const pipelineEngine = new PipelineEngine();
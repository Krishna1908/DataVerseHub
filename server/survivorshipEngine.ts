import { storage } from "./storage";
import { MatchGroup, MatchGroupMember, SurvivorshipRule, DataRecord, InsertDataRecord, InsertSurvivorshipReview } from "@shared/schema";

export interface SurvivorshipResult {
  goldenRecord?: DataRecord; // Optional if routing to manual review
  mergedFields: { [key: string]: any };
  conflictResolutions: ConflictResolution[];
  survivorshipDecisions: SurvivorshipDecision[];
  requiresReview: boolean; // True if manual review is needed
  reviewsCreated?: string[]; // IDs of created survivorship reviews
}

export interface ConflictResolution {
  field: string;
  winningValue: any;
  losingValues: any[];
  rule: string;
  confidence: number;
}

export interface SurvivorshipDecision {
  field: string;
  strategy: 'most_complete' | 'most_recent' | 'highest_quality' | 'most_frequent' | 'manual';
  winner: string; // record ID
  reason: string;
}

class SurvivorshipEngine {
  
  /**
   * Execute survivorship rules for a match group to create a golden record
   * @param matchGroupId - The match group to process
   * @param selectedSurvivorshipRuleIds - Optional array of specific survivorship rule IDs to use
   */
  async executeSurvivorship(matchGroupId: string, selectedSurvivorshipRuleIds?: string[]): Promise<SurvivorshipResult> {
    console.log(`Starting survivorship for match group: ${matchGroupId}`);
    
    // Get match group and its members
    const matchGroup = await storage.getMatchGroup(matchGroupId);
    if (!matchGroup) {
      throw new Error(`Match group ${matchGroupId} not found`);
    }
    
    // Get the match rule to access threshold configuration
    const matchRule = matchGroup.matchRuleId ? await storage.getMatchRule(matchGroup.matchRuleId) : null;
    if (!matchRule || !matchRule.autoMatchThreshold) {
      throw new Error(`Match group ${matchGroupId} has no associated match rule or missing threshold configuration`);
    }
    const autoMergeThreshold = parseFloat(matchRule.autoMatchThreshold) / 100;
    
    const members = await storage.getMatchGroupMembers(matchGroupId);
    if (members.length < 2) {
      throw new Error(`Match group must have at least 2 members for survivorship`);
    }
    
    // Get entity type from match group
    const entityType = matchGroup.entityType;
    
    // Get the actual data records
    const records: DataRecord[] = [];
    for (const member of members) {
      const record = await storage.getDataRecord(member.recordId);
      if (record) {
        records.push(record);
      }
    }
    
    console.log(`Processing survivorship for ${records.length} records of type ${entityType}`);
    
    // Get survivorship rules - either specific selected rules or all active rules
    const survivorshipRules = await this.getSurvivorshipRules(entityType, selectedSurvivorshipRuleIds);
    
    // Apply survivorship rules to resolve conflicts
    const result = await this.resolveDuplicates(records, survivorshipRules, entityType, matchGroupId);
    
    // Check if survivorship confidence meets the configured auto-merge threshold
    const avgConfidence = result.conflictResolutions.length > 0 
      ? result.conflictResolutions.reduce((sum, r) => sum + r.confidence, 0) / result.conflictResolutions.length
      : 1.0; // No conflicts = 100% confidence
    
    if (avgConfidence >= autoMergeThreshold) {
      // High confidence - create golden record automatically based on match rule threshold
      const goldenRecord = await this.createGoldenRecord(result, matchGroupId, entityType);
      
      console.log(`Golden record created automatically with ${(avgConfidence * 100).toFixed(1)}% confidence: ${goldenRecord.id}`);
      
      return {
        goldenRecord,
        mergedFields: result.mergedFields,
        conflictResolutions: result.conflictResolutions,
        survivorshipDecisions: result.survivorshipDecisions,
        requiresReview: false
      };
    } else {
      // Below auto-merge threshold - log for later manual review
      console.log(`Survivorship for match group ${matchGroupId} logged for manual review (${(avgConfidence * 100).toFixed(1)}% confidence, threshold: ${(autoMergeThreshold * 100).toFixed(0)}%)`);
      
      // Update match group status for later review
      await storage.updateMatchGroup(matchGroupId, {
        status: 'flagged',
        reviewComments: `Survivorship confidence ${(avgConfidence * 100).toFixed(1)}% below ${(autoMergeThreshold * 100).toFixed(0)}% threshold - logged for manual review`
      });
      
      return {
        mergedFields: result.mergedFields,
        conflictResolutions: result.conflictResolutions,
        survivorshipDecisions: result.survivorshipDecisions,
        requiresReview: true
      };
    }
  }
  
  /**
   * Resolve duplicates using survivorship rules
   */
  private async resolveDuplicates(records: DataRecord[], rules: SurvivorshipRule[], entityType: string, matchGroupId: string): Promise<{
    mergedFields: { [key: string]: any };
    conflictResolutions: ConflictResolution[];
    survivorshipDecisions: SurvivorshipDecision[];
  }> {
    const mergedFields: { [key: string]: any } = {};
    const conflictResolutions: ConflictResolution[] = [];
    const survivorshipDecisions: SurvivorshipDecision[] = [];
    
    // Get fields to merge from entity definition or use common fields from data
    const allFields = new Set<string>();
    records.forEach(record => {
      if (record.data && typeof record.data === 'object') {
        Object.keys(record.data).forEach(key => allFields.add(key));
      }
    });
    
    const fieldsToMerge = Array.from(allFields);
    
    for (const field of fieldsToMerge) {
      const fieldValues = records.map(r => ({ 
        value: r.data && typeof r.data === 'object' ? (r.data as any)[field] : null, 
        recordId: r.id,
        record: r 
      })).filter(v => v.value != null && v.value !== '');
      
      if (fieldValues.length === 0) {
        mergedFields[field] = null;
        continue;
      }
      
      if (fieldValues.length === 1) {
        mergedFields[field] = fieldValues[0].value;
        continue;
      }
      
      // Check if all values are the same
      const uniqueValues = Array.from(new Set(fieldValues.map(v => v.value)));
      if (uniqueValues.length === 1) {
        mergedFields[field] = uniqueValues[0];
        continue;
      }
      
      // Resolve conflict using survivorship rules
      const resolution = await this.resolveFieldConflict(field, fieldValues, rules);
      mergedFields[field] = resolution.winningValue;
      conflictResolutions.push(resolution);
      
      survivorshipDecisions.push({
        field,
        strategy: this.getFieldStrategy(field, rules),
        winner: resolution.winningValue,
        reason: resolution.rule
      });
    }
    
    return { mergedFields, conflictResolutions, survivorshipDecisions };
  }
  
  /**
   * Resolve conflict for a specific field
   */
  private async resolveFieldConflict(
    field: string, 
    fieldValues: { value: any; recordId: string; record: DataRecord }[], 
    rules: SurvivorshipRule[]
  ): Promise<ConflictResolution> {
    // Find specific rule for this field
    const fieldRule = rules.find(rule => rule.fieldName === field);
    
    let winningValue: any;
    let rule: string;
    let confidence = 0.95; // Default confidence
    
    if (fieldRule) {
      // Parse the strategy from rule expression (simplified approach)
      const strategy = this.parseStrategyFromExpression(fieldRule.ruleExpression);
      
      winningValue = await this.applyStrategy(strategy, field, fieldValues);
      rule = `${fieldRule.name} (${strategy})`;
      confidence = 1.0;
    } else {
      // Apply default strategy based on field type
      const strategy = this.getDefaultStrategy(field);
      winningValue = await this.applyStrategy(strategy, field, fieldValues);
      rule = `Default ${strategy} strategy`;
      confidence = 0.95;
    }
    
    const losingValues = fieldValues
      .filter(v => v.value !== winningValue)
      .map(v => v.value);
    
    return {
      field,
      winningValue,
      losingValues,
      rule,
      confidence
    };
  }
  
  /**
   * Apply survivorship strategy
   */
  private async applyStrategy(
    strategy: string, 
    field: string, 
    fieldValues: { value: any; recordId: string; record: DataRecord }[]
  ): Promise<any> {
    switch (strategy) {
      case 'most_complete':
        // Choose the most complete (longest) value
        return fieldValues.reduce((best, current) => {
          const bestLen = best.value?.toString().length || 0;
          const currentLen = current.value?.toString().length || 0;
          return currentLen > bestLen ? current : best;
        }).value;
        
      case 'most_recent':
        // Choose value from most recently updated record
        return fieldValues.reduce((best, current) => {
          const bestUpdated = best.record.updatedAt || best.record.createdAt;
          const currentUpdated = current.record.updatedAt || current.record.createdAt;
          
          if (!bestUpdated || !currentUpdated) {
            return bestUpdated ? best : current;
          }
          
          const bestDate = new Date(bestUpdated);
          const currentDate = new Date(currentUpdated);
          return currentDate > bestDate ? current : best;
        }).value;
        
      case 'highest_quality':
        // Choose value from record with highest quality score
        return fieldValues.reduce((best, current) => {
          const bestScore = parseFloat(best.record.qualityScore || '0');
          const currentScore = parseFloat(current.record.qualityScore || '0');
          return currentScore > bestScore ? current : best;
        }).value;
        
      case 'most_frequent':
        // Choose most frequently occurring value
        const frequency: { [key: string]: number } = {};
        fieldValues.forEach(v => {
          const val = v.value.toString();
          frequency[val] = (frequency[val] || 0) + 1;
        });
        const mostFrequent = Object.keys(frequency).reduce((a, b) => 
          frequency[a] > frequency[b] ? a : b
        );
        return fieldValues.find(v => v.value.toString() === mostFrequent)?.value;
        
      case 'highest_price':
        // For price fields, choose highest value
        if (field === 'price') {
          return fieldValues.reduce((best, current) => {
            const bestPrice = parseFloat(best.value) || 0;
            const currentPrice = parseFloat(current.value) || 0;
            return currentPrice > bestPrice ? current : best;
          }).value;
        }
        return fieldValues[0].value;
        
      case 'most_trusted_source':
        // Choose value from most trusted source system
        return fieldValues.reduce((best, current) => {
          const trustOrder = ['Manual Entry', 'ERP System', 'CSV Import', 'API Import'];
          const bestIndex = trustOrder.indexOf(best.record.sourceSystem || '');
          const currentIndex = trustOrder.indexOf(current.record.sourceSystem || '');
          return (currentIndex !== -1 && (bestIndex === -1 || currentIndex < bestIndex)) ? current : best;
        }).value;
      
      case 'source_system_priority':
        // Choose value from highest priority source system (lower priority number = higher priority)
        return await this.applySourceSystemPriority(fieldValues);
        
      default:
        return fieldValues[0].value;
    }
  }
  
  /**
   * Apply source system priority strategy
   * Fetches source system priorities from database and selects value from highest priority system
   */
  private async applySourceSystemPriority(
    fieldValues: { value: any; recordId: string; record: DataRecord }[]
  ): Promise<any> {
    // Fetch all source systems to get their priorities
    const sourceSystems = await storage.getSourceSystems();
    const sourceSystemMap = new Map(sourceSystems.map(ss => [ss.id, ss.priority || 999]));
    
    // Find the field value from the record with the highest priority source system
    // Lower priority number = higher priority
    return fieldValues.reduce((best, current) => {
      const bestSourceId = best.record.sourceSystemId;
      const currentSourceId = current.record.sourceSystemId;
      
      // If neither has a source system, keep the first one
      if (!bestSourceId && !currentSourceId) {
        return best;
      }
      
      // If only one has a source system, prefer it
      if (!bestSourceId) return current;
      if (!currentSourceId) return best;
      
      // Both have source systems - compare priorities
      const bestPriority = sourceSystemMap.get(bestSourceId) || 999;
      const currentPriority = sourceSystemMap.get(currentSourceId) || 999;
      
      // Lower priority number = higher priority
      return currentPriority < bestPriority ? current : best;
    }).value;
  }
  
  /**
   * Get default strategy for field
   */
  private getDefaultStrategy(field: string): string {
    const strategyMap: { [key: string]: string } = {
      'name': 'most_complete',
      'description': 'most_complete', 
      'price': 'highest_price',
      'sku': 'most_trusted_source',
      'productId': 'most_trusted_source',
      'category': 'most_frequent',
      'availability': 'most_recent',
      'launchDate': 'most_recent'
    };
    
    return strategyMap[field] || 'most_complete';
  }
  
  /**
   * Get field strategy from rules
   */
  private getFieldStrategy(field: string, rules: SurvivorshipRule[]): any {
    const fieldRule = rules.find(rule => rule.fieldName === field);
    
    if (fieldRule) {
      return this.parseStrategyFromExpression(fieldRule.ruleExpression);
    }
    
    return this.getDefaultStrategy(field);
  }

  /**
   * Parse strategy from rule expression (simplified approach)
   */
  private parseStrategyFromExpression(ruleExpression: string): string {
    // Direct strategy match (used by UI)
    if (ruleExpression === 'source_system_priority') {
      return 'source_system_priority';
    }
    if (ruleExpression === 'most_complete') {
      return 'most_complete';
    }
    if (ruleExpression === 'most_recent') {
      return 'most_recent';
    }
    if (ruleExpression === 'highest_value') {
      return 'highest_price';
    }
    if (ruleExpression === 'lowest_value') {
      return 'lowest_value';
    }
    if (ruleExpression === 'longest_string') {
      return 'most_complete';
    }
    
    // Pattern-based matching for legacy expressions
    if (ruleExpression.includes('length') || ruleExpression.includes('complete')) {
      return 'most_complete';
    }
    if (ruleExpression.includes('recent') || ruleExpression.includes('updated')) {
      return 'most_recent';
    }
    if (ruleExpression.includes('quality') || ruleExpression.includes('score')) {
      return 'highest_quality';
    }
    if (ruleExpression.includes('frequent') || ruleExpression.includes('count')) {
      return 'most_frequent';
    }
    if (ruleExpression.includes('price') || ruleExpression.includes('highest')) {
      return 'highest_price';
    }
    if (ruleExpression.includes('source_system_priority') || ruleExpression.includes('priority')) {
      return 'source_system_priority';
    }
    if (ruleExpression.includes('trusted') || ruleExpression.includes('source')) {
      return 'most_trusted_source';
    }
    
    return 'most_complete'; // Default
  }
  
  /**
   * Create golden record from merged fields
   */
  private async createGoldenRecord(
    result: { mergedFields: { [key: string]: any } },
    matchGroupId: string,
    entityType: string
  ): Promise<DataRecord> {
    // Get the actual entity ID from entity type name
    const entityId = await this.getEntityIdFromType(entityType);
    
    const goldenRecordData: InsertDataRecord = {
      entityId: entityId,
      data: result.mergedFields,
      sourceSystem: 'Golden Record Creation',
      sourceId: `golden-${matchGroupId}`,
      isGolden: true,
      qualityScore: '100', // Golden records have perfect quality
      createdBy: 'admin-user'
    };
    
    const goldenRecord = await storage.createDataRecord(goldenRecordData);
    
    // Update match group status
    await storage.updateMatchGroup(matchGroupId, {
      status: 'merged',
      resolvedBy: 'admin-user'
    });
    
    return goldenRecord;
  }
  
  /**
   * Get entity ID from entity type name
   */
  private async getEntityIdFromType(entityType: string): Promise<string> {
    try {
      // Look up entity by name (case-insensitive)
      const entities = await storage.getEntityDefinitions();
      const normalizedType = entityType.toLowerCase().replace(/\s+/g, '');
      
      console.log(`Looking for entity type: "${entityType}" (normalized: "${normalizedType}")`);
      console.log(`Available entities: ${entities.map(e => `${e.name} (id: ${e.id})`).join(', ')}`);
      
      for (const entity of entities) {
        const normalizedEntityName = entity.name.toLowerCase().replace(/\s+/g, '');
        if (normalizedEntityName === normalizedType) {
          console.log(`Found matching entity: ${entity.name} with ID: ${entity.id}`);
          return entity.id;
        }
      }
      
      // If no exact match found, try partial matching
      for (const entity of entities) {
        const normalizedEntityName = entity.name.toLowerCase().replace(/\s+/g, '');
        if (normalizedEntityName.includes(normalizedType) || normalizedType.includes(normalizedEntityName)) {
          console.log(`Found partial match entity: ${entity.name} with ID: ${entity.id}`);
          return entity.id;
        }
      }
      
      // Fallback: use first entity if available
      if (entities.length > 0) {
        console.log(`Using fallback entity: ${entities[0].name} with ID: ${entities[0].id}`);
        return entities[0].id;
      }
      
      // Final fallback: throw error with better details
      throw new Error(`No entity found for type "${entityType}". Available entities: ${entities.map(e => e.name).join(', ')}`);
    } catch (error) {
      console.error(`Error getting entity ID for type "${entityType}":`, error);
      throw error;
    }
  }
  
  /**
   * Get survivorship rules for entity type
   * @param entityType - The entity type
   * @param selectedRuleIds - Optional array of specific rule IDs to fetch
   */
  private async getSurvivorshipRules(entityType: string, selectedRuleIds?: string[]): Promise<SurvivorshipRule[]> {
    // If specific rule IDs are provided, fetch only those
    if (selectedRuleIds && selectedRuleIds.length > 0) {
      const rulePromises = selectedRuleIds.map(id => storage.getSurvivorshipRule(id));
      const fetchedRules = await Promise.all(rulePromises);
      let rules = fetchedRules.filter((rule): rule is SurvivorshipRule => rule !== null && rule?.isActive === true);
      
      // Sort by ranking (lower ranking number = higher priority)
      rules.sort((a, b) => {
        const rankA = a.ranking || 999;
        const rankB = b.ranking || 999;
        return rankA - rankB;
      });
      
      console.log(`Using ${rules.length} selected survivorship rules from pipeline configuration, sorted by ranking`);
      return rules;
    }
    
    // Otherwise, fetch all rules (fallback for backward compatibility)
    let rules = await storage.getSurvivorshipRules();
    console.log(`No specific rules selected, using all ${rules.length} active survivorship rules`);
    
    // If no rules exist, create default ones
    if (rules.length === 0) {
      return await this.createDefaultSurvivorshipRules(entityType);
    }
    
    // Sort by ranking (lower ranking number = higher priority)
    rules.sort((a, b) => {
      const rankA = a.ranking || 999;
      const rankB = b.ranking || 999;
      return rankA - rankB;
    });
    console.log(`Survivorship rules sorted by ranking: ${rules.map(r => `${r.name} (rank: ${r.ranking || 'default'})`).join(', ')}`);
    
    return rules;
  }
  
  /**
   * Create default survivorship rules for products
   */
  private async createDefaultSurvivorshipRules(entityType: string): Promise<SurvivorshipRule[]> {
    // First, try to get a product entity ID
    let entityId = "product-entity"; // Default fallback
    
    const defaultRules = [
      {
        name: "Product Name Survivorship",
        description: "Choose the most complete product name",
        entityId: entityId,
        fieldName: "name",
        ruleExpression: "CASE WHEN length(value) IS NOT NULL THEN length(value) ELSE 0 END DESC",
        priority: 1,
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "Price Survivorship", 
        description: "Choose the highest price for products",
        entityId: entityId,
        fieldName: "price",
        ruleExpression: "CAST(value AS DECIMAL) DESC",
        priority: 2,
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "SKU Survivorship",
        description: "Choose SKU from most trusted source",
        entityId: entityId,
        fieldName: "sku",
        ruleExpression: "CASE source_system WHEN 'Manual Entry' THEN 1 WHEN 'ERP System' THEN 2 ELSE 3 END ASC",
        priority: 3,
        isActive: true,
        createdBy: "admin-user"
      }
    ];
    
    const createdRules: SurvivorshipRule[] = [];
    
    for (const ruleData of defaultRules) {
      try {
        const rule = await storage.createSurvivorshipRule(ruleData);
        createdRules.push(rule);
        console.log(`Created default survivorship rule: ${rule.name}`);
      } catch (error) {
        console.error(`Failed to create survivorship rule: ${ruleData.name}`, error);
      }
    }
    
    return createdRules;
  }

  /**
   * Create survivorship reviews for low-confidence field decisions
   */
  private async createSurvivorshipReviews(
    matchGroupId: string, 
    lowConfidenceFields: ConflictResolution[], 
    records: DataRecord[]
  ): Promise<string[]> {
    const reviewIds: string[] = [];
    
    for (const fieldConflict of lowConfidenceFields) {
      // Build field values with record context
      const fieldValues = records.map(record => ({
        recordId: record.id,
        value: record.data && typeof record.data === 'object' ? (record.data as any)[fieldConflict.field] : null,
        sourceSystem: record.sourceSystem,
        qualityScore: record.qualityScore,
        createdAt: record.createdAt
      })).filter(v => v.value != null && v.value !== '');
      
      const reviewData: InsertSurvivorshipReview = {
        matchGroupId,
        fieldName: fieldConflict.field,
        conflictData: {
          fieldValues,
          recordCount: records.length,
          conflictCount: fieldValues.length
        },
        algorithmChoice: {
          winningValue: fieldConflict.winningValue,
          rule: fieldConflict.rule,
          losingValues: fieldConflict.losingValues
        },
        algorithmConfidence: fieldConflict.confidence.toString(),
        status: 'pending_review'
      };
      
      try {
        const review = await storage.createSurvivorshipReview(reviewData);
        reviewIds.push(review.id);
        console.log(`Created survivorship review for field ${fieldConflict.field}: ${review.id}`);
      } catch (error) {
        console.error(`Failed to create survivorship review for field ${fieldConflict.field}:`, error);
      }
    }
    
    return reviewIds;
  }

  /**
   * Check if all survivorship reviews for a match group are complete
   */
  async areAllReviewsComplete(matchGroupId: string): Promise<boolean> {
    const reviews = await storage.getSurvivorshipReviewsByMatchGroup(matchGroupId);
    return reviews.every(review => review.status !== 'pending_review');
  }

  /**
   * Finalize survivorship for a match group after all reviews are complete
   */
  async finalizeSurvivorship(matchGroupId: string): Promise<SurvivorshipResult> {
    console.log(`Finalizing survivorship for match group: ${matchGroupId}`);
    
    // Get match group and verify it's ready for finalization
    const matchGroup = await storage.getMatchGroup(matchGroupId);
    if (!matchGroup) {
      throw new Error(`Match group ${matchGroupId} not found`);
    }

    if (matchGroup.status !== 'pending_review') {
      throw new Error(`Match group ${matchGroupId} is not pending review`);
    }

    // Get all reviews for this match group
    const reviews = await storage.getSurvivorshipReviewsByMatchGroup(matchGroupId);
    if (!this.areAllReviewsComplete(matchGroupId)) {
      throw new Error(`Not all reviews are complete for match group ${matchGroupId}`);
    }

    // Get match group members and records
    const members = await storage.getMatchGroupMembers(matchGroupId);
    const records: DataRecord[] = [];
    for (const member of members) {
      const record = await storage.getDataRecord(member.recordId);
      if (record) {
        records.push(record);
      }
    }

    // Build final merged fields with manual overrides
    const mergedFields: { [key: string]: any } = {};
    const finalDecisions: SurvivorshipDecision[] = [];
    
    // Start with algorithm recommendations then apply manual overrides
    for (const review of reviews) {
      const fieldName = review.fieldName;
      let finalValue: any;
      let strategy: string;
      let reason: string;

      const algorithmChoice = review.algorithmChoice as any;
      
      if (review.status === 'approved') {
        // Use algorithm choice
        finalValue = algorithmChoice.winningValue;
        strategy = 'most_complete'; // Use a valid strategy
        reason = `Algorithm choice approved: ${algorithmChoice.rule}`;
      } else if (review.status === 'overridden' && review.manualChoice) {
        // Use manual override
        finalValue = review.manualChoice;
        strategy = 'manual';
        reason = `Manual override: ${review.reviewComments || 'No comments'}`;
      } else if (review.status === 'rejected') {
        // Field rejected - set to null or empty
        finalValue = null;
        strategy = 'manual'; // Use a valid strategy
        reason = `Field rejected: ${review.reviewComments || 'No comments'}`;
      } else {
        // Default fallback
        finalValue = algorithmChoice.winningValue;
        strategy = 'most_complete'; // Use a valid strategy
        reason = `Fallback to algorithm choice`;
      }

      mergedFields[fieldName] = finalValue;
      finalDecisions.push({
        field: fieldName,
        strategy: strategy as 'most_complete' | 'most_recent' | 'highest_quality' | 'most_frequent' | 'manual',
        winner: finalValue,
        reason
      });
    }

    // Add any fields not in reviews (non-conflicting fields)
    const reviewedFields = new Set(reviews.map(r => r.fieldName));
    const allFields = new Set<string>();
    records.forEach(record => {
      if (record.data && typeof record.data === 'object') {
        Object.keys(record.data).forEach(key => allFields.add(key));
      }
    });

    for (const field of Array.from(allFields)) {
      if (!reviewedFields.has(field)) {
        // Take first non-null value for non-conflicting fields
        const fieldValues = records.map(r => 
          r.data && typeof r.data === 'object' ? (r.data as any)[field] : null
        ).filter(v => v != null && v !== '');
        
        if (fieldValues.length > 0) {
          mergedFields[field] = fieldValues[0];
          finalDecisions.push({
            field,
            strategy: 'most_complete' as 'most_complete',
            winner: fieldValues[0],
            reason: 'Single or non-conflicting value'
          });
        }
      }
    }

    // Create the golden record
    const goldenRecord = await this.createGoldenRecord(
      { mergedFields }, 
      matchGroupId, 
      matchGroup.entityType
    );

    console.log(`Survivorship finalized, golden record created: ${goldenRecord.id}`);

    return {
      goldenRecord,
      mergedFields,
      conflictResolutions: [], // No longer needed after finalization
      survivorshipDecisions: finalDecisions,
      requiresReview: false
    };
  }
}

export const survivorshipEngine = new SurvivorshipEngine();
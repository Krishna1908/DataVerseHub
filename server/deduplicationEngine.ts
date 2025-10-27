import { storage } from "./storage";
import { MatchRule, MatchGroup, MatchGroupMember, InsertMatchGroup, InsertMatchGroupMember } from "@shared/schema";
import { MatchRuleConfig } from "../client/src/types";

export interface DeduplicationResult {
  matchGroups: MatchGroup[];
  totalDuplicates: number;
  confidenceDistribution: { [key: string]: number };
}

export interface SimilarityScore {
  recordId1: string;
  recordId2: string;
  score: number;
  matchedFields: string[];
}

class DeduplicationEngine {
  
  /**
   * Execute deduplication on records for any entity using configured match rules
   * @param entityId - The entity to deduplicate
   * @param logger - Optional logger function
   * @param selectedMatchRuleIds - Optional array of specific match rule IDs to use (if not provided, uses all active rules for entity)
   */
  async executeDeduplication(entityId: string, logger?: (message: string) => void, selectedMatchRuleIds?: string[]): Promise<DeduplicationResult> {
    const log = logger || console.log;
    log(`Starting deduplication for entity: ${entityId}`);
    
    // Get all records for this entity (both existing and newly imported)
    // Using 10,000 limit to balance coverage with O(n²) comparison performance
    const dedupeLimit = 10000;
    const { records, total } = await storage.getDataRecords(entityId, dedupeLimit, 0);
    log(`Found ${records.length} records to deduplicate (existing + newly imported)`);
    
    // Explicit check: if total records exceed our processing limit, abort with clear guidance
    if (total && total > dedupeLimit) {
      const errorMsg = `DEDUPLICATION ABORTED: Dataset contains ${total} records, which exceeds the current limit of ${dedupeLimit}. To process this dataset, you need to either: (1) Delete some old records first, (2) Use REPLACE mode to clear all data before import, or (3) Contact support for batch processing capabilities. Current implementation uses O(n²) comparison which becomes prohibitively slow beyond 10k records.`;
      log(`❌ ${errorMsg}`);
      throw new Error(errorMsg);
    }
    
    // Warning if we're close to the limit
    if (records.length >= dedupeLimit * 0.9) {
      log(`⚠️  WARNING: Record count (${records.length}) is approaching the deduplication limit (${dedupeLimit}). Consider managing dataset size.`);
    }
    
    // Get match rules - either specific selected rules or all rules for entity
    let matchRules: MatchRule[];
    if (selectedMatchRuleIds && selectedMatchRuleIds.length > 0) {
      // Fetch only the selected match rules
      const rulePromises = selectedMatchRuleIds.map(id => storage.getMatchRule(id));
      const fetchedRules = await Promise.all(rulePromises);
      matchRules = fetchedRules.filter(rule => rule !== null) as MatchRule[];
      log(`Using ${matchRules.length} selected match rules from pipeline configuration`);
    } else {
      // Fallback to all active rules for this entity
      matchRules = await storage.getMatchRules(entityId);
      log(`No specific rules selected, using all ${matchRules.length} active rules for entity`);
    }
    
    if (matchRules.length === 0) {
      log("No match rules found, skipping deduplication");
      return {
        matchGroups: [],
        totalDuplicates: 0,
        confidenceDistribution: {}
      };
    }
    
    // Sort rules by ranking (lower ranking number = higher priority, executed first)
    matchRules.sort((a, b) => {
      const rankA = a.ranking || 999;
      const rankB = b.ranking || 999;
      return rankA - rankB;
    });
    log(`Match rules sorted by ranking: ${matchRules.map(r => `${r.name} (rank: ${r.ranking || 'default'})`).join(', ')}`);
    
    const allMatchGroups: MatchGroup[] = [];
    let totalDuplicates = 0;
    const confidenceDistribution: { [key: string]: number } = {};
    
    // Process each match rule
    for (const rule of matchRules) {
      log(`Processing match rule: ${rule.name} with threshold ${rule.threshold}%`);
      const ruleResults = await this.processMatchRule(rule, records, entityId, log);
      allMatchGroups.push(...ruleResults.matchGroups);
      totalDuplicates += ruleResults.duplicates;
      
      // Log individual rule results
      if (ruleResults.matchGroups.length > 0) {
        log(`✓ Rule "${rule.name}" found ${ruleResults.matchGroups.length} match groups with ${ruleResults.duplicates} potential duplicates`);
        ruleResults.matchGroups.forEach(group => {
          const memberCount = Math.round(ruleResults.duplicates / ruleResults.matchGroups.length); // Approximate members per group
          log(`  - Match group ${group.id}: ~${memberCount} records, confidence ${parseFloat(group.confidence).toFixed(1)}%`);
        });
      } else {
        log(`✓ Rule "${rule.name}" found no duplicates`);
      }
    }
    
    log(`Before consolidation: ${allMatchGroups.length} match groups found across all rules`);
    
    // Consolidate duplicate match groups (same records found by multiple rules)
    const consolidatedGroups = await this.consolidateMatchGroups(allMatchGroups, log);
    
    log(`After consolidation: ${consolidatedGroups.length} unique match groups (removed ${allMatchGroups.length - consolidatedGroups.length} duplicates)`);
    
    // Recalculate confidence distribution and count actual duplicates after consolidation
    const finalConfidenceDistribution: { [key: string]: number } = {};
    let uniqueDuplicates = 0;
    
    for (const group of consolidatedGroups) {
      const confidenceRange = this.getConfidenceRange(parseFloat(group.confidence));
      finalConfidenceDistribution[confidenceRange] = (finalConfidenceDistribution[confidenceRange] || 0) + 1;
      
      // Count actual members in this consolidated group
      const members = await storage.getMatchGroupMembers(group.id);
      uniqueDuplicates += members.length;
    }
    
    log(`Deduplication complete: ${consolidatedGroups.length} unique match groups, ${uniqueDuplicates} duplicate records identified`);
    
    return {
      matchGroups: consolidatedGroups,
      totalDuplicates: uniqueDuplicates,
      confidenceDistribution: finalConfidenceDistribution
    };
  }
  
  /**
   * Process a single match rule against records of any entity type
   */
  private async processMatchRule(rule: MatchRule, records: any[], entityId: string, log = console.log): Promise<{ matchGroups: MatchGroup[], duplicates: number }> {
    const matchGroups: MatchGroup[] = [];
    let duplicates = 0;
    const processed = new Set<string>();
    
    const config = typeof rule.matchConfig === 'string' ? JSON.parse(rule.matchConfig) : rule.matchConfig;
    const threshold = parseFloat(rule.threshold);
    
    // Remove individual console.log as it's now logged in main function
    
    // Compare each record with every other record
    for (let i = 0; i < records.length; i++) {
      if (processed.has(records[i].id)) continue;
      
      const similarRecords: { record: any, score: number, matchedFields: string[] }[] = [];
      
      for (let j = i + 1; j < records.length; j++) {
        if (processed.has(records[j].id)) continue;
        
        const similarity = this.calculateSimilarity(records[i], records[j], config);
        
        // Check for data quality issues (conflicting values in critical fields not matched by rule)
        let qualityAdjustedScore = similarity.score;
        if (similarity.score >= 70) {
          const conflicts = this.detectDataConflicts(records[i], records[j], similarity.matchedFields);
          if (conflicts > 0) {
            // Reduce confidence by 15% per conflict
            // 1 conflict (different Phone) → ~80%, 1.5 conflicts (different Phone + missing BloodType) → ~73%
            qualityAdjustedScore = Math.max(70, similarity.score - (conflicts * 15));
          }
        }
        
        // Capture all matches with 50%+ confidence (no auto-reject)
        if (qualityAdjustedScore >= 50) {
          similarRecords.push({ 
            record: records[j], 
            score: qualityAdjustedScore,
            matchedFields: similarity.matchedFields 
          });
        }
      }
      
      // If we found similar records, create a match group
      if (similarRecords.length > 0) {
        const groupRecords = [records[i], ...similarRecords.map(s => s.record)];
        // Calculate average confidence from actual similarity scores (don't inflate with threshold)
        const avgConfidence = similarRecords.reduce((sum, s) => sum + s.score, 0) / similarRecords.length;
        
        // Aggregate all matched fields from similarity calculations (unique fields only)
        const allMatchedFields = new Set<string>();
        similarRecords.forEach(s => s.matchedFields.forEach(field => allMatchedFields.add(field)));
        
        // Get entity type for proper storage
        const entity = await storage.getEntityDefinition(entityId);
        const entityType = entity?.name.toLowerCase().replace(/\s+/g, '') || 'unknown';
        
        // Determine status based on confidence thresholds
        const status = this.getMatchGroupStatus(avgConfidence, rule);
        const autoResolved = status === 'approved'; // Auto-approve high confidence matches
        
        const matchGroup = await storage.createMatchGroup({
          entityType: entityType,
          matchRuleId: rule.id,
          confidence: avgConfidence.toString(),
          matchedFields: Array.from(allMatchedFields),
          status: status,
          autoResolved: autoResolved
        });
        
        // Add all records to the match group
        for (const record of groupRecords) {
          await storage.addMatchGroupMember({
            matchGroupId: matchGroup.id,
            recordId: record.id,
            isGolden: false
          });
          processed.add(record.id);
          duplicates++;
        }
        
        matchGroups.push(matchGroup);
        // Individual match group creation is logged in main function
      }
    }
    
    return { matchGroups, duplicates };
  }
  
  /**
   * Calculate similarity between two records of any entity type
   */
  private calculateSimilarity(record1: any, record2: any, config: any): SimilarityScore {
    const matchedFields: string[] = [];
    let totalScore = 0;
    let totalWeight = 0;
    let penaltyFactor = 1.0;
    
    // Use fields and weights from match rule config
    const ruleFields = config.fields || [];
    const ruleWeights = config.weights || {};
    const algorithm = config.algorithm || 'fuzzy';
    
    let missingFieldCount = 0;
    let totalFieldCount = ruleFields.length;
    
    // Process ALL configured fields (not just fields where both records have values)
    ruleFields.forEach((fieldName: string) => {
      const weight = ruleWeights[fieldName] || (1.0 / ruleFields.length); // Equal weight if not specified
      
      // Get field values from record data (JSON)
      const value1 = record1.data?.[fieldName] || record1[fieldName];
      const value2 = record2.data?.[fieldName] || record2[fieldName];
      
      // Always add this field's weight to totalWeight (penalizes missing/mismatched fields)
      totalWeight += weight;
      
      if (value1 && value2) {
        const fieldScore = this.calculateFieldSimilarity(value1, value2, algorithm);
        totalScore += fieldScore * weight;
        if (fieldScore > 0.5) {
          matchedFields.push(fieldName);
        }
      } else {
        // Missing field in one or both records - score 0 for this field
        // totalScore += 0 * weight (implicitly 0)
      }
    });
    
    // Don't apply penalty factor - let the raw weighted average speak for itself
    const finalScore = totalWeight > 0 ? (totalScore / totalWeight) * 100 : 0;
    
    return {
      recordId1: record1.id,
      recordId2: record2.id,
      score: finalScore,
      matchedFields
    };
  }
  
  /**
   * Detect data conflicts in CRITICAL fields not matched by the current rule
   * Returns count of conflicting critical fields (Phone, BloodType, EmergencyContact)
   * Only penalize when critical fields have different values
   */
  private detectDataConflicts(record1: any, record2: any, matchedFields: string[]): number {
    let conflicts = 0;
    
    // ONLY check critical fields for conflicts
    const criticalFields = ['Phone', 'BloodType', 'EmergencyContact'];
    
    criticalFields.forEach(fieldName => {
      // Skip if this field was already matched by the current rule
      if (matchedFields.includes(fieldName)) return;
      
      // Use strict null checking - don't coerce null/undefined to falsy
      const value1 = record1.data?.[fieldName] ?? record1[fieldName] ?? null;
      const value2 = record2.data?.[fieldName] ?? record2[fieldName] ?? null;
      
      // Skip if both are null/empty - not a conflict
      if (!value1 && !value2) return;
      
      // CONFLICT: Both values exist but differ (e.g., different phone numbers)
      if (value1 && value2) {
        const str1 = value1.toString().toLowerCase().trim();
        const str2 = value2.toString().toLowerCase().trim();
        
        // Only count as conflict if both have meaningful values that differ
        if (str1 && str2 && str1 !== str2) {
          conflicts += 1; // Full conflict for differing critical field
        }
      }
      // QUALITY ISSUE: One value missing (e.g., missing BloodType)
      else if ((value1 && !value2) || (!value1 && value2)) {
        conflicts += 0.5; // Half conflict for missing critical field
      }
    });
    
    return conflicts; // Return actual count
  }
  
  /**
   * Calculate similarity for a specific field
   */
  private calculateFieldSimilarity(value1: string, value2: string, algorithm: string): number {
    if (!value1 || !value2) return 0;
    
    const str1 = value1.toString().toLowerCase().trim();
    const str2 = value2.toString().toLowerCase().trim();
    
    switch (algorithm) {
      case 'exact':
        return str1 === str2 ? 1.0 : 0.0;
        
      case 'fuzzy':
        return this.levenshteinSimilarity(str1, str2);
        
      case 'numeric':
        const num1 = parseFloat(str1);
        const num2 = parseFloat(str2);
        if (isNaN(num1) || isNaN(num2)) return 0;
        const diff = Math.abs(num1 - num2);
        const avg = (num1 + num2) / 2;
        return avg > 0 ? Math.max(0, 1 - (diff / avg)) : 1.0;
        
      default:
        return str1.includes(str2) || str2.includes(str1) ? 0.8 : 0.0;
    }
  }
  
  /**
   * Calculate Levenshtein similarity (0-1 scale)
   */
  private levenshteinSimilarity(str1: string, str2: string): number {
    const matrix = [];
    const len1 = str1.length;
    const len2 = str2.length;
    
    if (len1 === 0) return len2 === 0 ? 1 : 0;
    if (len2 === 0) return 0;
    
    // Initialize matrix
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }
    
    // Calculate distances
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,      // deletion
          matrix[i][j - 1] + 1,      // insertion
          matrix[i - 1][j - 1] + cost // substitution
        );
      }
    }
    
    const distance = matrix[len1][len2];
    const maxLength = Math.max(len1, len2);
    return 1 - (distance / maxLength);
  }
  
  /**
   * Consolidate match groups that contain the same set of records
   * When multiple rules detect the same duplicate pair, keep only one group with the highest confidence
   */
  private async consolidateMatchGroups(matchGroups: MatchGroup[], log = console.log): Promise<MatchGroup[]> {
    if (matchGroups.length === 0) return [];
    
    // Get members for all match groups
    const groupsWithMembers: Array<{ group: MatchGroup, memberIds: string[] }> = [];
    
    for (const group of matchGroups) {
      const members = await storage.getMatchGroupMembers(group.id);
      const memberIds = members.map(m => m.recordId).sort(); // Sort for consistent comparison
      groupsWithMembers.push({ group, memberIds });
    }
    
    // Group by identical member sets
    const memberSetMap = new Map<string, Array<{ group: MatchGroup, memberIds: string[] }>>();
    
    for (const item of groupsWithMembers) {
      const key = item.memberIds.join(','); // Create unique key from sorted member IDs
      if (!memberSetMap.has(key)) {
        memberSetMap.set(key, []);
      }
      memberSetMap.get(key)!.push(item);
    }
    
    // For each unique member set, keep only the group with highest confidence
    const consolidatedGroups: MatchGroup[] = [];
    const groupsToDelete: string[] = [];
    
    const memberSetEntries = Array.from(memberSetMap.entries());
    for (const [memberKey, duplicateGroups] of memberSetEntries) {
      if (duplicateGroups.length === 1) {
        // No duplicates, keep as-is
        consolidatedGroups.push(duplicateGroups[0].group);
      } else {
        // Multiple rules found the same pair - keep the one with highest confidence
        type GroupWithMembers = { group: MatchGroup, memberIds: string[] };
        const sortedByConfidence = duplicateGroups.sort((a: GroupWithMembers, b: GroupWithMembers) => 
          parseFloat(b.group.confidence) - parseFloat(a.group.confidence)
        );
        
        const bestGroup = sortedByConfidence[0].group;
        consolidatedGroups.push(bestGroup);
        
        // Mark others for deletion
        for (let i = 1; i < sortedByConfidence.length; i++) {
          groupsToDelete.push(sortedByConfidence[i].group.id);
        }
        
        const memberCount = duplicateGroups[0].memberIds.length;
        log(`  Consolidated ${duplicateGroups.length} duplicate groups for ${memberCount} records (kept group ${bestGroup.id} with ${parseFloat(bestGroup.confidence).toFixed(1)}% confidence)`);
      }
    }
    
    // Delete duplicate match groups (members will be cascade deleted)
    if (groupsToDelete.length > 0) {
      log(`  Deleting ${groupsToDelete.length} duplicate match groups...`);
      for (const groupId of groupsToDelete) {
        await storage.deleteMatchGroup(groupId);
      }
    }
    
    return consolidatedGroups;
  }
  
  /**
   * Get confidence range label
   */
  private getConfidenceRange(confidence: number): string {
    if (confidence >= 90) return "90-100% (Very High)";
    if (confidence >= 80) return "80-89% (High)";
    if (confidence >= 70) return "70-79% (Medium)";
    if (confidence >= 60) return "60-69% (Low)";
    return "Below 60% (Very Low)";
  }
  
  /**
   * Determine match group status based on confidence thresholds from match rule
   */
  private getMatchGroupStatus(confidence: number, rule: MatchRule): string {
    if (!rule.autoMatchThreshold || !rule.manualReviewThreshold || !rule.autoRejectThreshold) {
      throw new Error(`Match rule ${rule.id} is missing required threshold configuration`);
    }
    
    const autoMatchThreshold = parseFloat(rule.autoMatchThreshold);
    const manualReviewThreshold = parseFloat(rule.manualReviewThreshold);
    const autoRejectThreshold = parseFloat(rule.autoRejectThreshold);
    
    if (confidence >= autoMatchThreshold) return 'approved'; // Auto-match and merge
    if (confidence >= manualReviewThreshold) return 'flagged'; // Manual review
    if (confidence >= autoRejectThreshold) return 'flagged'; // Still flagged but low priority
    return 'rejected'; // Auto-reject below threshold
  }
}

export const deduplicationEngine = new DeduplicationEngine();
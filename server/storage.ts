import {
  users,
  roles,
  userRoles,
  dataDomains,
  entityDefinitions,
  sourceSystems,
  dataRecords,
  dataPipelines,
  pipelineRuns,
  qualityRules,
  matchRules,
  survivorshipRules,
  auditLog,
  rolePermissions,
  products,
  qualityValidationResults,
  matchGroups,
  matchGroupMembers,
  survivorshipReviews,
  notifications,
  lovDefinitions,
  lovValues,
  lovDependencies,
  type User,
  type UpsertUser,
  type Role,
  type InsertRole,
  type LovDefinition,
  type InsertLovDefinition,
  type LovValue,
  type InsertLovValue,
  type LovDependency,
  type InsertLovDependency,
  type DataDomain,
  type InsertDataDomain,
  type EntityDefinition,
  type InsertEntityDefinition,
  type SourceSystem,
  type InsertSourceSystem,
  type DataRecord,
  type InsertDataRecord,
  type DataPipeline,
  type InsertDataPipeline,
  type PipelineRun,
  type QualityRule,
  type InsertQualityRule,
  type MatchRule,
  type InsertMatchRule,
  type SurvivorshipRule,
  type InsertSurvivorshipRule,
  type SurvivorshipReview,
  type InsertSurvivorshipReview,
  type AuditLog,
  type RolePermission,
  type Product,
  type InsertProduct,
  type QualityValidationResult,
  type InsertQualityValidationResult,
  type MatchGroup,
  type InsertMatchGroup,
  type MatchGroupMember,
  type InsertMatchGroupMember,
  type QualityMetrics,
  type FieldMetric,
  type Notification,
  type InsertNotification,
} from "@shared/schema";
import { db, checkDatabaseHealth } from "./db";
import { eq, desc, and, like, count, isNull, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";

export interface IStorage {
  // User operations
  getUser(id: string): Promise<User | undefined>;
  getUsers(): Promise<User[]>;
  getUsersWithRoles(): Promise<(User & { roles: Role[] })[]>;
  createUser(user: Omit<UpsertUser, 'id'>): Promise<User>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Role operations
  getRoles(): Promise<Role[]>;
  getRole(id: string): Promise<Role | undefined>;
  createRole(role: InsertRole): Promise<Role>;
  updateRole(id: string, role: Partial<InsertRole>): Promise<Role>;
  deleteRole(id: string): Promise<void>;
  getUserRoles(userId: string): Promise<Role[]>;
  assignUserRole(userId: string, roleId: string): Promise<void>;
  removeUserRole(userId: string, roleId: string): Promise<void>;
  
  // Data domain operations
  getDataDomains(): Promise<DataDomain[]>;
  getDataDomain(id: string): Promise<DataDomain | undefined>;
  createDataDomain(domain: InsertDataDomain): Promise<DataDomain>;
  updateDataDomain(id: string, domain: Partial<InsertDataDomain>): Promise<DataDomain>;
  deleteDataDomain(id: string): Promise<void>;
  
  // Entity definition operations
  getEntityDefinitions(domainId?: string): Promise<EntityDefinition[]>;
  getEntityDefinition(id: string): Promise<EntityDefinition | undefined>;
  createEntityDefinition(entity: InsertEntityDefinition): Promise<EntityDefinition>;
  updateEntityDefinition(id: string, entity: Partial<InsertEntityDefinition>): Promise<EntityDefinition>;
  deleteEntityDefinition(id: string): Promise<void>;
  
  // Data record operations
  getDataRecords(entityId: string, limit?: number, offset?: number): Promise<{ records: DataRecord[], total: number }>;
  getDataRecordsByDomain(domainId: string, limit?: number, offset?: number): Promise<{ records: DataRecord[], total: number }>;
  getDataRecord(id: string): Promise<DataRecord | undefined>;
  createDataRecord(record: InsertDataRecord): Promise<DataRecord>;
  getTotalRecordCount(): Promise<number>; // Get total count across all entities
  updateDataRecord(id: string, record: Partial<InsertDataRecord>): Promise<DataRecord>;
  deleteDataRecord(id: string): Promise<void>;
  getGoldenRecords(entityId: string): Promise<DataRecord[]>;
  
  // Quality metrics
  calculateQualityMetrics(entityId?: string): Promise<QualityMetrics>;
  
  // Transaction support
  executeInTransaction<T>(callback: () => Promise<T>): Promise<T>;
  
  // Pipeline operations
  getDataPipelines(): Promise<DataPipeline[]>;
  getDataPipeline(id: string): Promise<DataPipeline | undefined>;
  createDataPipeline(pipeline: InsertDataPipeline): Promise<DataPipeline>;
  updateDataPipeline(id: string, pipeline: Partial<InsertDataPipeline>): Promise<DataPipeline>;
  deleteDataPipeline(id: string): Promise<void>;
  getPipelineRuns(pipelineId: string, limit?: number): Promise<PipelineRun[]>;
  createPipelineRun(run: Omit<PipelineRun, 'id'>): Promise<PipelineRun>;
  updatePipelineRun(id: string, run: Partial<PipelineRun>): Promise<PipelineRun>;
  
  // Quality rule operations
  getQualityRules(entityId?: string): Promise<QualityRule[]>;
  getQualityRule(id: string): Promise<QualityRule | undefined>;
  createQualityRule(rule: InsertQualityRule): Promise<QualityRule>;
  updateQualityRule(id: string, rule: Partial<InsertQualityRule>): Promise<QualityRule>;
  deleteQualityRule(id: string): Promise<void>;
  
  // Match rule operations
  getMatchRules(entityId?: string): Promise<MatchRule[]>;
  getMatchRule(id: string): Promise<MatchRule | undefined>;
  createMatchRule(rule: InsertMatchRule): Promise<MatchRule>;
  updateMatchRule(id: string, rule: Partial<InsertMatchRule>): Promise<MatchRule>;
  deleteMatchRule(id: string): Promise<void>;
  
  // Survivorship rule operations
  getSurvivorshipRules(entityId?: string): Promise<SurvivorshipRule[]>;
  getSurvivorshipRule(id: string): Promise<SurvivorshipRule | undefined>;
  createSurvivorshipRule(rule: InsertSurvivorshipRule): Promise<SurvivorshipRule>;
  updateSurvivorshipRule(id: string, rule: Partial<InsertSurvivorshipRule>): Promise<SurvivorshipRule>;
  deleteSurvivorshipRule(id: string): Promise<void>;
  
  // Audit operations
  getAuditLogs(recordId?: string, limit?: number, offset?: number): Promise<{ logs: AuditLog[], total: number }>;
  createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog>;
  
  // Permission operations
  getRolePermissions(roleId: string): Promise<RolePermission[]>;
  setRolePermission(permission: Omit<RolePermission, 'id' | 'createdAt'>): Promise<RolePermission>;
  removeRolePermission(id: string): Promise<void>;
  checkUserPermission(userId: string, resourceType: string, resourceId: string | null, permission: string): Promise<boolean>;

  // Product operations
  getProducts(limit?: number, offset?: number): Promise<{ products: Product[], total: number }>;
  getProduct(id: string): Promise<Product | undefined>;
  getProductByProductId(productId: string): Promise<Product | undefined>;
  getProductBySku(sku: string): Promise<Product | undefined>;
  createProduct(product: InsertProduct): Promise<Product>;
  updateProduct(id: string, product: Partial<InsertProduct>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
  bulkCreateProducts(products: InsertProduct[]): Promise<Product[]>;
  
  // Quality validation operations
  getQualityValidationResults(recordId?: string, entityType?: string): Promise<QualityValidationResult[]>;
  createQualityValidationResult(result: InsertQualityValidationResult): Promise<QualityValidationResult>;
  bulkCreateQualityValidationResults(results: InsertQualityValidationResult[]): Promise<QualityValidationResult[]>;
  deleteQualityValidationResults(recordId: string, entityType: string): Promise<void>;
  
  // Match group operations
  getMatchGroups(entityType?: string, status?: string): Promise<MatchGroup[]>;
  getMatchGroup(id: string): Promise<MatchGroup | undefined>;
  createMatchGroup(group: InsertMatchGroup): Promise<MatchGroup>;
  updateMatchGroup(id: string, group: Partial<InsertMatchGroup>): Promise<MatchGroup>;
  deleteMatchGroup(id: string): Promise<void>;
  
  // Match group member operations
  getMatchGroupMembers(matchGroupId: string): Promise<MatchGroupMember[]>;
  addMatchGroupMember(member: InsertMatchGroupMember): Promise<MatchGroupMember>;
  removeMatchGroupMember(id: string): Promise<void>;
  
  // Notification operations
  getNotifications(userId: string, limit?: number): Promise<Notification[]>;
  getUnreadNotificationCount(userId: string): Promise<number>;
  createNotification(notification: InsertNotification): Promise<Notification>;
  markNotificationRead(id: string, userId: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;
  
  // Rule testing operations
  getLatestRecordsForTesting(entityId: string, limit?: number): Promise<DataRecord[]>;
  validateRecordsAgainstRule(records: DataRecord[], ruleConfig: any): Promise<any[]>;
  
  // LOV (List of Values) operations
  getLovDefinitions(category?: string): Promise<LovDefinition[]>;
  getLovDefinition(id: string): Promise<LovDefinition | undefined>;
  getLovDefinitionByName(name: string): Promise<LovDefinition | undefined>;
  createLovDefinition(lov: InsertLovDefinition): Promise<LovDefinition>;
  updateLovDefinition(id: string, lov: Partial<InsertLovDefinition>): Promise<LovDefinition>;
  deleteLovDefinition(id: string): Promise<void>;
  
  // LOV values operations
  getAllLovValues(): Promise<LovValue[]>;
  getLovValues(lovId: string, parentValueId?: string | null): Promise<LovValue[]>;
  getLovValue(id: string): Promise<LovValue | undefined>;
  createLovValue(value: InsertLovValue): Promise<LovValue>;
  updateLovValue(id: string, value: Partial<InsertLovValue>): Promise<LovValue>;
  deleteLovValue(id: string): Promise<void>;
  bulkCreateLovValues(values: InsertLovValue[]): Promise<LovValue[]>;
  
  // LOV dependency operations
  getLovDependencies(parentLovId?: string): Promise<LovDependency[]>;
  getLovDependency(id: string): Promise<LovDependency | undefined>;
  createLovDependency(dependency: InsertLovDependency): Promise<LovDependency>;
  deleteLovDependency(id: string): Promise<void>;
  getChildLovs(parentLovId: string): Promise<LovDefinition[]>;
  
  // Source System operations
  getSourceSystems(): Promise<SourceSystem[]>;
  getSourceSystem(id: string): Promise<SourceSystem | undefined>;
  getSourceSystemByName(name: string): Promise<SourceSystem | undefined>;
  createSourceSystem(sourceSystem: InsertSourceSystem): Promise<SourceSystem>;
  updateSourceSystem(id: string, sourceSystem: Partial<InsertSourceSystem>): Promise<SourceSystem>;
  deleteSourceSystem(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUsersWithRoles(): Promise<(User & { roles: Role[] })[]> {
    // Get all users first
    const allUsers = await this.getUsers();
    
    // Get all user-role assignments with role details
    const userRoleData = await db
      .select({
        userId: userRoles.userId,
        role: roles,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .orderBy(roles.name);
    
    // Group roles by user ID
    const rolesByUserId = userRoleData.reduce((acc, ur) => {
      if (!acc[ur.userId]) {
        acc[ur.userId] = [];
      }
      acc[ur.userId].push(ur.role);
      return acc;
    }, {} as Record<string, Role[]>);
    
    // Combine users with their roles
    return allUsers.map(user => ({
      ...user,
      roles: rolesByUserId[user.id] || [],
    }));
  }

  async createUser(userData: Omit<UpsertUser, 'id'>): Promise<User> {
    const [user] = await db.insert(users).values(userData).returning();
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Role operations
  async getRoles(): Promise<Role[]> {
    return await db.select().from(roles).orderBy(roles.name);
  }

  async getRole(id: string): Promise<Role | undefined> {
    const [role] = await db.select().from(roles).where(eq(roles.id, id));
    return role;
  }

  async createRole(role: InsertRole): Promise<Role> {
    const [newRole] = await db.insert(roles).values(role).returning();
    return newRole;
  }

  async updateRole(id: string, role: Partial<InsertRole>): Promise<Role> {
    const [updatedRole] = await db
      .update(roles)
      .set({ ...role, updatedAt: new Date() })
      .where(eq(roles.id, id))
      .returning();
    return updatedRole;
  }

  async deleteRole(id: string): Promise<void> {
    await db.delete(roles).where(eq(roles.id, id));
  }

  async getUserRoles(userId: string): Promise<Role[]> {
    const userRolesData = await db
      .select({ role: roles })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, userId));
    
    return userRolesData.map(ur => ur.role);
  }

  async assignUserRole(userId: string, roleId: string): Promise<void> {
    // First validate that the role exists
    const role = await this.getRole(roleId);
    if (!role) {
      throw new Error(`Role with ID ${roleId} does not exist`);
    }

    // Check if the user-role assignment already exists (for idempotency)
    const existingAssignment = await db
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)))
      .limit(1);
    
    // Only insert if not already assigned
    if (existingAssignment.length === 0) {
      await db.insert(userRoles).values({ userId, roleId });
    }
  }

  async removeUserRole(userId: string, roleId: string): Promise<void> {
    await db.delete(userRoles).where(
      and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId))
    );
  }

  // Data domain operations
  async getDataDomains(): Promise<DataDomain[]> {
    return await db.select().from(dataDomains).orderBy(dataDomains.name);
  }

  async getDataDomain(id: string): Promise<DataDomain | undefined> {
    const [domain] = await db.select().from(dataDomains).where(eq(dataDomains.id, id));
    return domain;
  }

  async createDataDomain(domain: InsertDataDomain): Promise<DataDomain> {
    const [newDomain] = await db.insert(dataDomains).values(domain).returning();
    return newDomain;
  }

  async updateDataDomain(id: string, domain: Partial<InsertDataDomain>): Promise<DataDomain> {
    const [updatedDomain] = await db
      .update(dataDomains)
      .set({ ...domain, updatedAt: new Date() })
      .where(eq(dataDomains.id, id))
      .returning();
    return updatedDomain;
  }

  async deleteDataDomain(id: string): Promise<void> {
    await db.delete(dataDomains).where(eq(dataDomains.id, id));
  }

  // Entity definition operations
  async getEntityDefinitions(domainId?: string): Promise<EntityDefinition[]> {
    const query = db.select().from(entityDefinitions);
    if (domainId) {
      return await query.where(eq(entityDefinitions.domainId, domainId)).orderBy(entityDefinitions.name);
    }
    return await query.orderBy(entityDefinitions.name);
  }

  async getEntityDefinition(id: string): Promise<EntityDefinition | undefined> {
    const [entity] = await db.select().from(entityDefinitions).where(eq(entityDefinitions.id, id));
    return entity;
  }

  async createEntityDefinition(entity: InsertEntityDefinition): Promise<EntityDefinition> {
    const [newEntity] = await db.insert(entityDefinitions).values(entity).returning();
    return newEntity;
  }

  async updateEntityDefinition(id: string, entity: Partial<InsertEntityDefinition>): Promise<EntityDefinition> {
    const [updatedEntity] = await db
      .update(entityDefinitions)
      .set({ ...entity, updatedAt: new Date() })
      .where(eq(entityDefinitions.id, id))
      .returning();
    return updatedEntity;
  }

  async deleteEntityDefinition(id: string): Promise<void> {
    await db.delete(entityDefinitions).where(eq(entityDefinitions.id, id));
  }

  // Data record operations
  async getDataRecords(entityId: string, limit = 50, offset = 0): Promise<{ records: DataRecord[], total: number }> {
    const [records, totalResult] = await Promise.all([
      db.select().from(dataRecords)
        .where(eq(dataRecords.entityId, entityId))
        .limit(limit)
        .offset(offset)
        .orderBy(desc(dataRecords.updatedAt)),
      db.select({ count: count() }).from(dataRecords).where(eq(dataRecords.entityId, entityId))
    ]);
    
    return { records, total: totalResult[0].count };
  }

  async getDataRecordsByDomain(domainId: string, limit = 50, offset = 0): Promise<{ records: DataRecord[], total: number }> {
    // First get all entities in this domain
    const entities = await db.select().from(entityDefinitions).where(eq(entityDefinitions.domainId, domainId));
    const entityIds = entities.map(e => e.id);
    
    if (entityIds.length === 0) {
      return { records: [], total: 0 };
    }
    
    // Then get all records from those entities using inArray for OR logic
    const [records, totalResult] = await Promise.all([
      db.select().from(dataRecords)
        .where(inArray(dataRecords.entityId, entityIds))
        .limit(limit)
        .offset(offset)
        .orderBy(desc(dataRecords.updatedAt)),
      db.select({ count: count() }).from(dataRecords)
        .where(inArray(dataRecords.entityId, entityIds))
    ]);
    
    return { records, total: totalResult[0].count };
  }

  async getDataRecord(id: string): Promise<DataRecord | undefined> {
    const [record] = await db.select().from(dataRecords).where(eq(dataRecords.id, id));
    return record;
  }

  async createDataRecord(record: InsertDataRecord): Promise<DataRecord> {
    const [newRecord] = await db.insert(dataRecords).values(record).returning();
    return newRecord;
  }

  async updateDataRecord(id: string, record: Partial<InsertDataRecord>): Promise<DataRecord> {
    const [updatedRecord] = await db
      .update(dataRecords)
      .set({ ...record, updatedAt: new Date() })
      .where(eq(dataRecords.id, id))
      .returning();
    return updatedRecord;
  }

  async deleteDataRecord(id: string): Promise<void> {
    await db.delete(dataRecords).where(eq(dataRecords.id, id));
  }

  async getGoldenRecords(entityId: string): Promise<any[]> {
    const goldenRecords = await db.select({
      id: dataRecords.id,
      entityId: dataRecords.entityId,
      entityName: entityDefinitions.name,
      data: dataRecords.data,
      sourceSystem: dataRecords.sourceSystem,
      sourceId: dataRecords.sourceId,
      isGolden: dataRecords.isGolden,
      qualityScore: dataRecords.qualityScore,
      createdAt: dataRecords.createdAt,
      updatedAt: dataRecords.updatedAt,
      createdBy: dataRecords.createdBy,
    })
      .from(dataRecords)
      .leftJoin(entityDefinitions, eq(dataRecords.entityId, entityDefinitions.id))
      .where(and(eq(dataRecords.entityId, entityId), eq(dataRecords.isGolden, true)))
      .orderBy(desc(dataRecords.qualityScore));

    // For each golden record, get source records count and confidence score
    const enhancedRecords = await Promise.all(goldenRecords.map(async (record) => {
      // Count source records from matchGroupMembers where this record is the golden one
      const matchGroupMembersForRecord = await db.select({
        matchGroupId: matchGroupMembers.matchGroupId,
      })
        .from(matchGroupMembers)
        .where(and(
          eq(matchGroupMembers.recordId, record.id),
          eq(matchGroupMembers.isGolden, true)
        ))
        .limit(1);

      let sourceRecordsCount = 0;
      let confidenceScore = null;

      if (matchGroupMembersForRecord.length > 0) {
        const matchGroupId = matchGroupMembersForRecord[0].matchGroupId;
        
        // Get all members in this match group
        const allMembers = await db.select({ count: count() })
          .from(matchGroupMembers)
          .where(eq(matchGroupMembers.matchGroupId, matchGroupId));
        
        sourceRecordsCount = allMembers[0]?.count || 0;

        // Get confidence score from match group
        const [matchGroup] = await db.select({
          confidence: matchGroups.confidence
        })
          .from(matchGroups)
          .where(eq(matchGroups.id, matchGroupId));
        
        confidenceScore = matchGroup?.confidence || null;
      }

      return {
        ...record,
        sourceRecordsCount,
        confidenceScore,
      };
    }));

    return enhancedRecords;
  }

  async getTotalRecordCount(): Promise<number> {
    const result = await db.select({ count: count() }).from(dataRecords);
    return result[0].count;
  }

  // Pipeline operations
  async getDataPipelines(): Promise<DataPipeline[]> {
    return await db.select().from(dataPipelines).orderBy(dataPipelines.name);
  }

  async getDataPipeline(id: string): Promise<DataPipeline | undefined> {
    const [pipeline] = await db.select().from(dataPipelines).where(eq(dataPipelines.id, id));
    return pipeline;
  }

  async createDataPipeline(pipeline: InsertDataPipeline): Promise<DataPipeline> {
    const [newPipeline] = await db.insert(dataPipelines).values(pipeline).returning();
    return newPipeline;
  }

  async getPipelineByName(name: string): Promise<DataPipeline | undefined> {
    const [pipeline] = await db.select().from(dataPipelines).where(eq(dataPipelines.name, name)).limit(1);
    return pipeline;
  }

  async updateDataPipeline(id: string, pipeline: Partial<InsertDataPipeline>): Promise<DataPipeline> {
    const [updatedPipeline] = await db
      .update(dataPipelines)
      .set({ ...pipeline, updatedAt: new Date() })
      .where(eq(dataPipelines.id, id))
      .returning();
    return updatedPipeline;
  }

  async deleteDataPipeline(id: string): Promise<void> {
    await db.delete(dataPipelines).where(eq(dataPipelines.id, id));
  }

  async getPipelineRuns(pipelineId: string, limit = 20): Promise<PipelineRun[]> {
    return await db.select().from(pipelineRuns)
      .where(eq(pipelineRuns.pipelineId, pipelineId))
      .orderBy(desc(pipelineRuns.startTime))
      .limit(limit);
  }

  async getAllPipelineRuns(limit = 50): Promise<PipelineRun[]> {
    return await db.select().from(pipelineRuns)
      .orderBy(desc(pipelineRuns.startTime))
      .limit(limit);
  }

  async createPipelineRun(run: Omit<PipelineRun, 'id'>): Promise<PipelineRun> {
    const [newRun] = await db.insert(pipelineRuns).values(run).returning();
    return newRun;
  }

  async updatePipelineRun(id: string, run: Partial<PipelineRun>): Promise<PipelineRun> {
    const [updatedRun] = await db
      .update(pipelineRuns)
      .set(run)
      .where(eq(pipelineRuns.id, id))
      .returning();
    return updatedRun;
  }

  // Quality rule operations
  async getQualityRules(entityId?: string): Promise<QualityRule[]> {
    const query = db.select().from(qualityRules);
    if (entityId) {
      return await query.where(eq(qualityRules.entityId, entityId)).orderBy(qualityRules.name);
    }
    return await query.orderBy(qualityRules.name);
  }

  async getQualityRule(id: string): Promise<QualityRule | undefined> {
    const [rule] = await db.select().from(qualityRules).where(eq(qualityRules.id, id));
    return rule;
  }

  async createQualityRule(rule: InsertQualityRule): Promise<QualityRule> {
    const [newRule] = await db.insert(qualityRules).values(rule).returning();
    return newRule;
  }

  async getQualityRuleByNameAndEntity(name: string, entityId: string): Promise<QualityRule | undefined> {
    const [rule] = await db.select().from(qualityRules)
      .where(and(eq(qualityRules.name, name), eq(qualityRules.entityId, entityId)))
      .limit(1);
    return rule;
  }

  async updateQualityRule(id: string, rule: Partial<InsertQualityRule>): Promise<QualityRule> {
    const [updatedRule] = await db
      .update(qualityRules)
      .set({ ...rule, updatedAt: new Date() })
      .where(eq(qualityRules.id, id))
      .returning();
    return updatedRule;
  }

  async deleteQualityRule(id: string): Promise<void> {
    await db.delete(qualityRules).where(eq(qualityRules.id, id));
  }

  // Match rule operations
  async getMatchRules(entityId?: string): Promise<MatchRule[]> {
    const query = db.select().from(matchRules);
    if (entityId) {
      return await query.where(eq(matchRules.entityId, entityId)).orderBy(matchRules.name);
    }
    return await query.orderBy(matchRules.name);
  }

  async getMatchRule(id: string): Promise<MatchRule | undefined> {
    const [rule] = await db.select().from(matchRules).where(eq(matchRules.id, id));
    return rule;
  }

  async createMatchRule(rule: InsertMatchRule): Promise<MatchRule> {
    const [newRule] = await db.insert(matchRules).values(rule).returning();
    return newRule;
  }

  async updateMatchRule(id: string, rule: Partial<InsertMatchRule>): Promise<MatchRule> {
    const [updatedRule] = await db
      .update(matchRules)
      .set({ ...rule, updatedAt: new Date() })
      .where(eq(matchRules.id, id))
      .returning();
    return updatedRule;
  }

  async deleteMatchRule(id: string): Promise<void> {
    await db.delete(matchRules).where(eq(matchRules.id, id));
  }

  // Survivorship rule operations
  async getSurvivorshipRules(entityId?: string): Promise<SurvivorshipRule[]> {
    const query = db.select().from(survivorshipRules);
    if (entityId) {
      return await query.where(eq(survivorshipRules.entityId, entityId)).orderBy(survivorshipRules.priority);
    }
    return await query.orderBy(survivorshipRules.priority);
  }

  async getSurvivorshipRule(id: string): Promise<SurvivorshipRule | undefined> {
    const [rule] = await db.select().from(survivorshipRules).where(eq(survivorshipRules.id, id));
    return rule;
  }

  async createSurvivorshipRule(rule: InsertSurvivorshipRule): Promise<SurvivorshipRule> {
    const [newRule] = await db.insert(survivorshipRules).values(rule).returning();
    return newRule;
  }

  async getSurvivorshipRuleByNameAndEntity(name: string, entityId: string): Promise<SurvivorshipRule | undefined> {
    const [rule] = await db.select().from(survivorshipRules)
      .where(and(eq(survivorshipRules.name, name), eq(survivorshipRules.entityId, entityId)))
      .limit(1);
    return rule;
  }

  async updateSurvivorshipRule(id: string, rule: Partial<InsertSurvivorshipRule>): Promise<SurvivorshipRule> {
    const [updatedRule] = await db
      .update(survivorshipRules)
      .set({ ...rule, updatedAt: new Date() })
      .where(eq(survivorshipRules.id, id))
      .returning();
    return updatedRule;
  }

  async deleteSurvivorshipRule(id: string): Promise<void> {
    await db.delete(survivorshipRules).where(eq(survivorshipRules.id, id));
  }

  // Survivorship review operations
  async getSurvivorshipReviews(status?: string): Promise<SurvivorshipReview[]> {
    if (status) {
      return await db.select().from(survivorshipReviews).where(eq(survivorshipReviews.status, status));
    }
    return await db.select().from(survivorshipReviews).orderBy(desc(survivorshipReviews.createdAt));
  }

  async getSurvivorshipReview(id: string): Promise<SurvivorshipReview | undefined> {
    const [review] = await db.select().from(survivorshipReviews).where(eq(survivorshipReviews.id, id));
    return review;
  }

  async getSurvivorshipReviewsByMatchGroup(matchGroupId: string): Promise<SurvivorshipReview[]> {
    return await db.select().from(survivorshipReviews).where(eq(survivorshipReviews.matchGroupId, matchGroupId));
  }

  async createSurvivorshipReview(review: InsertSurvivorshipReview): Promise<SurvivorshipReview> {
    const [newReview] = await db.insert(survivorshipReviews).values(review).returning();
    return newReview;
  }

  async updateSurvivorshipReview(id: string, review: Partial<InsertSurvivorshipReview>): Promise<SurvivorshipReview> {
    const [updatedReview] = await db
      .update(survivorshipReviews)
      .set(review)
      .where(eq(survivorshipReviews.id, id))
      .returning();
    return updatedReview;
  }

  async deleteSurvivorshipReview(id: string): Promise<void> {
    await db.delete(survivorshipReviews).where(eq(survivorshipReviews.id, id));
  }

  // Audit operations
  async getAuditLogs(recordId?: string, limit = 50, offset = 0): Promise<{ logs: AuditLog[], total: number }> {
    const baseQuery = db.select().from(auditLog);
    const countQuery = db.select({ count: count() }).from(auditLog);
    
    if (recordId) {
      const [logs, totalResult] = await Promise.all([
        baseQuery.where(eq(auditLog.recordId, recordId))
          .orderBy(desc(auditLog.timestamp))
          .limit(limit)
          .offset(offset),
        countQuery.where(eq(auditLog.recordId, recordId))
      ]);
      return { logs, total: totalResult[0].count };
    }
    
    const [logs, totalResult] = await Promise.all([
      baseQuery.orderBy(desc(auditLog.timestamp)).limit(limit).offset(offset),
      countQuery
    ]);
    
    return { logs, total: totalResult[0].count };
  }

  async createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog> {
    const [newLog] = await db.insert(auditLog).values(log).returning();
    return newLog;
  }

  // Permission operations
  async getRolePermissions(roleId: string): Promise<RolePermission[]> {
    return await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, roleId));
  }

  async setRolePermission(permission: Omit<RolePermission, 'id' | 'createdAt'>): Promise<RolePermission> {
    const [newPermission] = await db.insert(rolePermissions).values(permission).returning();
    return newPermission;
  }

  async removeRolePermission(id: string): Promise<void> {
    await db.delete(rolePermissions).where(eq(rolePermissions.id, id));
  }

  async checkUserPermission(userId: string, resourceType: string, resourceId: string | null, permission: string): Promise<boolean> {
    const userRolesData = await db
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    
    if (userRolesData.length === 0) return false;
    
    const roleIds = userRolesData.map(ur => ur.roleId);
    
    // Check for specific permission on the resource
    const whereConditions = [
      eq(rolePermissions.resourceType, resourceType),
      eq(rolePermissions.permission, permission as any)
    ];
    
    if (resourceId) {
      whereConditions.push(eq(rolePermissions.resourceId, resourceId));
    } else {
      whereConditions.push(isNull(rolePermissions.resourceId));
    }
    
    const permissions = await db
      .select()
      .from(rolePermissions)
      .where(and(...whereConditions));
    
    return permissions.some(p => roleIds.includes(p.roleId));
  }

  // Product operations
  async getProducts(limit = 50, offset = 0): Promise<{ products: Product[], total: number }> {
    const [productList, totalResult] = await Promise.all([
      db.select().from(products).orderBy(desc(products.createdAt)).limit(limit).offset(offset),
      db.select({ count: count() }).from(products)
    ]);
    
    return { products: productList, total: totalResult[0].count };
  }

  async getProduct(id: string): Promise<Product | undefined> {
    const product = await db.select().from(products).where(eq(products.id, id)).limit(1);
    return product[0];
  }

  async getProductByProductId(productId: string): Promise<Product | undefined> {
    const product = await db.select().from(products).where(eq(products.productId, productId)).limit(1);
    return product[0];
  }

  async getProductBySku(sku: string): Promise<Product | undefined> {
    const product = await db.select().from(products).where(eq(products.sku, sku)).limit(1);
    return product[0];
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const [newProduct] = await db.insert(products).values(product).returning();
    return newProduct;
  }

  async updateProduct(id: string, product: Partial<InsertProduct>): Promise<Product> {
    const [updatedProduct] = await db
      .update(products)
      .set({ ...product, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    return updatedProduct;
  }

  async deleteProduct(id: string): Promise<void> {
    await db.delete(products).where(eq(products.id, id));
  }

  async bulkCreateProducts(productList: InsertProduct[]): Promise<Product[]> {
    if (productList.length === 0) return [];
    const newProducts = await db.insert(products).values(productList).returning();
    return newProducts;
  }

  // Quality validation operations
  async getQualityValidationResults(recordId?: string, entityType?: string): Promise<QualityValidationResult[]> {
    const conditions = [];
    if (recordId) {
      conditions.push(eq(qualityValidationResults.recordId, recordId));
    }
    if (entityType) {
      conditions.push(eq(qualityValidationResults.entityType, entityType));
    }
    
    if (conditions.length > 0) {
      return await db.select().from(qualityValidationResults)
        .where(and(...conditions))
        .orderBy(desc(qualityValidationResults.createdAt));
    } else {
      return await db.select().from(qualityValidationResults)
        .orderBy(desc(qualityValidationResults.createdAt));
    }
  }

  async createQualityValidationResult(result: InsertQualityValidationResult): Promise<QualityValidationResult> {
    const [newResult] = await db.insert(qualityValidationResults).values(result).returning();
    return newResult;
  }

  async bulkCreateQualityValidationResults(results: InsertQualityValidationResult[]): Promise<QualityValidationResult[]> {
    if (results.length === 0) return [];
    const newResults = await db.insert(qualityValidationResults).values(results).returning();
    return newResults;
  }

  async deleteQualityValidationResults(recordId: string, entityType: string): Promise<void> {
    await db.delete(qualityValidationResults)
      .where(and(
        eq(qualityValidationResults.recordId, recordId),
        eq(qualityValidationResults.entityType, entityType)
      ));
  }

  // Match group operations
  async getMatchGroups(entityType?: string, status?: string): Promise<MatchGroup[]> {
    const conditions = [];
    if (entityType) {
      conditions.push(eq(matchGroups.entityType, entityType));
    }
    if (status) {
      conditions.push(eq(matchGroups.status, status));
    }
    
    if (conditions.length > 0) {
      return await db.select().from(matchGroups)
        .where(and(...conditions))
        .orderBy(desc(matchGroups.createdAt));
    } else {
      return await db.select().from(matchGroups)
        .orderBy(desc(matchGroups.createdAt));
    }
  }

  async getMatchGroup(id: string): Promise<MatchGroup | undefined> {
    const group = await db.select().from(matchGroups).where(eq(matchGroups.id, id)).limit(1);
    return group[0];
  }

  async createMatchGroup(group: InsertMatchGroup): Promise<MatchGroup> {
    const [newGroup] = await db.insert(matchGroups).values(group).returning();
    return newGroup;
  }

  async updateMatchGroup(id: string, group: Partial<InsertMatchGroup>): Promise<MatchGroup> {
    const [updatedGroup] = await db
      .update(matchGroups)
      .set(group)
      .where(eq(matchGroups.id, id))
      .returning();
    return updatedGroup;
  }

  async deleteMatchGroup(id: string): Promise<void> {
    await db.delete(matchGroups).where(eq(matchGroups.id, id));
  }

  // Match group member operations
  async getMatchGroupMembers(matchGroupId: string): Promise<MatchGroupMember[]> {
    return await db.select().from(matchGroupMembers)
      .where(eq(matchGroupMembers.matchGroupId, matchGroupId))
      .orderBy(desc(matchGroupMembers.createdAt));
  }

  async addMatchGroupMember(member: InsertMatchGroupMember): Promise<MatchGroupMember> {
    const [newMember] = await db.insert(matchGroupMembers).values(member).returning();
    return newMember;
  }

  async removeMatchGroupMember(id: string): Promise<void> {
    await db.delete(matchGroupMembers).where(eq(matchGroupMembers.id, id));
  }

  // Quality metrics calculation
  async calculateQualityMetrics(entityId?: string): Promise<QualityMetrics> {
    try {
      // Get all records for the entity or all entities
      let records: DataRecord[];
      
      if (entityId) {
        const result = await this.getDataRecords(entityId, 10000, 0); // Get large batch
        records = result.records;
      } else {
        // Get all records from all entities - for now focus on Products
        const { products: allProducts } = await this.getProducts();
        records = allProducts.map(product => ({
          id: product.id,
          entityId: "product-entity",
          data: {
            productId: product.productId,
            sku: product.sku,
            name: product.name,
            price: product.price,
            category: product.category,
            launchDate: product.launchDate,
            availability: product.availability,
            description: product.description
          },
          sourceSystem: product.sourceSystem,
          sourceId: product.sourceId,
          isGolden: product.isGolden,
          qualityScore: product.qualityScore,
          createdAt: product.createdAt,
          updatedAt: product.updatedAt,
          createdBy: product.createdBy
        } as DataRecord));
      }

      if (records.length === 0) {
        return {
          completeness: [],
          consistency: [],
          uniqueness: [],
          overallQualityScore: 0,
          overallStatus: "poor",
          totalRecords: 0
        };
      }

      // Extract all field names from the records
      const allFields = new Set<string>();
      records.forEach(record => {
        if (record.data && typeof record.data === 'object') {
          Object.keys(record.data).forEach(field => allFields.add(field));
        }
      });

      const fieldList = Array.from(allFields);
      const totalRecords = records.length;

      // Calculate completeness metrics
      const completeness: FieldMetric[] = fieldList.map(field => {
        let validCount = 0;
        records.forEach(record => {
          const value = record.data && typeof record.data === 'object' ? (record.data as any)[field] : undefined;
          if (value !== null && value !== undefined && value !== '') {
            validCount++;
          }
        });
        
        const score = totalRecords > 0 ? Math.round((validCount / totalRecords) * 100) : 0;
        return {
          field,
          score,
          status: this.getMetricStatus(score),
          totalRecords,
          validRecords: validCount
        };
      });

      // Calculate consistency metrics (based on validation results)
      const validationResults = await this.getQualityValidationResults();
      const consistencyMap = new Map<string, { passed: number; total: number }>();
      
      validationResults.forEach(result => {
        if (result.fieldName) {
          const existing = consistencyMap.get(result.fieldName) || { passed: 0, total: 0 };
          existing.total++;
          if (result.passed) existing.passed++;
          consistencyMap.set(result.fieldName, existing);
        }
      });

      const consistency: FieldMetric[] = fieldList.map(field => {
        const validation = consistencyMap.get(field);
        let score = 100; // Default to 100% if no validation rules
        let validRecords = totalRecords;
        
        if (validation && validation.total > 0) {
          score = Math.round((validation.passed / validation.total) * 100);
          validRecords = validation.passed;
        }
        
        return {
          field,
          score,
          status: this.getMetricStatus(score),
          totalRecords: validation?.total || totalRecords,
          validRecords
        };
      });

      // Calculate uniqueness metrics
      const uniqueness: FieldMetric[] = fieldList.map(field => {
        const allValues = records.map(record => 
          record.data && typeof record.data === 'object' ? (record.data as any)[field] : undefined
        ).filter(v => v !== null && v !== undefined && v !== '');
        const uniqueValues = new Set(allValues);
        
        let score = 100;
        if (allValues.length > 0) {
          score = Math.round((uniqueValues.size / allValues.length) * 100);
        }
        
        return {
          field,
          score,
          status: this.getMetricStatus(score),
          totalRecords: allValues.length,
          validRecords: uniqueValues.size
        };
      });

      // Calculate overall quality score
      const allScores = [...completeness, ...consistency, ...uniqueness].map(m => m.score);
      const overallQualityScore = allScores.length > 0 ? Math.round(allScores.reduce((sum, score) => sum + score, 0) / allScores.length) : 0;

      return {
        completeness,
        consistency, 
        uniqueness,
        overallQualityScore,
        overallStatus: this.getMetricStatus(overallQualityScore),
        totalRecords
      };
    } catch (error) {
      console.error('Error calculating quality metrics:', error);
      return {
        completeness: [],
        consistency: [],
        uniqueness: [],
        overallQualityScore: 0,
        overallStatus: "poor",
        totalRecords: 0
      };
    }
  }

  private getMetricStatus(score: number): "excellent" | "good" | "warning" | "poor" {
    if (score >= 95) return "excellent";
    if (score >= 85) return "good"; 
    if (score >= 70) return "warning";
    return "poor";
  }

  // Execute operations in a database transaction
  async executeInTransaction<T>(callback: (storage: IStorage) => Promise<T>): Promise<T> {
    return await db.transaction(async (tx) => {
      // Create a transaction storage wrapper that uses the transaction context
      const transactionStorage: IStorage = {
        ...this,
        // Override all database operations to use the transaction context
        createDataRecord: async (record) => {
          const [newRecord] = await tx.insert(dataRecords).values(record).returning();
          return newRecord;
        },
        updateDataRecord: async (id, record) => {
          const [updatedRecord] = await tx.update(dataRecords)
            .set({ ...record, updatedAt: new Date() })
            .where(eq(dataRecords.id, id))
            .returning();
          return updatedRecord;
        },
        updateMatchGroup: async (id, matchGroup) => {
          const [updatedGroup] = await tx.update(matchGroups)
            .set({ ...matchGroup })
            .where(eq(matchGroups.id, id))
            .returning();
          return updatedGroup;
        },
        createAuditLog: async (log) => {
          const [newLog] = await tx.insert(auditLog).values(log).returning();
          return newLog;
        }
      };
      
      return await callback(transactionStorage);
    });
  }

  // Notification operations
  async getNotifications(userId: string, limit: number = 50): Promise<Notification[]> {
    return await db.select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const [result] = await db.select({ count: count() })
      .from(notifications)
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.status, 'unread')
      ));
    return result.count;
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const [newNotification] = await db.insert(notifications).values(notification).returning();
    return newNotification;
  }

  async markNotificationRead(id: string, userId: string): Promise<void> {
    await db.update(notifications)
      .set({ status: 'read', readAt: new Date() })
      .where(and(
        eq(notifications.id, id),
        eq(notifications.userId, userId)
      ));
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await db.update(notifications)
      .set({ status: 'read', readAt: new Date() })
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.status, 'unread')
      ));
  }

  // Rule testing operations
  async getLatestRecordsForTesting(entityId: string, limit: number = 100): Promise<DataRecord[]> {
    return await db.select()
      .from(dataRecords)
      .where(eq(dataRecords.entityId, entityId))
      .orderBy(desc(dataRecords.createdAt))
      .limit(limit);
  }

  async validateRecordsAgainstRule(records: DataRecord[], ruleConfig: any): Promise<any[]> {
    const violations: any[] = [];
    
    records.forEach((record, index) => {
      const data = typeof record.data === 'string' ? JSON.parse(record.data) : record.data;
      const fieldValue = data[ruleConfig.field];
      
      // Apply rule validation logic
      let isValid = true;
      let errorMessage = '';
      
      switch (ruleConfig.type) {
        case 'required':
          isValid = fieldValue !== null && fieldValue !== undefined && fieldValue !== '';
          errorMessage = `${ruleConfig.field} is required`;
          break;
          
        case 'format':
          if (fieldValue && ruleConfig.parameters.pattern) {
            const regex = new RegExp(ruleConfig.parameters.pattern);
            isValid = regex.test(fieldValue);
            errorMessage = ruleConfig.errorMessage || `${ruleConfig.field} format is invalid`;
          }
          break;
          
        case 'range':
          if (fieldValue !== null && fieldValue !== undefined) {
            const numValue = parseFloat(fieldValue);
            const min = ruleConfig.parameters.min;
            const max = ruleConfig.parameters.max;
            isValid = !isNaN(numValue) && 
                     (min === undefined || numValue >= min) && 
                     (max === undefined || numValue <= max);
            errorMessage = `${ruleConfig.field} must be between ${min || 'any'} and ${max || 'any'}`;
          }
          break;
          
        case 'custom':
          // For custom rules, you could evaluate JavaScript expressions safely
          // This is a simplified version - in production, consider using a safe evaluator
          try {
            isValid = true; // Simplified - implement custom rule evaluation
            errorMessage = ruleConfig.errorMessage || `Custom rule validation failed`;
          } catch (error) {
            isValid = false;
            errorMessage = `Custom rule evaluation error: ${error}`;
          }
          break;
      }
      
      if (!isValid) {
        violations.push({
          recordIndex: index,
          recordId: record.id,
          field: ruleConfig.field,
          value: fieldValue,
          errorMessage
        });
      }
    });
    
    return violations;
  }

  // LOV (List of Values) operations
  async getLovDefinitions(category?: string): Promise<LovDefinition[]> {
    if (category) {
      return await db.select().from(lovDefinitions).where(eq(lovDefinitions.category, category)).orderBy(lovDefinitions.name);
    }
    return await db.select().from(lovDefinitions).orderBy(lovDefinitions.name);
  }

  async getLovDefinition(id: string): Promise<LovDefinition | undefined> {
    const [lov] = await db.select().from(lovDefinitions).where(eq(lovDefinitions.id, id));
    return lov;
  }

  async getLovDefinitionByName(name: string): Promise<LovDefinition | undefined> {
    const [lov] = await db.select().from(lovDefinitions).where(eq(lovDefinitions.name, name));
    return lov;
  }

  async createLovDefinition(lov: InsertLovDefinition): Promise<LovDefinition> {
    const [newLov] = await db.insert(lovDefinitions).values(lov).returning();
    return newLov;
  }

  async updateLovDefinition(id: string, lov: Partial<InsertLovDefinition>): Promise<LovDefinition> {
    const [updated] = await db.update(lovDefinitions)
      .set({ ...lov, updatedAt: new Date() })
      .where(eq(lovDefinitions.id, id))
      .returning();
    return updated;
  }

  async deleteLovDefinition(id: string): Promise<void> {
    await db.delete(lovDefinitions).where(eq(lovDefinitions.id, id));
  }

  // LOV values operations
  async getAllLovValues(): Promise<LovValue[]> {
    return await db.select().from(lovValues).orderBy(lovValues.lovId, lovValues.sortOrder);
  }

  async getLovValues(lovId: string, parentValueId?: string | null): Promise<LovValue[]> {
    if (parentValueId === null) {
      return await db.select().from(lovValues)
        .where(and(eq(lovValues.lovId, lovId), isNull(lovValues.parentValueId)))
        .orderBy(lovValues.sortOrder, lovValues.displayLabel);
    } else if (parentValueId) {
      return await db.select().from(lovValues)
        .where(and(eq(lovValues.lovId, lovId), eq(lovValues.parentValueId, parentValueId)))
        .orderBy(lovValues.sortOrder, lovValues.displayLabel);
    }
    return await db.select().from(lovValues)
      .where(eq(lovValues.lovId, lovId))
      .orderBy(lovValues.sortOrder, lovValues.displayLabel);
  }

  async getLovValue(id: string): Promise<LovValue | undefined> {
    const [value] = await db.select().from(lovValues).where(eq(lovValues.id, id));
    return value;
  }

  async createLovValue(value: InsertLovValue): Promise<LovValue> {
    const [newValue] = await db.insert(lovValues).values(value).returning();
    return newValue;
  }

  async updateLovValue(id: string, value: Partial<InsertLovValue>): Promise<LovValue> {
    const [updated] = await db.update(lovValues)
      .set({ ...value, updatedAt: new Date() })
      .where(eq(lovValues.id, id))
      .returning();
    return updated;
  }

  async deleteLovValue(id: string): Promise<void> {
    await db.delete(lovValues).where(eq(lovValues.id, id));
  }

  async bulkCreateLovValues(values: InsertLovValue[]): Promise<LovValue[]> {
    if (values.length === 0) return [];
    return await db.insert(lovValues).values(values).returning();
  }

  // LOV dependency operations
  async getLovDependencies(parentLovId?: string): Promise<LovDependency[]> {
    if (parentLovId) {
      return await db.select().from(lovDependencies)
        .where(eq(lovDependencies.parentLovId, parentLovId));
    }
    return await db.select().from(lovDependencies);
  }

  async getLovDependency(id: string): Promise<LovDependency | undefined> {
    const [dependency] = await db.select().from(lovDependencies).where(eq(lovDependencies.id, id));
    return dependency;
  }

  async createLovDependency(dependency: InsertLovDependency): Promise<LovDependency> {
    const [newDependency] = await db.insert(lovDependencies).values(dependency).returning();
    return newDependency;
  }

  async deleteLovDependency(id: string): Promise<void> {
    await db.delete(lovDependencies).where(eq(lovDependencies.id, id));
  }

  async getChildLovs(parentLovId: string): Promise<LovDefinition[]> {
    const dependencies = await db.select({
      childLovId: lovDependencies.childLovId
    }).from(lovDependencies)
      .where(eq(lovDependencies.parentLovId, parentLovId));
    
    if (dependencies.length === 0) return [];
    
    const childLovIds = dependencies.map(d => d.childLovId);
    return await db.select().from(lovDefinitions)
      .where(inArray(lovDefinitions.id, childLovIds))
      .orderBy(lovDefinitions.name);
  }
  
  // Source System operations
  async getSourceSystems(): Promise<SourceSystem[]> {
    return await db.select().from(sourceSystems).orderBy(sourceSystems.priority, sourceSystems.name);
  }

  async getSourceSystem(id: string): Promise<SourceSystem | undefined> {
    const [system] = await db.select().from(sourceSystems).where(eq(sourceSystems.id, id));
    return system;
  }

  async getSourceSystemByName(name: string): Promise<SourceSystem | undefined> {
    const [system] = await db.select().from(sourceSystems).where(eq(sourceSystems.name, name));
    return system;
  }

  async createSourceSystem(sourceSystem: InsertSourceSystem): Promise<SourceSystem> {
    const [newSystem] = await db.insert(sourceSystems).values(sourceSystem).returning();
    return newSystem;
  }

  async updateSourceSystem(id: string, sourceSystem: Partial<InsertSourceSystem>): Promise<SourceSystem> {
    const [updated] = await db.update(sourceSystems)
      .set(sourceSystem)
      .where(eq(sourceSystems.id, id))
      .returning();
    return updated;
  }

  async deleteSourceSystem(id: string): Promise<void> {
    await db.delete(sourceSystems).where(eq(sourceSystems.id, id));
  }
}

// In-memory storage implementation for fallback
class MemStorage implements IStorage {
  private users = new Map<string, User>();
  private roles = new Map<string, Role>();
  private userRoles = new Map<string, { userId: string; roleId: string; createdAt: Date }>();
  private dataDomains = new Map<string, DataDomain>();
  private entityDefinitions = new Map<string, EntityDefinition>();
  private dataRecords = new Map<string, DataRecord>();
  private dataPipelines = new Map<string, DataPipeline>();
  private qualityRules = new Map<string, QualityRule>();
  private notifications = new Map<string, any>();

  constructor() {
    console.log("🧠 Using in-memory storage (database fallback mode)");
    this.initializeDefaultData();
  }

  private initializeDefaultData() {
    // Create default admin role
    const adminRole: Role = {
      id: 'admin-role',
      name: 'Admin',
      description: 'Full system access',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.roles.set(adminRole.id, adminRole);

    // Create default user
    const defaultUser: User = {
      id: 'public-user',
      email: 'demo@example.com',
      firstName: 'Demo',
      lastName: 'User',
      profileImageUrl: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.users.set(defaultUser.id, defaultUser);
  }

  // User operations
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  async getUsersWithRoles(): Promise<(User & { roles: Role[] })[]> {
    const users = Array.from(this.users.values());
    return users.map(user => ({
      ...user,
      roles: Array.from(this.userRoles.values())
        .filter(ur => ur.userId === user.id)
        .map(ur => this.roles.get(ur.roleId))
        .filter(Boolean) as Role[]
    }));
  }

  async createUser(user: Omit<UpsertUser, 'id'>): Promise<User> {
    const newUser: User = {
      ...user,
      id: nanoid(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.users.set(newUser.id, newUser);
    return newUser;
  }

  async upsertUser(user: UpsertUser): Promise<User> {
    const existingUser = this.users.get(user.id);
    const newUser: User = {
      ...user,
      createdAt: existingUser?.createdAt || new Date(),
      updatedAt: new Date()
    };
    this.users.set(user.id, newUser);
    return newUser;
  }

  // Role operations
  async getRoles(): Promise<Role[]> {
    return Array.from(this.roles.values());
  }

  async getRole(id: string): Promise<Role | undefined> {
    return this.roles.get(id);
  }

  async createRole(role: InsertRole): Promise<Role> {
    const newRole: Role = {
      ...role,
      id: nanoid(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.roles.set(newRole.id, newRole);
    return newRole;
  }

  async updateRole(id: string, role: Partial<InsertRole>): Promise<Role> {
    const existing = this.roles.get(id);
    if (!existing) throw new Error('Role not found');
    const updated = { ...existing, ...role, updatedAt: new Date() };
    this.roles.set(id, updated);
    return updated;
  }

  async deleteRole(id: string): Promise<void> {
    this.roles.delete(id);
    // Remove user role assignments
    for (const [key, userRole] of this.userRoles.entries()) {
      if (userRole.roleId === id) {
        this.userRoles.delete(key);
      }
    }
  }

  async getUserRoles(userId: string): Promise<Role[]> {
    return Array.from(this.userRoles.values())
      .filter(ur => ur.userId === userId)
      .map(ur => this.roles.get(ur.roleId))
      .filter(Boolean) as Role[];
  }

  async assignUserRole(userId: string, roleId: string): Promise<void> {
    const key = `${userId}-${roleId}`;
    this.userRoles.set(key, { userId, roleId, createdAt: new Date() });
  }

  async removeUserRole(userId: string, roleId: string): Promise<void> {
    const key = `${userId}-${roleId}`;
    this.userRoles.delete(key);
  }

  // Data domain operations
  async getDataDomains(): Promise<DataDomain[]> {
    return Array.from(this.dataDomains.values());
  }

  async getDataDomain(id: string): Promise<DataDomain | undefined> {
    return this.dataDomains.get(id);
  }

  async createDataDomain(domain: InsertDataDomain): Promise<DataDomain> {
    // Check for duplicate names to mirror database constraints
    const existing = Array.from(this.dataDomains.values()).find(d => d.name === domain.name);
    if (existing) {
      throw new Error(`Domain with name "${domain.name}" already exists`);
    }
    
    const newDomain: DataDomain = {
      ...domain,
      id: nanoid(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.dataDomains.set(newDomain.id, newDomain);
    return newDomain;
  }

  async updateDataDomain(id: string, domain: Partial<InsertDataDomain>): Promise<DataDomain> {
    const existing = this.dataDomains.get(id);
    if (!existing) throw new Error('Domain not found');
    const updated = { ...existing, ...domain, updatedAt: new Date() };
    this.dataDomains.set(id, updated);
    return updated;
  }

  async deleteDataDomain(id: string): Promise<void> {
    this.dataDomains.delete(id);
  }

  // Entity operations (simplified)
  async getEntityDefinitions(domainId?: string): Promise<EntityDefinition[]> {
    const entities = Array.from(this.entityDefinitions.values());
    return domainId ? entities.filter(e => e.domainId === domainId) : entities;
  }

  async getEntityDefinition(id: string): Promise<EntityDefinition | undefined> {
    return this.entityDefinitions.get(id);
  }

  async createEntityDefinition(entity: InsertEntityDefinition): Promise<EntityDefinition> {
    // Verify domain exists to mirror FK behavior
    if (!this.dataDomains.has(entity.domainId)) {
      throw new Error(`Domain with ID "${entity.domainId}" not found`);
    }
    
    const newEntity: EntityDefinition = {
      ...entity,
      id: nanoid(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.entityDefinitions.set(newEntity.id, newEntity);
    return newEntity;
  }

  async updateEntityDefinition(id: string, entity: Partial<InsertEntityDefinition>): Promise<EntityDefinition> {
    const existing = this.entityDefinitions.get(id);
    if (!existing) throw new Error('Entity not found');
    const updated = { ...existing, ...entity, updatedAt: new Date() };
    this.entityDefinitions.set(id, updated);
    return updated;
  }

  async deleteEntityDefinition(id: string): Promise<void> {
    this.entityDefinitions.delete(id);
  }

  // Data record operations (simplified)
  async getDataRecords(entityId: string, limit = 50, offset = 0): Promise<{ records: DataRecord[], total: number }> {
    const records = Array.from(this.dataRecords.values()).filter(r => r.entityId === entityId);
    const paginatedRecords = records.slice(offset, offset + limit);
    return { records: paginatedRecords, total: records.length };
  }

  async getDataRecordsByDomain(domainId: string, limit = 50, offset = 0): Promise<{ records: DataRecord[], total: number }> {
    const entities = Array.from(this.entityDefinitions.values()).filter(e => e.domainId === domainId);
    const entityIds = entities.map(e => e.id);
    const records = Array.from(this.dataRecords.values()).filter(r => entityIds.includes(r.entityId));
    const paginatedRecords = records.slice(offset, offset + limit);
    return { records: paginatedRecords, total: records.length };
  }

  async getDataRecord(id: string): Promise<DataRecord | undefined> {
    return this.dataRecords.get(id);
  }

  async createDataRecord(record: InsertDataRecord): Promise<DataRecord> {
    // Verify entity exists to mirror FK behavior
    if (!this.entityDefinitions.has(record.entityId)) {
      throw new Error(`Entity with ID "${record.entityId}" not found`);
    }
    
    const newRecord: DataRecord = {
      ...record,
      id: nanoid(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.dataRecords.set(newRecord.id, newRecord);
    return newRecord;
  }

  async getTotalRecordCount(): Promise<number> {
    return this.dataRecords.size;
  }

  async updateDataRecord(id: string, record: Partial<InsertDataRecord>): Promise<DataRecord> {
    const existing = this.dataRecords.get(id);
    if (!existing) throw new Error('Record not found');
    const updated = { ...existing, ...record, updatedAt: new Date() };
    this.dataRecords.set(id, updated);
    return updated;
  }

  async deleteDataRecord(id: string): Promise<void> {
    this.dataRecords.delete(id);
  }

  async getGoldenRecords(entityId: string): Promise<DataRecord[]> {
    return Array.from(this.dataRecords.values()).filter(r => r.entityId === entityId && r.isGolden);
  }

  // Simplified implementations for remaining methods
  async calculateQualityMetrics(): Promise<QualityMetrics> {
    return { totalRecords: this.dataRecords.size, qualityScore: 85, completeness: 90, accuracy: 80 };
  }

  async executeInTransaction<T>(callback: () => Promise<T>): Promise<T> {
    return callback(); // No transaction support in memory
  }

  async getDataPipelines(): Promise<DataPipeline[]> {
    return Array.from(this.dataPipelines.values());
  }

  async getDataPipeline(id: string): Promise<DataPipeline | undefined> {
    return this.dataPipelines.get(id);
  }

  async createDataPipeline(pipeline: InsertDataPipeline): Promise<DataPipeline> {
    const newPipeline: DataPipeline = {
      ...pipeline,
      id: nanoid(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.dataPipelines.set(newPipeline.id, newPipeline);
    return newPipeline;
  }

  async updateDataPipeline(id: string, pipeline: Partial<InsertDataPipeline>): Promise<DataPipeline> {
    const existing = this.dataPipelines.get(id);
    if (!existing) throw new Error('Pipeline not found');
    const updated = { ...existing, ...pipeline, updatedAt: new Date() };
    this.dataPipelines.set(id, updated);
    return updated;
  }

  async deleteDataPipeline(id: string): Promise<void> {
    this.dataPipelines.delete(id);
  }

  // Stub implementations for remaining methods (quality rules, pipelines, etc.)
  async getPipelineRuns(): Promise<PipelineRun[]> { return []; }
  async createPipelineRun(): Promise<PipelineRun> { throw new Error('Not implemented in memory storage'); }
  async updatePipelineRun(): Promise<PipelineRun> { throw new Error('Not implemented in memory storage'); }
  async getQualityRules(): Promise<QualityRule[]> { return Array.from(this.qualityRules.values()); }
  async getQualityRule(id: string): Promise<QualityRule | undefined> { return this.qualityRules.get(id); }
  async createQualityRule(rule: InsertQualityRule): Promise<QualityRule> {
    const newRule: QualityRule = { ...rule, id: nanoid(), createdAt: new Date(), updatedAt: new Date() };
    this.qualityRules.set(newRule.id, newRule);
    return newRule;
  }
  async updateQualityRule(): Promise<QualityRule> { throw new Error('Not implemented in memory storage'); }
  async deleteQualityRule(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async getMatchRules(): Promise<MatchRule[]> { return []; }
  async getMatchRule(): Promise<MatchRule | undefined> { return undefined; }
  async createMatchRule(): Promise<MatchRule> { throw new Error('Not implemented in memory storage'); }
  async updateMatchRule(): Promise<MatchRule> { throw new Error('Not implemented in memory storage'); }
  async deleteMatchRule(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async getSurvivorshipRules(): Promise<SurvivorshipRule[]> { return []; }
  async getSurvivorshipRule(): Promise<SurvivorshipRule | undefined> { return undefined; }
  async createSurvivorshipRule(): Promise<SurvivorshipRule> { throw new Error('Not implemented in memory storage'); }
  async updateSurvivorshipRule(): Promise<SurvivorshipRule> { throw new Error('Not implemented in memory storage'); }
  async deleteSurvivorshipRule(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async createAuditLog(): Promise<AuditLog> { throw new Error('Not implemented in memory storage'); }
  async getRolePermissions(): Promise<RolePermission[]> { return []; }
  async setRolePermission(): Promise<RolePermission> { throw new Error('Not implemented in memory storage'); }
  async removeRolePermission(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async checkUserPermission(): Promise<boolean> { return true; } // Allow all in memory mode
  async getAuditLogs(): Promise<{ logs: AuditLog[], total: number }> { return { logs: [], total: 0 }; }
  async createNotification(): Promise<any> { throw new Error('Not implemented in memory storage'); }
  async getNotifications(): Promise<any[]> { return []; }
  async markNotificationAsRead(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async getLatestRecordsForTesting(): Promise<DataRecord[]> { return Array.from(this.dataRecords.values()).slice(0, 10); }
  async validateRecordsAgainstRule(): Promise<any[]> { return []; }
  
  // LOV operations - stub implementations
  async getLovDefinitions(): Promise<LovDefinition[]> { return []; }
  async getLovDefinition(): Promise<LovDefinition | undefined> { return undefined; }
  async getLovDefinitionByName(): Promise<LovDefinition | undefined> { return undefined; }
  async createLovDefinition(): Promise<LovDefinition> { throw new Error('Not implemented in memory storage'); }
  async updateLovDefinition(): Promise<LovDefinition> { throw new Error('Not implemented in memory storage'); }
  async deleteLovDefinition(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async getAllLovValues(): Promise<LovValue[]> { return []; }
  async getLovValues(): Promise<LovValue[]> { return []; }
  async getLovValue(): Promise<LovValue | undefined> { return undefined; }
  async createLovValue(): Promise<LovValue> { throw new Error('Not implemented in memory storage'); }
  async updateLovValue(): Promise<LovValue> { throw new Error('Not implemented in memory storage'); }
  async deleteLovValue(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async bulkCreateLovValues(): Promise<LovValue[]> { return []; }
  async getLovDependencies(): Promise<LovDependency[]> { return []; }
  async getLovDependency(): Promise<LovDependency | undefined> { return undefined; }
  async createLovDependency(): Promise<LovDependency> { throw new Error('Not implemented in memory storage'); }
  async deleteLovDependency(): Promise<void> { throw new Error('Not implemented in memory storage'); }
  async getChildLovs(): Promise<LovDefinition[]> { return []; }
  
  // Source System operations - stub implementations
  async getSourceSystems(): Promise<SourceSystem[]> { return []; }
  async getSourceSystem(): Promise<SourceSystem | undefined> { return undefined; }
  async getSourceSystemByName(): Promise<SourceSystem | undefined> { return undefined; }
  async createSourceSystem(): Promise<SourceSystem> { throw new Error('Not implemented in memory storage'); }
  async updateSourceSystem(): Promise<SourceSystem> { throw new Error('Not implemented in memory storage'); }
  async deleteSourceSystem(): Promise<void> { throw new Error('Not implemented in memory storage'); }
}

// Initialize storage with database fallback
async function initializeStorage(): Promise<IStorage> {
  try {
    // Test database connectivity
    const isHealthy = await checkDatabaseHealth();
    if (isHealthy) {
      console.log("✅ Database connection successful - using DatabaseStorage");
      return new DatabaseStorage();
    } else {
      console.warn("⚠️ Database connection failed - falling back to MemStorage");
      return new MemStorage();
    }
  } catch (error) {
    console.error("❌ Database connection error - falling back to MemStorage:", error);
    return new MemStorage();
  }
}

// Initialize storage lazily
let storageInstance: IStorage | null = null;

export async function getStorage(): Promise<IStorage> {
  if (!storageInstance) {
    storageInstance = await initializeStorage();
  }
  return storageInstance;
}

// Legacy export for backward compatibility - will initialize synchronously with database storage
export const storage = new DatabaseStorage();

import { sql, relations } from "drizzle-orm";
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
  integer,
  boolean,
  decimal,
  pgEnum,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Permission enum
export const permissionEnum = pgEnum("permission", ["READ", "READ_WRITE", "DELETE"]);

// Roles table
export const roles = pgTable("roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// User roles assignment
export const userRoles = pgTable("user_roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), // Essential FK for data integrity
  roleId: varchar("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }), // Essential FK for data integrity
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  unique_user_role: unique().on(table.userId, table.roleId), // Prevent duplicate role assignments
}));

// Data domains (SKU, Customer, Supplier, etc.)
export const dataDomains = pgTable("data_domains", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  icon: varchar("icon", { length: 50 }),
  color: varchar("color", { length: 20 }),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for demo access
});

// Entity definitions within domains
export const entityDefinitions = pgTable("entity_definitions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  domainId: varchar("domain_id").notNull().references(() => dataDomains.id, { onDelete: "restrict" }), // Essential FK with RESTRICT to prevent accidental domain deletion
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  schema: jsonb("schema").notNull(), // JSON schema definition
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Source systems for data lineage tracking
export const sourceSystems = pgTable("source_systems", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  systemType: varchar("system_type", { length: 50 }), // e.g., 'CRM', 'ERP', 'HR System', 'Billing'
  priority: integer("priority").default(1), // Lower number = higher priority for survivorship
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"),
});

// Data records (actual master data)
export const dataRecords = pgTable("data_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  entityId: varchar("entity_id").notNull().references(() => entityDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  data: jsonb("data").notNull(), // Actual data payload
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id, { onDelete: "set null" }),
  sourceSystem: varchar("source_system", { length: 100 }), // Legacy field for backward compatibility
  sourceId: varchar("source_id", { length: 100 }),
  isGolden: boolean("is_golden").default(false),
  qualityScore: decimal("quality_score", { precision: 5, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Audit log for all data changes
export const auditLog = pgTable("audit_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recordId: varchar("record_id"), // Removed foreign key constraint for environment independence
  action: varchar("action", { length: 20 }).notNull(), // CREATE, UPDATE, DELETE
  oldData: jsonb("old_data"),
  newData: jsonb("new_data"),
  userId: varchar("user_id"), // Removed foreign key constraint for environment independence
  timestamp: timestamp("timestamp").defaultNow(),
  reason: text("reason"),
});

// Data pipelines - supports both blueprints (templates) and business pipelines
export const dataPipelines = pgTable("data_pipelines", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  businessObjective: text("business_objective"), // Business-friendly description of what this pipeline achieves
  config: jsonb("config").notNull(), // Pipeline configuration
  schedule: varchar("schedule", { length: 100 }), // Cron expression
  isActive: boolean("is_active").default(true),
  isBlueprint: boolean("is_blueprint").default(false), // TRUE for starter templates, FALSE for user pipelines
  blueprintId: varchar("blueprint_id"), // Reference to the blueprint this was created from (if any)
  owner: varchar("owner"), // Business user who owns this pipeline
  lastRun: timestamp("last_run"),
  nextRun: timestamp("next_run"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Pipeline execution history
export const pipelineRuns = pgTable("pipeline_runs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  pipelineId: varchar("pipeline_id").notNull().references(() => dataPipelines.id, { onDelete: "cascade" }), // Essential FK for data integrity
  status: varchar("status", { length: 20 }).notNull(), // RUNNING, SUCCESS, FAILED
  startTime: timestamp("start_time").defaultNow(),
  endTime: timestamp("end_time"),
  recordsProcessed: integer("records_processed").default(0),
  recordsSuccess: integer("records_success").default(0),
  recordsFailed: integer("records_failed").default(0),
  errorMessage: text("error_message"),
  logs: text("logs"),
  executionDetails: jsonb("execution_details"), // Detailed stage-by-stage execution metrics and errors
});

// Data quality rules
export const qualityRules = pgTable("quality_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  entityId: varchar("entity_id").notNull().references(() => entityDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  ruleConfig: jsonb("rule_config").notNull(), // Rule definition
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Match rules for deduplication
export const matchRules = pgTable("match_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  entityId: varchar("entity_id").notNull().references(() => entityDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  matchConfig: jsonb("match_config").notNull(), // Match algorithm configuration
  threshold: decimal("threshold", { precision: 5, scale: 2 }).notNull(),
  autoMatchThreshold: decimal("auto_match_threshold", { precision: 5, scale: 2 }).default('95.0'), // >= this → auto-match and merge
  manualReviewThreshold: decimal("manual_review_threshold", { precision: 5, scale: 2 }).default('70.0'), // >= this → manual review
  autoRejectThreshold: decimal("auto_reject_threshold", { precision: 5, scale: 2 }).default('50.0'), // < this → auto-reject
  ranking: integer("ranking").default(1), // Priority ranking for multiple match rules (lower number = higher priority)
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Survivorship rules
export const survivorshipRules = pgTable("survivorship_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  entityId: varchar("entity_id").notNull().references(() => entityDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  fieldName: varchar("field_name", { length: 100 }).notNull(),
  priority: integer("priority").notNull(), // Field-level priority (kept for backward compatibility)
  ranking: integer("ranking").default(1), // Rule-level ranking to avoid conflicts (lower number = higher priority)
  ruleExpression: text("rule_expression").notNull(), // PostgreSQL expression
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Products table for actual product records
export const products = pgTable("products", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  productId: varchar("product_id", { length: 100 }).notNull().unique(), // ProductID field
  sku: varchar("sku", { length: 100 }).notNull().unique(), // SKU field
  name: varchar("name", { length: 255 }).notNull(), // Product name
  price: decimal("price", { precision: 10, scale: 2 }), // Price field
  category: varchar("category", { length: 100 }), // Category field
  launchDate: varchar("launch_date", { length: 10 }), // LaunchDate in YYYY-MM-DD format
  availability: varchar("availability", { length: 50 }), // Availability status
  description: text("description"), // Product description
  sourceSystem: varchar("source_system", { length: 100 }),
  sourceId: varchar("source_id", { length: 100 }),
  isGolden: boolean("is_golden").default(false),
  qualityScore: decimal("quality_score", { precision: 5, scale: 2 }),
  validationResults: jsonb("validation_results"), // Store quality rule validation results
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// Quality validation results for tracking rule outcomes
export const qualityValidationResults = pgTable("quality_validation_results", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recordId: varchar("record_id").notNull(), // Can reference products.id or other entities
  entityType: varchar("entity_type", { length: 50 }).notNull(), // 'products', 'customers', etc.
  ruleId: varchar("rule_id").notNull().references(() => qualityRules.id, { onDelete: "cascade" }), // Essential FK for data integrity
  ruleName: varchar("rule_name", { length: 100 }).notNull(),
  passed: boolean("passed").notNull(),
  errorMessage: text("error_message"),
  fieldName: varchar("field_name", { length: 100 }),
  fieldValue: text("field_value"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Match groups for duplicate detection
export const matchGroups = pgTable("match_groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  entityType: varchar("entity_type", { length: 50 }).notNull(),
  matchRuleId: varchar("match_rule_id").notNull().references(() => matchRules.id, { onDelete: "cascade" }), // Essential FK for data integrity
  confidence: decimal("confidence", { precision: 5, scale: 2 }).notNull(),
  matchedFields: text("matched_fields").array(), // Array of field names that contributed to the match
  status: varchar("status", { length: 20 }).default("pending"), // pending, pending_review, approved, rejected, flagged, merged, split
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: varchar("reviewed_by"), // Removed foreign key constraint for environment independence
  reviewComments: text("review_comments"),
  autoResolved: boolean("auto_resolved").default(false), // Track if auto-resolved or manually reviewed
  createdAt: timestamp("created_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  resolvedBy: varchar("resolved_by"), // Removed foreign key constraint for environment independence
});

// Match group members - which records belong to which match group
export const matchGroupMembers = pgTable("match_group_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  matchGroupId: varchar("match_group_id").notNull().references(() => matchGroups.id, { onDelete: "cascade" }), // Essential FK for data integrity
  recordId: varchar("record_id").notNull(), // Can reference products.id or other entities
  isGolden: boolean("is_golden").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Survivorship reviews for manual field-level decisions
export const survivorshipReviews = pgTable("survivorship_reviews", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  matchGroupId: varchar("match_group_id").notNull().references(() => matchGroups.id, { onDelete: "cascade" }), // Essential FK for data integrity
  fieldName: varchar("field_name", { length: 100 }).notNull(),
  conflictData: jsonb("conflict_data").notNull(), // Stores field values from each record with metadata
  algorithmChoice: jsonb("algorithm_choice").notNull(), // What the algorithm suggested
  algorithmConfidence: decimal("algorithm_confidence", { precision: 5, scale: 2 }).notNull(),
  status: varchar("status", { length: 20 }).default("pending_review"), // pending_review, approved, overridden, rejected
  manualChoice: jsonb("manual_choice"), // User's manual selection if different from algorithm
  reviewComments: text("review_comments"),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: varchar("reviewed_by"), // Removed foreign key constraint for environment independence
  createdAt: timestamp("created_at").defaultNow(),
});

// Role permissions for tables and actions
export const rolePermissions = pgTable("role_permissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  roleId: varchar("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }), // Essential FK for data integrity
  resourceType: varchar("resource_type", { length: 50 }).notNull(), // TABLE, DOMAIN, PIPELINE
  resourceId: varchar("resource_id"), // ID of specific resource or null for all
  permission: permissionEnum("permission").notNull(),
  canCreate: boolean("can_create").default(false),
  canUpdate: boolean("can_update").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

// Notifications table for real-time workflow updates
export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: varchar("type", { length: 50 }).notNull(), // 'merge', 'quality', 'pipeline', 'deduplication'
  entityType: varchar("entity_type", { length: 50 }), // 'Individual Customer', 'Product', etc.
  entityId: varchar("entity_id"), // Related entity ID
  refId: varchar("ref_id"), // Reference ID (e.g., matchGroupId, pipelineId)
  title: varchar("title", { length: 200 }).notNull(),
  message: text("message").notNull(),
  status: varchar("status", { length: 20 }).default("unread"), // 'unread', 'read'
  priority: varchar("priority", { length: 10 }).default("normal"), // 'low', 'normal', 'high'
  actionUrl: varchar("action_url", { length: 500 }), // Deep link for action
  metadata: jsonb("metadata"), // Additional context data
  createdAt: timestamp("created_at").defaultNow(),
  readAt: timestamp("read_at"),
  userId: varchar("user_id"), // Removed foreign key constraint for environment independence
});

// List of Values (LOV) definitions - Reusable reference tables
export const lovDefinitions = pgTable("lov_definitions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name", { length: 100 }).notNull().unique(),
  description: text("description"),
  category: varchar("category", { length: 50 }), // For grouping LOVs (e.g., 'Geography', 'Business')
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: varchar("created_by"), // Removed foreign key constraint for environment independence
});

// LOV values - The actual values in each LOV
export const lovValues = pgTable("lov_values", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  lovId: varchar("lov_id").notNull().references(() => lovDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  value: varchar("value", { length: 255 }).notNull(),
  displayLabel: varchar("display_label", { length: 255 }).notNull(), // User-friendly display name
  description: text("description"),
  sortOrder: integer("sort_order").default(0), // For controlling display order
  parentValueId: varchar("parent_value_id"), // Self-referencing FK for dependencies (references another lov_values.id)
  isActive: boolean("is_active").default(true),
  metadata: jsonb("metadata"), // Additional data like codes, translations, etc.
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  unique_lov_value: unique().on(table.lovId, table.value), // Prevent duplicate values in same LOV
}));

// LOV dependencies - Defines parent-child relationships between LOVs
export const lovDependencies = pgTable("lov_dependencies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentLovId: varchar("parent_lov_id").notNull().references(() => lovDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  childLovId: varchar("child_lov_id").notNull().references(() => lovDefinitions.id, { onDelete: "cascade" }), // Essential FK for data integrity
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  unique_dependency: unique().on(table.parentLovId, table.childLovId), // Prevent duplicate dependencies
}));

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  userRoles: many(userRoles),
  createdDomains: many(dataDomains),
  auditLogs: many(auditLog),
  notifications: many(notifications),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
  userRoles: many(userRoles),
  permissions: many(rolePermissions),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, { fields: [userRoles.userId], references: [users.id] }),
  role: one(roles, { fields: [userRoles.roleId], references: [roles.id] }),
}));

export const dataDomainsRelations = relations(dataDomains, ({ one, many }) => ({
  creator: one(users, { fields: [dataDomains.createdBy], references: [users.id] }),
  entities: many(entityDefinitions),
}));

export const entityDefinitionsRelations = relations(entityDefinitions, ({ one, many }) => ({
  domain: one(dataDomains, { fields: [entityDefinitions.domainId], references: [dataDomains.id] }),
  creator: one(users, { fields: [entityDefinitions.createdBy], references: [users.id] }),
  records: many(dataRecords),
  qualityRules: many(qualityRules),
  matchRules: many(matchRules),
  survivorshipRules: many(survivorshipRules),
}));

export const dataRecordsRelations = relations(dataRecords, ({ one, many }) => ({
  entity: one(entityDefinitions, { fields: [dataRecords.entityId], references: [entityDefinitions.id] }),
  creator: one(users, { fields: [dataRecords.createdBy], references: [users.id] }),
  auditLogs: many(auditLog),
}));

export const dataPipelinesRelations = relations(dataPipelines, ({ one, many }) => ({
  creator: one(users, { fields: [dataPipelines.createdBy], references: [users.id] }),
  runs: many(pipelineRuns),
}));

export const pipelineRunsRelations = relations(pipelineRuns, ({ one }) => ({
  pipeline: one(dataPipelines, { fields: [pipelineRuns.pipelineId], references: [dataPipelines.id] }),
}));

export const lovDefinitionsRelations = relations(lovDefinitions, ({ many }) => ({
  values: many(lovValues),
  parentDependencies: many(lovDependencies, { relationName: "parentLov" }),
  childDependencies: many(lovDependencies, { relationName: "childLov" }),
}));

export const lovValuesRelations = relations(lovValues, ({ one }) => ({
  lov: one(lovDefinitions, { fields: [lovValues.lovId], references: [lovDefinitions.id] }),
}));

export const lovDependenciesRelations = relations(lovDependencies, ({ one }) => ({
  parentLov: one(lovDefinitions, { fields: [lovDependencies.parentLovId], references: [lovDefinitions.id], relationName: "parentLov" }),
  childLov: one(lovDefinitions, { fields: [lovDependencies.childLovId], references: [lovDefinitions.id], relationName: "childLov" }),
}));

// Quality Metrics types
export interface FieldMetric {
  field: string;
  score: number;
  status: "excellent" | "good" | "warning" | "poor";
  totalRecords: number;
  validRecords: number;
}

export interface QualityMetrics {
  completeness: FieldMetric[];
  consistency: FieldMetric[];
  uniqueness: FieldMetric[];
  overallQualityScore: number;
  overallStatus: "excellent" | "good" | "warning" | "poor";
  totalRecords: number;
}

// Insert schemas
export const insertUserSchema = createInsertSchema(users).pick({
  email: true,
  firstName: true,
  lastName: true,
  profileImageUrl: true,
}).extend({
  email: z.string()
    .min(1, "Email is required")
    .email("Invalid email format")
    .max(255, "Email must be less than 255 characters"),
  firstName: z.string()
    .min(1, "First name is required")
    .max(100, "First name must be less than 100 characters")
    .regex(/^[a-zA-Z\s'-]+$/, "First name can only contain letters, spaces, hyphens, and apostrophes"),
  lastName: z.string()
    .min(1, "Last name is required")
    .max(100, "Last name must be less than 100 characters")
    .regex(/^[a-zA-Z\s'-]+$/, "Last name can only contain letters, spaces, hyphens, and apostrophes"),
  profileImageUrl: z.string().url("Invalid URL format").optional(),
});

// Schema for user creation with role assignment
export const createUserWithRolesSchema = insertUserSchema.extend({
  roleIds: z.array(z.string().uuid("Invalid role ID format")).optional().default([]),
});

export const insertRoleSchema = createInsertSchema(roles).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDataDomainSchema = createInsertSchema(dataDomains).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEntityDefinitionSchema = createInsertSchema(entityDefinitions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSourceSystemSchema = createInsertSchema(sourceSystems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDataRecordSchema = createInsertSchema(dataRecords).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertDataPipelineSchema = createInsertSchema(dataPipelines).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastRun: true,
  nextRun: true,
});

export const insertQualityRuleSchema = createInsertSchema(qualityRules).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMatchRuleSchema = createInsertSchema(matchRules).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSurvivorshipRuleSchema = createInsertSchema(survivorshipRules).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSurvivorshipReviewSchema = createInsertSchema(survivorshipReviews).omit({
  id: true,
  createdAt: true,
});

export const insertProductSchema = createInsertSchema(products).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  // Fix price validation to handle numeric input from frontend
  price: z.coerce.string().optional().refine(
    (val) => !val || /^\d+(\.\d{1,2})?$/.test(val),
    { message: "Price must be a valid decimal with up to 2 decimal places" }
  ),
  // Fix quality score validation to handle numeric input
  qualityScore: z.coerce.string().optional().refine(
    (val) => !val || /^\d+(\.\d{1,2})?$/.test(val),
    { message: "Quality score must be a valid decimal with up to 2 decimal places" }
  ),
});

export const insertQualityValidationResultSchema = createInsertSchema(qualityValidationResults).omit({
  id: true,
  createdAt: true,
});

export const insertMatchGroupSchema = createInsertSchema(matchGroups).omit({
  id: true,
  createdAt: true,
  resolvedAt: true,
});

export const insertMatchGroupMemberSchema = createInsertSchema(matchGroupMembers).omit({
  id: true,
  createdAt: true,
});

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

export const insertLovDefinitionSchema = createInsertSchema(lovDefinitions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertLovValueSchema = createInsertSchema(lovValues).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertLovDependencySchema = createInsertSchema(lovDependencies).omit({
  id: true,
  createdAt: true,
});

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type Role = typeof roles.$inferSelect;
export type InsertRole = z.infer<typeof insertRoleSchema>;
export type DataDomain = typeof dataDomains.$inferSelect;
export type InsertDataDomain = z.infer<typeof insertDataDomainSchema>;
export type EntityDefinition = typeof entityDefinitions.$inferSelect;
export type InsertEntityDefinition = z.infer<typeof insertEntityDefinitionSchema>;
export type SourceSystem = typeof sourceSystems.$inferSelect;
export type InsertSourceSystem = z.infer<typeof insertSourceSystemSchema>;
export type DataRecord = typeof dataRecords.$inferSelect;
export type InsertDataRecord = z.infer<typeof insertDataRecordSchema>;
export type DataPipeline = typeof dataPipelines.$inferSelect;
export type InsertDataPipeline = z.infer<typeof insertDataPipelineSchema>;
export type PipelineRun = typeof pipelineRuns.$inferSelect;
export type QualityRule = typeof qualityRules.$inferSelect;
export type InsertQualityRule = z.infer<typeof insertQualityRuleSchema>;
export type MatchRule = typeof matchRules.$inferSelect;
export type InsertMatchRule = z.infer<typeof insertMatchRuleSchema>;
export type SurvivorshipRule = typeof survivorshipRules.$inferSelect;
export type InsertSurvivorshipRule = z.infer<typeof insertSurvivorshipRuleSchema>;
export type SurvivorshipReview = typeof survivorshipReviews.$inferSelect;
export type InsertSurvivorshipReview = z.infer<typeof insertSurvivorshipReviewSchema>;
export type Product = typeof products.$inferSelect;
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type QualityValidationResult = typeof qualityValidationResults.$inferSelect;
export type InsertQualityValidationResult = z.infer<typeof insertQualityValidationResultSchema>;
export type MatchGroup = typeof matchGroups.$inferSelect;
export type InsertMatchGroup = z.infer<typeof insertMatchGroupSchema>;
export type MatchGroupMember = typeof matchGroupMembers.$inferSelect;
export type InsertMatchGroupMember = z.infer<typeof insertMatchGroupMemberSchema>;
export type AuditLog = typeof auditLog.$inferSelect;
export type RolePermission = typeof rolePermissions.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type LovDefinition = typeof lovDefinitions.$inferSelect;
export type InsertLovDefinition = z.infer<typeof insertLovDefinitionSchema>;
export type LovValue = typeof lovValues.$inferSelect;
export type InsertLovValue = z.infer<typeof insertLovValueSchema>;
export type LovDependency = typeof lovDependencies.$inferSelect;
export type InsertLovDependency = z.infer<typeof insertLovDependencySchema>;

// Testing DTOs for dynamic rule validation
export interface QualityRuleTestRequest {
  ruleConfig: {
    type: 'required' | 'format' | 'range' | 'custom';
    field: string;
    parameters: Record<string, any>;
    errorMessage?: string;
  };
  entityId: string;
  testData?: Array<Record<string, any>>; // Optional sample data
  useLatestRecords?: boolean; // Use latest records from database
  recordLimit?: number; // Limit for latest records
}

export interface QualityRuleTestResult {
  ruleValid: boolean;
  totalRecords: number;
  passedRecords: number;
  failedRecords: number;
  violations: Array<{
    recordIndex: number;
    recordId?: string;
    field: string;
    value: any;
    errorMessage: string;
  }>;
  executionTime: number;
  ruleExpression?: string;
}

export interface MatchRuleTestRequest {
  ruleConfig: {
    algorithm: 'exact' | 'fuzzy' | 'phonetic';
    fields: string[];
    weights?: Record<string, number>;
    threshold: number;
  };
  entityId: string;
  previewOnly: boolean; // Don't persist results
  recordLimit?: number;
}

export interface MatchRuleTestResult {
  totalRecordsAnalyzed: number;
  matchGroupsFound: number;
  duplicatesIdentified: number;
  previewGroups: Array<{
    id: string;
    confidence: number;
    memberCount: number;
    records: Array<{
      id: string;
      data: Record<string, any>;
      matchScore: number;
    }>;
  }>;
  executionTime: number;
}

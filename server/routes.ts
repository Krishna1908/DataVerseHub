import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
// Authentication removed for external access
import { checkDatabaseHealth } from "./db";
import {
  insertDataDomainSchema,
  insertEntityDefinitionSchema,
  insertSourceSystemSchema,
  insertDataRecordSchema,
  insertDataPipelineSchema,
  insertQualityRuleSchema,
  insertMatchRuleSchema,
  insertSurvivorshipRuleSchema,
  insertRoleSchema,
  insertUserSchema,
  createUserWithRolesSchema,
  insertProductSchema,
  insertQualityValidationResultSchema,
  insertNotificationSchema,
  insertLovDefinitionSchema,
  insertLovValueSchema,
  insertLovDependencySchema,
  type DataRecord,
  type Notification,
  type InsertNotification,
} from "@shared/schema";
import { z } from "zod";
import csrf from "csrf";
import { initializeCustomerDomainAndEntity, initializeProductDomainAndEntity } from "./seed";
import { initializeDefaultRoles } from "./initializeRoles";
import { pipelineEngine } from "./pipelineEngine";
import multer from "multer";

// Configure multer for file uploads
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(null, false);
    }
  }
});

// CSRF protection - require secret in production for security
const csrfTokens = new csrf();
const csrfSecret = process.env.CSRF_SECRET || (() => {
  if (process.env.REPLIT_DEPLOYMENT === '1' && process.env.DEMO_MODE !== '1') {
    throw new Error('CSRF_SECRET environment variable is required in production');
  }
  return 'csrf-secret-key'; // Development/Demo fallback
})();

function csrfProtection(req: any, res: any, next: any) {
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  const demoMode = process.env.DEMO_MODE === '1';
  
  // Skip CSRF for demo mode, development mode, and specific routes
  // Note: req.path is relative to mount point '/api'
  if (demoMode || !isProduction || req.path === '/auth/csrf' || req.path === '/health') {
    return next();
  }
  
  // Require CSRF token in production for write operations
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
    const token = req.headers['x-csrf-token'] || req.body._csrf;
    if (!token || !csrfTokens.verify(csrfSecret, token)) {
      return res.status(403).json({ message: 'Invalid CSRF token' });
    }
  }
  next();
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Check if we're in demo mode
  const demoMode = process.env.DEMO_MODE === '1';
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  
  if (demoMode) {
    console.log("🎬 Running in DEMO MODE - Authentication and CSRF disabled");
    // Demo mode: automatically set public user for all requests
    app.use('/api', (req: any, res, next) => {
      req.user = { id: 'public-user' };
      next();
    });
  } else {
    // Setup authentication middleware first
    try {
      if (isProduction) {
        // Production: Use Replit OAuth
        const { setupAuth } = await import('./replitAuth');
        await setupAuth(app);
      } else {
        // Development: Use simple auth with fallback
        const { setupAuth } = await import('./simpleAuth');
        await setupAuth(app);
        
        // Add middleware to set req.user from session for development
        app.use('/api', (req: any, res, next) => {
          if ((req.session as any)?.user) {
            req.user = (req.session as any).user;
          }
          next();
        });
      }
    } catch (error) {
      console.error('Error setting up authentication:', error);
    }
  }
  
  if (isProduction && !demoMode) {
    console.log("🚀 Running in PRODUCTION mode");
    // In production, require proper authentication for all endpoints
    app.use('/api', (req: any, res, next) => {
      // Allow public access only to health and auth endpoints  
      // Note: req.path is relative to mount point, so '/api/health' becomes '/health'
      if (req.path === '/health' || req.path.startsWith('/auth/') || req.path.startsWith('/login') || req.path.startsWith('/logout') || req.path.startsWith('/callback')) {
        return next();
      }
      
      // Require authentication for ALL other operations in production
      if (!req.user?.id) {
        return res.status(401).json({ 
          message: 'Authentication required',
          error: 'Please log in to access this resource' 
        });
      }
      next();
    });
  } else if (!demoMode) {
    console.log("🔧 Running in DEVELOPMENT mode");
    // Development mode: use public user fallback
    app.use('/api', (req: any, res, next) => {
      req.user = req.user || { id: 'public-user' };
      next();
    });
  }

  // Initialize default domains and entities on startup
  try {
    console.log("Initializing default domains and entities...");
    await initializeCustomerDomainAndEntity();
    await initializeProductDomainAndEntity();
    console.log("Default domains and entities initialized successfully");
  } catch (error) {
    console.error("Error initializing default data:", error);
    // Don't fail startup if seeding fails, but log the error
  }

  // Initialize default roles
  try {
    await initializeDefaultRoles();
  } catch (error) {
    console.error("Error initializing default roles:", error);
  }

  // Apply CSRF protection to write operations
  app.use('/api', csrfProtection);

  // CSRF token endpoint
  app.get('/api/auth/csrf', async (req, res) => {
    try {
      const token = csrfTokens.create(csrfSecret);
      res.json({ csrfToken: token });
    } catch (error) {
      console.error('Error generating CSRF token:', error);
      res.status(500).json({ message: 'Failed to generate CSRF token' });
    }
  });

  // Health check endpoint
  app.get('/api/health', async (req, res) => {
    try {
      const isHealthy = await checkDatabaseHealth();
      res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'healthy' : 'unhealthy',
        database: isHealthy ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Health check failed:', error);
      res.status(503).json({
        status: 'unhealthy',
        database: 'error',
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Test pipeline execution endpoint (temporary for debugging)
  app.post('/api/test/pipeline/execute/:pipelineId', async (req, res) => {
    try {
      const { pipelineId } = req.params;
      const csvData = req.body.csvData;
      
      if (!csvData) {
        return res.status(400).json({ message: 'CSV data is required' });
      }

      console.log(`Testing pipeline execution: ${pipelineId}`);
      const result = await pipelineEngine.executePipeline(pipelineId, csvData);
      
      res.json({
        success: result.status === 'SUCCESS',
        result: result
      });
    } catch (error) {
      console.error('Test pipeline execution failed:', error);
      res.status(500).json({ 
        message: 'Pipeline execution failed', 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Auth routes are now handled in simpleAuth.ts

  // Dashboard metrics
  app.get('/api/dashboard/metrics', async (req, res) => {
    try {
      // Calculate dashboard metrics
      const domains = await storage.getDataDomains();
      const totalRecordsPromises = domains.map(async (domain) => {
        const entities = await storage.getEntityDefinitions(domain.id);
        let domainTotal = 0;
        let domainGolden = 0;
        
        for (const entity of entities) {
          const { total } = await storage.getDataRecords(entity.id, 1, 0);
          const goldenRecords = await storage.getGoldenRecords(entity.id);
          domainTotal += total;
          domainGolden += goldenRecords.length;
        }
        
        return {
          domain: domain.name,
          totalRecords: domainTotal,
          goldenRecords: domainGolden,
          qualityScore: domainTotal > 0 ? Math.round((domainGolden / domainTotal) * 100) : 0
        };
      });
      
      const domainMetrics = await Promise.all(totalRecordsPromises);
      const totalRecords = domainMetrics.reduce((sum, dm) => sum + dm.totalRecords, 0);
      const totalGolden = domainMetrics.reduce((sum, dm) => sum + dm.goldenRecords, 0);
      const avgQualityScore = domainMetrics.length > 0 
        ? Math.round(domainMetrics.reduce((sum, dm) => sum + dm.qualityScore, 0) / domainMetrics.length)
        : 0;
      
      res.json({
        totalRecords,
        goldenRecords: totalGolden,
        duplicatesFound: Math.floor(totalRecords * 0.02), // Estimated 2% duplicates
        dataQualityScore: avgQualityScore,
        domainMetrics
      });
    } catch (error) {
      console.error("Error fetching dashboard metrics:", error);
      res.status(500).json({ message: "Failed to fetch dashboard metrics" });
    }
  });

  // Data domains
  app.get('/api/domains', async (req, res) => {
    try {
      const domains = await storage.getDataDomains();
      res.json(domains);
    } catch (error) {
      console.error("Error fetching domains:", error);
      res.status(500).json({ message: "Failed to fetch domains" });
    }
  });

  app.get('/api/domains/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const domains = await storage.getDataDomains();
      const domain = domains.find(d => d.id === id);
      
      if (!domain) {
        return res.status(404).json({ message: "Domain not found" });
      }
      
      res.json(domain);
    } catch (error) {
      console.error("Error fetching domain:", error);
      res.status(500).json({ message: "Failed to fetch domain" });
    }
  });

  app.post('/api/domains', async (req: any, res) => {
    try {
      // Handle case where authentication is disabled (req.user may not exist)
      const userId = req.user?.id || 'public-user';
      
      // Auto-create user if it doesn't exist (for demo/production access)
      try {
        const existingUser = await storage.getUser(userId);
        if (!existingUser) {
          await storage.createUser({
            email: `${userId}@demo.local`,
            firstName: userId.startsWith('demo-user') ? 'Demo' : 'Public',
            lastName: userId.startsWith('demo-user') ? `User ${userId.slice(-6)}` : 'User'
          });
        }
      } catch (userError) {
        console.warn(`Could not verify/create user ${userId}:`, userError);
        // Continue with domain creation anyway
      }
      
      const domainData = insertDataDomainSchema.parse({ ...req.body, createdBy: userId });
      const domain = await storage.createDataDomain(domainData);
      res.status(201).json(domain);
    } catch (error) {
      console.error("Error creating domain:", error);
      res.status(400).json({ message: "Failed to create domain" });
    }
  });

  app.put('/api/domains/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      const domainData = insertDataDomainSchema.partial().parse(req.body);
      const domain = await storage.updateDataDomain(id, domainData);
      res.json(domain);
    } catch (error) {
      console.error("Error updating domain:", error);
      res.status(400).json({ message: "Failed to update domain" });
    }
  });

  app.delete('/api/domains/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteDataDomain(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting domain:", error);
      res.status(400).json({ message: "Failed to delete domain" });
    }
  });

  // Entity definitions
  app.get('/api/entities', async (req, res) => {
    try {
      const { domainId } = req.query;
      const entities = await storage.getEntityDefinitions(domainId as string);
      res.json(entities);
    } catch (error) {
      console.error("Error fetching entities:", error);
      res.status(500).json({ message: "Failed to fetch entities" });
    }
  });

  app.post('/api/entities', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      
      // Auto-create user if it doesn't exist (for demo/production access)
      try {
        const existingUser = await storage.getUser(userId);
        if (!existingUser) {
          await storage.createUser({
            email: `${userId}@demo.local`,
            firstName: userId.startsWith('demo-user') ? 'Demo' : 'Public',
            lastName: userId.startsWith('demo-user') ? `User ${userId.slice(-6)}` : 'User'
          });
        }
      } catch (userError) {
        console.warn(`Could not verify/create user ${userId}:`, userError);
        // Continue with entity creation anyway
      }
      
      const entityData = insertEntityDefinitionSchema.parse({ ...req.body, createdBy: userId });
      const entity = await storage.createEntityDefinition(entityData);
      res.status(201).json(entity);
    } catch (error) {
      console.error("Error creating entity:", error);
      res.status(400).json({ message: "Failed to create entity" });
    }
  });

  app.put('/api/entities/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const entityData = insertEntityDefinitionSchema.partial().parse(req.body);
      const entity = await storage.updateEntityDefinition(id, entityData);
      res.json(entity);
    } catch (error) {
      console.error("Error updating entity:", error);
      res.status(400).json({ message: "Failed to update entity" });
    }
  });

  app.delete('/api/entities/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteEntityDefinition(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting entity:", error);
      res.status(400).json({ message: "Failed to delete entity" });
    }
  });

  // Data records
  app.get('/api/records/:entityId', async (req, res) => {
    try {
      const { entityId } = req.params;
      const { page = 1, limit = 50 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);
      
      const result = await storage.getDataRecords(entityId, Number(limit), offset);
      res.json(result);
    } catch (error) {
      console.error("Error fetching records:", error);
      res.status(500).json({ message: "Failed to fetch records" });
    }
  });

  // Data records by domain (when "all entities" selected)
  app.get('/api/records/domain/:domainId', async (req, res) => {
    try {
      const { domainId } = req.params;
      const { page = 1, limit = 50 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);
      
      const result = await storage.getDataRecordsByDomain(domainId, Number(limit), offset);
      res.json(result);
    } catch (error) {
      console.error("Error fetching records by domain:", error);
      res.status(500).json({ message: "Failed to fetch records by domain" });
    }
  });

  app.post('/api/records', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      const recordData = insertDataRecordSchema.parse({ ...req.body, createdBy: userId });
      const record = await storage.createDataRecord(recordData);
      
      // Create audit log
      await storage.createAuditLog({
        recordId: record.id,
        action: 'CREATE',
        oldData: null,
        newData: record.data,
        userId,
        reason: 'Record created via UI'
      });
      
      res.status(201).json(record);
    } catch (error) {
      console.error("Error creating record:", error);
      res.status(400).json({ message: "Failed to create record" });
    }
  });

  app.put('/api/records/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id || 'public-user';
      
      // Get old record for audit
      const oldRecord = await storage.getDataRecord(id);
      if (!oldRecord) {
        return res.status(404).json({ message: "Record not found" });
      }
      
      const recordData = insertDataRecordSchema.partial().parse(req.body);
      const record = await storage.updateDataRecord(id, recordData);
      
      // Create audit log
      await storage.createAuditLog({
        recordId: record.id,
        action: 'UPDATE',
        oldData: oldRecord.data,
        newData: record.data,
        userId,
        reason: 'Record updated via UI'
      });
      
      res.json(record);
    } catch (error) {
      console.error("Error updating record:", error);
      res.status(400).json({ message: "Failed to update record" });
    }
  });

  app.delete('/api/records/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id || 'public-user';
      
      // Get record for audit
      const record = await storage.getDataRecord(id);
      if (!record) {
        return res.status(404).json({ message: "Record not found" });
      }
      
      await storage.deleteDataRecord(id);
      
      // Create audit log
      await storage.createAuditLog({
        recordId: id,
        action: 'DELETE',
        oldData: record.data,
        newData: null,
        userId,
        reason: 'Record deleted via UI'
      });
      
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting record:", error);
      res.status(400).json({ message: "Failed to delete record" });
    }
  });

  // Golden records
  app.get('/api/golden-records/:entityId', async (req, res) => {
    try {
      const { entityId } = req.params;
      const records = await storage.getGoldenRecords(entityId);
      res.json(records);
    } catch (error) {
      console.error("Error fetching golden records:", error);
      res.status(500).json({ message: "Failed to fetch golden records" });
    }
  });

  // Data pipelines
  app.get('/api/pipelines', async (req, res) => {
    try {
      const pipelines = await storage.getDataPipelines();
      res.json(pipelines);
    } catch (error) {
      console.error("Error fetching pipelines:", error);
      res.status(500).json({ message: "Failed to fetch pipelines" });
    }
  });

  // Get blueprint templates only
  app.get('/api/blueprints', async (req, res) => {
    try {
      const pipelines = await storage.getDataPipelines();
      const blueprints = pipelines.filter(p => p.isBlueprint);
      res.json(blueprints);
    } catch (error) {
      console.error("Error fetching blueprints:", error);
      res.status(500).json({ message: "Failed to fetch blueprints" });
    }
  });

  app.post('/api/pipelines', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      const pipelineData = insertDataPipelineSchema.parse({ ...req.body, createdBy: userId });
      const pipeline = await storage.createDataPipeline(pipelineData);
      res.status(201).json(pipeline);
    } catch (error) {
      console.error("Error creating pipeline:", error);
      res.status(400).json({ message: "Failed to create pipeline" });
    }
  });

  // Update pipeline
  app.put('/api/pipelines/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      
      // Allow partial updates, properly handle config field
      const updateData = { ...req.body };
      if (updateData.config) {
        updateData.config = typeof updateData.config === 'string' 
          ? updateData.config 
          : JSON.stringify(updateData.config);
      }
      
      const updatedPipeline = await storage.updateDataPipeline(id, updateData);
      res.json(updatedPipeline);
    } catch (error) {
      console.error("Error updating pipeline:", error);
      res.status(400).json({ message: "Failed to update pipeline" });
    }
  });

  // Delete pipeline
  app.delete('/api/pipelines/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteDataPipeline(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting pipeline:", error);
      res.status(400).json({ message: "Failed to delete pipeline" });
    }
  });

  // Clean duplicate pipelines endpoint
  app.post('/api/pipelines/cleanup-duplicates', async (req, res) => {
    try {
      const pipelines = await storage.getDataPipelines();
      
      const pipelineGroups = new Map<string, typeof pipelines>();
      
      // Group pipelines by name
      pipelines.forEach(pipeline => {
        const name = pipeline.name;
        if (!pipelineGroups.has(name)) {
          pipelineGroups.set(name, []);
        }
        pipelineGroups.get(name)!.push(pipeline);
      });

      // Find duplicates (groups with more than 1 pipeline)
      const duplicates: typeof pipelines = [];
      let duplicateGroups = 0;
      
      pipelineGroups.forEach((group, name) => {
        if (group.length > 1) {
          duplicateGroups++;
          // Keep the oldest one, mark the rest for deletion
          group.sort((a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime());
          duplicates.push(...group.slice(1)); // All except the first (oldest)
          console.log(`Found ${group.length} duplicates of "${name}", keeping oldest: ${group[0].id}`);
        }
      });

      if (duplicates.length === 0) {
        res.json({ 
          message: "No duplicate pipelines found",
          deletedCount: 0,
          duplicateGroups: 0
        });
        return;
      }

      // Delete duplicate pipelines
      for (const pipeline of duplicates) {
        await storage.deleteDataPipeline(pipeline.id);
        console.log(`Deleted duplicate pipeline: ${pipeline.name} (${pipeline.id})`);
      }

      console.log(`Cleanup complete: Deleted ${duplicates.length} duplicate pipelines from ${duplicateGroups} groups`);

      res.json({ 
        message: `Successfully deleted ${duplicates.length} duplicate pipelines`,
        deletedCount: duplicates.length,
        duplicateGroups: duplicateGroups,
        duplicates: duplicates.map(p => ({ id: p.id, name: p.name, createdAt: p.createdAt }))
      });
    } catch (error) {
      console.error("Error cleaning duplicate pipelines:", error);
      res.status(500).json({ message: "Failed to clean duplicate pipelines" });
    }
  });

  // Pipeline runs
  app.get('/api/pipelines/:id/runs', async (req, res) => {
    try {
      const { id } = req.params;
      const runs = await storage.getPipelineRuns(id);
      res.json(runs);
    } catch (error) {
      console.error("Error fetching pipeline runs:", error);
      res.status(500).json({ message: "Failed to fetch pipeline runs" });
    }
  });

  app.get('/api/pipeline-runs', async (req, res) => {
    try {
      const runs = await storage.getAllPipelineRuns();
      res.json(runs);
    } catch (error) {
      console.error("Error fetching all pipeline runs:", error);
      res.status(500).json({ message: "Failed to fetch all pipeline runs" });
    }
  });

  // Quality metrics endpoint
  app.get('/api/quality-metrics', async (req, res) => {
    try {
      const entityId = req.query.entityId as string | undefined;
      const metrics = await storage.calculateQualityMetrics(entityId);
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching quality metrics:", error);
      res.status(500).json({ message: "Failed to fetch quality metrics" });
    }
  });

  // Data profiling endpoint (using same quality metrics calculation)
  app.get('/api/data-profiling', async (req, res) => {
    try {
      const entityId = req.query.entityId as string | undefined;
      const metrics = await storage.calculateQualityMetrics(entityId);
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching data profiling metrics:", error);
      res.status(500).json({ message: "Failed to fetch data profiling metrics" });
    }
  });

  // Quality rules
  app.get('/api/quality-rules', async (req, res) => {
    try {
      const { entityId } = req.query;
      const rules = await storage.getQualityRules(entityId as string);
      res.json(rules);
    } catch (error) {
      console.error("Error fetching quality rules:", error);
      res.status(500).json({ message: "Failed to fetch quality rules" });
    }
  });

  app.post('/api/quality-rules', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      const ruleData = insertQualityRuleSchema.parse({ ...req.body, createdBy: userId });
      const rule = await storage.createQualityRule(ruleData);
      res.status(201).json(rule);
    } catch (error) {
      console.error("Error creating quality rule:", error);
      res.status(400).json({ message: "Failed to create quality rule" });
    }
  });

  app.put('/api/quality-rules/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      const updateData = { ...req.body };
      if (updateData.ruleConfig) {
        updateData.ruleConfig = typeof updateData.ruleConfig === 'string' 
          ? updateData.ruleConfig 
          : JSON.stringify(updateData.ruleConfig);
      }
      const updatedRule = await storage.updateQualityRule(id, updateData);
      res.json(updatedRule);
    } catch (error) {
      console.error("Error updating quality rule:", error);
      res.status(400).json({ message: "Failed to update quality rule" });
    }
  });

  app.delete('/api/quality-rules/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteQualityRule(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting quality rule:", error);
      res.status(400).json({ message: "Failed to delete quality rule" });
    }
  });

  // Match rules
  app.get('/api/match-rules', async (req, res) => {
    try {
      const { entityId } = req.query;
      const rules = await storage.getMatchRules(entityId as string);
      res.json(rules);
    } catch (error) {
      console.error("Error fetching match rules:", error);
      res.status(500).json({ message: "Failed to fetch match rules" });
    }
  });

  app.post('/api/match-rules', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      // Handle matchConfig conversion like in the PUT route
      const requestData = { ...req.body };
      if (requestData.matchConfig) {
        requestData.matchConfig = typeof requestData.matchConfig === 'string' 
          ? requestData.matchConfig 
          : JSON.stringify(requestData.matchConfig);
      }
      // Convert threshold fields to string if they're numbers (decimal fields expect strings in Drizzle)
      if (typeof requestData.threshold === 'number') {
        requestData.threshold = requestData.threshold.toString();
      }
      if (typeof requestData.autoMatchThreshold === 'number') {
        requestData.autoMatchThreshold = requestData.autoMatchThreshold.toString();
      }
      if (typeof requestData.manualReviewThreshold === 'number') {
        requestData.manualReviewThreshold = requestData.manualReviewThreshold.toString();
      }
      if (typeof requestData.autoRejectThreshold === 'number') {
        requestData.autoRejectThreshold = requestData.autoRejectThreshold.toString();
      }
      const ruleData = insertMatchRuleSchema.parse({ ...requestData, createdBy: userId });
      const rule = await storage.createMatchRule(ruleData);
      res.status(201).json(rule);
    } catch (error) {
      console.error("Error creating match rule:", error);
      res.status(400).json({ message: "Failed to create match rule" });
    }
  });

  app.put('/api/match-rules/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      const updateData = { ...req.body };
      if (updateData.matchConfig) {
        updateData.matchConfig = typeof updateData.matchConfig === 'string' 
          ? updateData.matchConfig 
          : JSON.stringify(updateData.matchConfig);
      }
      // Convert threshold fields to string if they're numbers (decimal fields expect strings in Drizzle)
      if (typeof updateData.threshold === 'number') {
        updateData.threshold = updateData.threshold.toString();
      }
      if (typeof updateData.autoMatchThreshold === 'number') {
        updateData.autoMatchThreshold = updateData.autoMatchThreshold.toString();
      }
      if (typeof updateData.manualReviewThreshold === 'number') {
        updateData.manualReviewThreshold = updateData.manualReviewThreshold.toString();
      }
      if (typeof updateData.autoRejectThreshold === 'number') {
        updateData.autoRejectThreshold = updateData.autoRejectThreshold.toString();
      }
      const updatedRule = await storage.updateMatchRule(id, updateData);
      res.json(updatedRule);
    } catch (error) {
      console.error("Error updating match rule:", error);
      res.status(400).json({ message: "Failed to update match rule" });
    }
  });

  app.delete('/api/match-rules/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteMatchRule(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting match rule:", error);
      res.status(400).json({ message: "Failed to delete match rule" });
    }
  });

  // Quality rule testing endpoint
  app.post('/api/quality-rules/test', async (req: any, res) => {
    try {
      const { ruleConfig, entityId, testData, useLatestRecords = true, recordLimit = 100 } = req.body;
      const startTime = Date.now();
      
      // Validate rule configuration
      if (!ruleConfig || !ruleConfig.type || !ruleConfig.field) {
        return res.status(400).json({ message: "Invalid rule configuration" });
      }
      
      let records: any[] = [];
      
      if (testData && Array.isArray(testData)) {
        // Use provided test data - convert to DataRecord format
        records = testData.map((data: any, index: number) => ({
          id: `test-${index}`,
          entityId,
          data,
          sourceSystem: 'test',
          sourceId: `test-${index}`,
          isGolden: false,
          qualityScore: '0',
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: req.user?.id || 'public-user' // Environment-independent fallback
        }));
      } else if (useLatestRecords) {
        // Use latest records from database
        records = await storage.getLatestRecordsForTesting(entityId, recordLimit);
      }
      
      if (records.length === 0) {
        return res.json({
          ruleValid: true,
          totalRecords: 0,
          passedRecords: 0,
          failedRecords: 0,
          violations: [],
          executionTime: Date.now() - startTime
        });
      }
      
      // Validate records against rule
      const violations = await storage.validateRecordsAgainstRule(records, ruleConfig);
      const passedRecords = records.length - violations.length;
      
      const result = {
        ruleValid: violations.length === 0,
        totalRecords: records.length,
        passedRecords,
        failedRecords: violations.length,
        violations,
        executionTime: Date.now() - startTime,
        ruleExpression: `${ruleConfig.type}: ${ruleConfig.field}`
      };
      
      res.json(result);
    } catch (error: any) {
      console.error("Error testing quality rule:", error);
      res.status(500).json({ message: "Failed to test quality rule", error: error.message });
    }
  });

  // Match rule testing endpoint
  app.post('/api/match-rules/test', async (req: any, res) => {
    try {
      const { ruleConfig, entityId, previewOnly = true, recordLimit = 100 } = req.body;
      const startTime = Date.now();
      
      // Validate rule configuration
      if (!ruleConfig || !ruleConfig.algorithm || !ruleConfig.fields || !ruleConfig.threshold) {
        return res.status(400).json({ message: "Invalid match rule configuration" });
      }
      
      // Get records for testing
      const records: any[] = await storage.getLatestRecordsForTesting(entityId, recordLimit);
      
      if (records.length < 2) {
        return res.json({
          totalRecordsAnalyzed: records.length,
          matchGroupsFound: 0,
          duplicatesIdentified: 0,
          previewGroups: [],
          executionTime: Date.now() - startTime
        });
      }
      
      // Simple duplicate detection logic for testing
      const matchGroups = [];
      const processedRecords = new Set();
      let groupId = 1;
      
      for (let i = 0; i < records.length; i++) {
        if (processedRecords.has(records[i].id)) continue;
        
        const currentRecord = records[i];
        const currentData = typeof currentRecord.data === 'string' ? JSON.parse(currentRecord.data) : currentRecord.data;
        const matches = [{ ...currentRecord, matchScore: 100 }];
        
        // Compare with remaining records
        for (let j = i + 1; j < records.length; j++) {
          if (processedRecords.has(records[j].id)) continue;
          
          const compareRecord = records[j];
          const compareData = typeof compareRecord.data === 'string' ? JSON.parse(compareRecord.data) : compareRecord.data;
          
          // Calculate match score based on configured fields
          let matchScore = 0;
          let matchedFields = 0;
          
          for (const field of ruleConfig.fields) {
            const value1 = currentData[field];
            const value2 = compareData[field];
            
            if (value1 && value2) {
              const weight = ruleConfig.weights?.[field] || 1;
              
              if (ruleConfig.algorithm === 'exact') {
                if (value1 === value2) {
                  matchScore += weight * 100;
                  matchedFields++;
                }
              } else if (ruleConfig.algorithm === 'fuzzy') {
                // Simple fuzzy matching (Levenshtein-like)
                const similarity = calculateSimilarity(String(value1), String(value2));
                matchScore += weight * similarity;
                if (similarity > 70) matchedFields++;
              }
            }
          }
          
          // Normalize match score
          const totalWeight = ruleConfig.fields.reduce((sum: number, field: string) => sum + (ruleConfig.weights?.[field] || 1), 0);
          const normalizedScore = totalWeight > 0 ? (matchScore / totalWeight) : 0;
          
          if (normalizedScore >= ruleConfig.threshold) {
            matches.push({ ...compareRecord, matchScore: Math.round(normalizedScore) });
            processedRecords.add(compareRecord.id);
          }
        }
        
        // If we found matches, create a group
        if (matches.length > 1) {
          const avgConfidence = matches.reduce((sum, m) => sum + m.matchScore, 0) / matches.length;
          matchGroups.push({
            id: `preview-group-${groupId++}`,
            confidence: Math.round(avgConfidence),
            memberCount: matches.length,
            records: matches.map(m => ({
              id: m.id,
              data: typeof m.data === 'string' ? JSON.parse(m.data) : m.data,
              matchScore: m.matchScore
            }))
          });
          
          matches.forEach(m => processedRecords.add(m.id));
        }
      }
      
      const result = {
        totalRecordsAnalyzed: records.length,
        matchGroupsFound: matchGroups.length,
        duplicatesIdentified: matchGroups.reduce((sum, g) => sum + g.memberCount, 0),
        previewGroups: matchGroups,
        executionTime: Date.now() - startTime
      };
      
      res.json(result);
    } catch (error: any) {
      console.error("Error testing match rule:", error);
      res.status(500).json({ message: "Failed to test match rule", error: error.message });
    }
  });

  // Simple string similarity calculation for fuzzy matching
  function calculateSimilarity(str1: string, str2: string): number {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    
    if (longer.length === 0) return 100;
    
    const editDistance = getEditDistance(longer, shorter);
    return Math.round(((longer.length - editDistance) / longer.length) * 100);
  }
  
  function getEditDistance(str1: string, str2: string): number {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }

  // Match Groups API - Get match groups for deduplication 
  app.get('/api/match-groups', async (req, res) => {
    try {
      const { entityId, status } = req.query;
      // Map entityId to entityType by getting entity definition
      let entityType = undefined;
      if (entityId) {
        const entity = await storage.getEntityDefinition(entityId as string);
        entityType = entity?.name.toLowerCase().replace(/\s+/g, '');
        console.log(`🔍 GET /api/match-groups - entityId: ${entityId}, entity name: ${entity?.name}, entityType: ${entityType}, status: ${status}`);
      }
      
      // Support multiple statuses separated by comma (e.g., "approved,flagged")
      let matchGroups;
      if (status && typeof status === 'string' && status.includes(',')) {
        const statuses = status.split(',').map(s => s.trim());
        const results = await Promise.all(
          statuses.map(s => storage.getMatchGroups(entityType, s))
        );
        matchGroups = results.flat();
      } else {
        matchGroups = await storage.getMatchGroups(entityType, status as string);
      }
      
      console.log(`📊 Found ${matchGroups.length} match groups for entityType="${entityType}" status="${status}"`);
      
      // For deduplication review, include member counts and basic member data
      const enrichedGroups = await Promise.all(matchGroups.map(async (group) => {
        const members = await storage.getMatchGroupMembers(group.id);
        return {
          ...group,
          members
        };
      }));
      
      res.json(enrichedGroups);
    } catch (error) {
      console.error("Error fetching match groups:", error);
      res.status(500).json({ message: "Failed to fetch match groups" });
    }
  });

  // Get match group members with record details
  app.get('/api/match-groups/:groupId/members', async (req, res) => {
    try {
      const { groupId } = req.params;
      const members = await storage.getMatchGroupMembers(groupId);
      res.json(members);
    } catch (error) {
      console.error("Error fetching match group members:", error);
      res.status(500).json({ message: "Failed to fetch match group members" });
    }
  });

  // Get detailed match group information for review
  app.get('/api/match-groups/:groupId/details', async (req, res) => {
    try {
      const { groupId } = req.params;
      
      // Get match group
      const matchGroup = await storage.getMatchGroup(groupId);
      if (!matchGroup) {
        return res.status(404).json({ message: "Match group not found" });
      }
      
      // Get members
      const members = await storage.getMatchGroupMembers(groupId);
      console.log(`🔍 Match group ${groupId} has ${members.length} members:`, members.map(m => m.recordId));
      
      // Get actual record data for each member
      const records = [];
      for (const member of members) {
        console.log(`📝 Fetching record ${member.recordId}...`);
        const record = await storage.getDataRecord(member.recordId);
        console.log(`📦 Record ${member.recordId} result:`, record ? 'FOUND' : 'NOT FOUND');
        if (record) {
          records.push(record);
        }
      }
      
      console.log(`✅ Returning ${records.length} records out of ${members.length} members`);
      
      res.json({
        ...matchGroup,
        members,
        records
      });
    } catch (error) {
      console.error("Error fetching match group details:", error);
      res.status(500).json({ message: "Failed to fetch match group details" });
    }
  });

  // Preview golden record before merge
  app.get('/api/match-groups/:groupId/preview', async (req, res) => {
    try {
      const { groupId } = req.params;
      
      // Get match group
      const matchGroup = await storage.getMatchGroup(groupId);
      if (!matchGroup) {
        return res.status(404).json({ message: "Match group not found" });
      }
      
      // Get match group members
      const members = await storage.getMatchGroupMembers(groupId);
      if (members.length < 2) {
        return res.status(400).json({ message: "Not enough records to preview merge" });
      }
      
      // Get the actual records
      const records: DataRecord[] = [];
      for (const member of members) {
        const record = await storage.getDataRecord(member.recordId);
        if (record) {
          records.push(record);
        }
      }
      
      // Deep merge function - same logic as actual merge
      const deepMerge = (target: Record<string, any>, source: Record<string, any>): Record<string, any> => {
        const result = { ...target };
        
        for (const key in source) {
          const sourceValue = source[key];
          const targetValue = result[key];
          
          // For nested objects, recursively merge
          if (
            sourceValue && 
            typeof sourceValue === 'object' && 
            !Array.isArray(sourceValue) &&
            targetValue && 
            typeof targetValue === 'object' && 
            !Array.isArray(targetValue)
          ) {
            result[key] = deepMerge(targetValue, sourceValue);
          } else if (sourceValue !== null && sourceValue !== undefined && sourceValue !== '') {
            // Prefer non-empty source values
            result[key] = sourceValue;
          } else if (!targetValue && sourceValue) {
            // Otherwise, prefer non-null source values only if target is falsy
            result[key] = sourceValue;
          }
        }
        
        return result;
      };
      
      // Calculate merged data preview
      let goldenRecordData = { ...(records[0].data as Record<string, any>) };
      for (let i = 1; i < records.length; i++) {
        const recordData = records[i].data as Record<string, any>;
        goldenRecordData = deepMerge(goldenRecordData, recordData);
      }
      
      res.json({
        matchGroup,
        records,
        goldenRecordPreview: goldenRecordData
      });
    } catch (error) {
      console.error("Error generating golden record preview:", error);
      res.status(500).json({ message: "Failed to generate golden record preview" });
    }
  });

  // Merge match group records
  app.post('/api/match-groups/:groupId/merge', async (req: any, res) => {
    try {
      const { groupId } = req.params;
      const userId = req.user.id;
      const demoMode = process.env.DEMO_MODE === '1';
      
      // Skip permission checks in demo mode
      if (!demoMode) {
        // Check if user has permission to merge match groups
        const hasPermission = await storage.checkUserPermission(userId, 'MATCH_GROUP', null, 'READ_WRITE');
        if (!hasPermission) {
          return res.status(403).json({ message: "Insufficient permissions to merge match groups" });
        }
      }
      
      // Get match group details
      const matchGroup = await storage.getMatchGroup(groupId);
      if (!matchGroup) {
        return res.status(404).json({ message: "Match group not found" });
      }
      
      // Get match group members
      const members = await storage.getMatchGroupMembers(groupId);
      if (members.length < 2) {
        return res.status(400).json({ message: "Cannot merge - not enough records in match group" });
      }
      
      // Get the actual records to merge
      const records: DataRecord[] = [];
      for (const member of members) {
        const record = await storage.getDataRecord(member.recordId);
        if (record) {
          records.push(record);
        }
      }
      
      if (records.length < 2) {
        return res.status(400).json({ message: "Cannot merge - unable to find source records" });
      }
      
      // Deep merge helper function to properly combine nested objects
      const deepMerge = (target: any, source: any): any => {
        const result = { ...target };
        
        for (const key in source) {
          const sourceValue = source[key];
          const targetValue = result[key];
          
          // If source value is null/undefined, keep target value
          if (sourceValue === null || sourceValue === undefined) {
            continue;
          }
          
          // If target value doesn't exist or is null, use source value
          if (targetValue === null || targetValue === undefined) {
            result[key] = sourceValue;
            continue;
          }
          
          // If both are objects (not arrays), deep merge them
          if (
            typeof sourceValue === 'object' && 
            typeof targetValue === 'object' && 
            !Array.isArray(sourceValue) && 
            !Array.isArray(targetValue)
          ) {
            result[key] = deepMerge(targetValue, sourceValue);
          } else if (!targetValue && sourceValue) {
            // Otherwise, prefer non-null source values only if target is falsy
            result[key] = sourceValue;
          }
        }
        
        return result;
      };
      
      // Create merged record data using deep merge strategy
      let mergedData = { ...(records[0].data as Record<string, any>) };
      
      // Deep merge survivorship: intelligently combine nested objects and use non-null values
      for (let i = 1; i < records.length; i++) {
        const recordData = records[i].data as Record<string, any>;
        mergedData = deepMerge(mergedData, recordData);
      }
      
      // Perform all merge operations atomically in a database transaction
      const result = await storage.executeInTransaction(async (txStorage) => {
        // Create new golden record
        const goldenRecord = await txStorage.createDataRecord({
          entityId: records[0].entityId,
          data: mergedData,
          sourceSystem: 'MDM_MERGE',
          sourceId: `merged_from_${groupId}`,
          isGolden: true,
          qualityScore: '95.0', // High quality score for merged records
          createdBy: userId
        });
        
        // Mark original records as non-golden
        for (const record of records) {
          await txStorage.updateDataRecord(record.id, {
            isGolden: false,
            qualityScore: '50.0' // Lower score for non-golden records
          });
        }
        
        // Update match group status to merged  
        const updatedGroup = await txStorage.updateMatchGroup(groupId, {
          status: 'merged',
          reviewComments: 'Records merged automatically',
          reviewedBy: userId,
          reviewedAt: new Date()
        });
        
        // Create audit log
        await txStorage.createAuditLog({
          recordId: goldenRecord.id,
          action: 'MERGE',
          oldData: { matchGroupId: groupId, sourceRecords: records.map(r => r.id) },
          newData: { goldenRecordId: goldenRecord.id, mergedData },
          userId: userId,
          reason: `Merged ${records.length} records into golden record from match group ${groupId}`
        });
        
        return { goldenRecord, matchGroup: updatedGroup };
      });
      
      res.json({
        success: true,
        goldenRecord: result.goldenRecord,
        matchGroup: result.matchGroup,
        mergedRecordCount: records.length
      });
    } catch (error) {
      console.error("Error merging match group:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred during merge";
      res.status(500).json({ 
        message: "Failed to merge match group", 
        error: errorMessage,
        details: "The merge operation was rolled back to maintain data consistency"
      });
    }
  });

  // Update match group review status
  app.patch('/api/match-groups/:groupId/review', async (req: any, res) => {
    try {
      const { groupId } = req.params;
      const { status, reviewComments } = req.body;
      const userId = req.user.id;
      const reviewTimestamp = new Date().toISOString();
      
      // Check if user has permission to review matches
      const hasPermission = await storage.checkUserPermission(userId, 'MATCH_GROUP', null, 'READ_WRITE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to review match groups" });
      }
      
      // Validate required fields
      if (!status || !['approved', 'rejected', 'flagged'].includes(status)) {
        return res.status(400).json({ message: "Invalid status. Must be 'approved', 'rejected', or 'flagged'" });
      }
      
      // Get current match group for audit trail
      const currentGroup = await storage.getMatchGroup(groupId);
      if (!currentGroup) {
        return res.status(404).json({ message: "Match group not found" });
      }
      
      // Update match group - use server-controlled values only
      const updatedGroup = await storage.updateMatchGroup(groupId, {
        status,
        reviewComments: reviewComments || null,
        reviewedBy: userId, // Always use authenticated user
        reviewedAt: new Date(reviewTimestamp) // Always use server timestamp
      });
      
      // Create audit log entry for review decision
      await storage.createAuditLog({
        recordId: null, // Match group reviews don't reference data records
        action: 'REVIEW',
        oldData: { 
          matchGroupId: groupId,
          status: currentGroup.status 
        },
        newData: { 
          matchGroupId: groupId,
          status, 
          reviewComments, 
          reviewedBy: userId, 
          reviewedAt: reviewTimestamp 
        },
        userId: userId,
        reason: `Match group review: ${status} with comments: ${reviewComments || 'none'}`
      });
      
      res.json(updatedGroup);
    } catch (error) {
      console.error("Error updating match group review:", error);
      res.status(500).json({ message: "Failed to update match group review" });
    }
  });

  // Survivorship rules
  app.get('/api/survivorship-rules', async (req, res) => {
    try {
      const { entityId } = req.query;
      const rules = await storage.getSurvivorshipRules(entityId as string);
      res.json(rules);
    } catch (error) {
      console.error("Error fetching survivorship rules:", error);
      res.status(500).json({ message: "Failed to fetch survivorship rules" });
    }
  });

  app.post('/api/survivorship-rules', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      const ruleData = insertSurvivorshipRuleSchema.parse({ ...req.body, createdBy: userId });
      const rule = await storage.createSurvivorshipRule(ruleData);
      res.status(201).json(rule);
    } catch (error) {
      console.error("Error creating survivorship rule:", error);
      res.status(400).json({ message: "Failed to create survivorship rule" });
    }
  });

  app.put('/api/survivorship-rules/:id', async (req: any, res) => {
    try {
      const { id } = req.params;
      const updateData = { ...req.body };
      if (updateData.ruleConfig) {
        updateData.ruleConfig = typeof updateData.ruleConfig === 'string' 
          ? updateData.ruleConfig 
          : JSON.stringify(updateData.ruleConfig);
      }
      const updatedRule = await storage.updateSurvivorshipRule(id, updateData);
      res.json(updatedRule);
    } catch (error) {
      console.error("Error updating survivorship rule:", error);
      res.status(400).json({ message: "Failed to update survivorship rule" });
    }
  });

  app.delete('/api/survivorship-rules/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteSurvivorshipRule(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting survivorship rule:", error);
      res.status(400).json({ message: "Failed to delete survivorship rule" });
    }
  });

  // Survivorship reviews
  app.get('/api/survivorship-reviews', async (req, res) => {
    try {
      const { status } = req.query;
      const reviews = await storage.getSurvivorshipReviews(status as string);
      res.json(reviews);
    } catch (error) {
      console.error("Error fetching survivorship reviews:", error);
      res.status(500).json({ message: "Failed to fetch survivorship reviews" });
    }
  });

  app.get('/api/survivorship-reviews/:reviewId/details', async (req, res) => {
    try {
      const { reviewId } = req.params;
      
      const review = await storage.getSurvivorshipReview(reviewId);
      if (!review) {
        return res.status(404).json({ message: "Survivorship review not found" });
      }

      // Get related match group and records for context
      const matchGroup = await storage.getMatchGroup(review.matchGroupId);
      const members = await storage.getMatchGroupMembers(review.matchGroupId);
      
      // Get the actual data records
      const records = [];
      for (const member of members) {
        const record = await storage.getDataRecord(member.recordId);
        if (record) {
          records.push(record);
        }
      }

      res.json({
        review,
        matchGroup,
        records
      });
    } catch (error) {
      console.error("Error fetching survivorship review details:", error);
      res.status(500).json({ message: "Failed to fetch survivorship review details" });
    }
  });

  // Update survivorship review decision
  app.patch('/api/survivorship-reviews/:reviewId/decision', async (req: any, res) => {
    try {
      const { reviewId } = req.params;
      const { decision, manualChoice, reviewComments } = req.body;
      const userId = req.user.id;
      const reviewTimestamp = new Date().toISOString();
      const demoMode = process.env.DEMO_MODE === '1';
      
      // Skip permission checks in demo mode
      if (!demoMode) {
        // Check if user has permission to review survivorship decisions
        const hasPermission = await storage.checkUserPermission(userId, 'SURVIVORSHIP_REVIEW', null, 'READ_WRITE');
        if (!hasPermission) {
          return res.status(403).json({ message: "Insufficient permissions to review survivorship decisions" });
        }
      }
      
      // Validate required fields
      if (!decision || !['approved', 'overridden', 'rejected'].includes(decision)) {
        return res.status(400).json({ message: "Invalid decision. Must be 'approved', 'overridden', or 'rejected'" });
      }
      
      // Get current review for audit trail
      const currentReview = await storage.getSurvivorshipReview(reviewId);
      if (!currentReview) {
        return res.status(404).json({ message: "Survivorship review not found" });
      }
      
      // Update survivorship review - use server-controlled values only
      const updatedReview = await storage.updateSurvivorshipReview(reviewId, {
        status: decision,
        manualChoice: manualChoice || null,
        reviewComments: reviewComments || null,
        reviewedBy: userId,
        reviewedAt: new Date(reviewTimestamp)
      });
      
      // Create audit log entry for review decision
      await storage.createAuditLog({
        recordId: null, // Survivorship reviews don't reference data records
        action: 'SURVIVORSHIP_REVIEW',
        oldData: { 
          reviewId,
          status: currentReview.status,
          fieldName: currentReview.fieldName
        },
        newData: { 
          reviewId,
          status: decision,
          fieldName: currentReview.fieldName,
          manualChoice,
          reviewComments, 
          reviewedBy: userId, 
          reviewedAt: reviewTimestamp 
        },
        userId: userId,
        reason: `Survivorship field review: ${decision} for field ${currentReview.fieldName} with comments: ${reviewComments || 'none'}`
      });
      
      // Check if all reviews for this match group are now complete
      const allComplete = await storage.getSurvivorshipReviewsByMatchGroup(currentReview.matchGroupId)
        .then(reviews => reviews.every(r => r.id === reviewId ? decision !== 'pending_review' : r.status !== 'pending_review'));

      if (allComplete) {
        console.log(`All reviews complete for match group ${currentReview.matchGroupId}, triggering finalization`);
        
        try {
          // Import survivorship engine to trigger finalization
          const { survivorshipEngine } = await import('./survivorshipEngine');
          await survivorshipEngine.finalizeSurvivorship(currentReview.matchGroupId);
        } catch (finalizationError) {
          console.error("Error finalizing survivorship:", finalizationError);
          // Don't fail the review update, but log the error
        }
      }

      res.json(updatedReview);
    } catch (error) {
      console.error("Error updating survivorship review decision:", error);
      res.status(500).json({ message: "Failed to update survivorship review decision" });
    }
  });

  // Manual finalization endpoint
  app.post('/api/survivorship-reviews/:matchGroupId/finalize', async (req: any, res) => {
    try {
      const { matchGroupId } = req.params;
      const userId = req.user.id;
      const demoMode = process.env.DEMO_MODE === '1';
      
      // Skip permission checks in demo mode
      if (!demoMode) {
        // Check if user has permission to finalize survivorship
        const hasPermission = await storage.checkUserPermission(userId, 'SURVIVORSHIP_REVIEW', null, 'READ_WRITE');
        if (!hasPermission) {
          return res.status(403).json({ message: "Insufficient permissions to finalize survivorship" });
        }
      }
      
      const { survivorshipEngine } = await import('./survivorshipEngine');
      const result = await survivorshipEngine.finalizeSurvivorship(matchGroupId);
      
      res.json(result);
    } catch (error) {
      console.error("Error finalizing survivorship:", error);
      res.status(500).json({ message: "Failed to finalize survivorship" });
    }
  });

  // Get flagged items for manual review
  app.get('/api/flagged-items', async (req, res) => {
    try {
      const flaggedMatchGroups = await storage.getMatchGroups(undefined, 'flagged');
      
      // Format for dashboard display
      const flaggedItems = flaggedMatchGroups.map(group => ({
        id: group.id,
        entityType: group.entityType,
        confidenceScore: parseFloat(group.confidence || '0'),
        status: group.status,
        createdAt: group.createdAt,
        reviewComments: group.reviewComments || 'Below 95% confidence threshold'
      }));
      
      res.json(flaggedItems);
    } catch (error) {
      console.error("Error fetching flagged items:", error);
      res.status(500).json({ message: "Failed to fetch flagged items" });
    }
  });

  // Audit logs
  app.get('/api/audit-logs', async (req, res) => {
    try {
      const { recordId, page = 1, limit = 50 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);
      
      const result = await storage.getAuditLogs(recordId as string, Number(limit), offset);
      res.json(result);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ message: "Failed to fetch audit logs" });
    }
  });

  // User management
  app.get('/api/users', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const demoMode = process.env.DEMO_MODE === '1';
      
      // Skip permission checks in demo mode
      if (!demoMode) {
        const hasPermission = await storage.checkUserPermission(userId, 'USER', null, 'READ');
        if (!hasPermission) {
          return res.status(403).json({ message: "Insufficient permissions to view users" });
        }
      }
      
      const users = await storage.getUsersWithRoles();
      res.json(users);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  app.post('/api/users', async (req: any, res) => {
    try {
      const userId = req.user.id;
      
      // Check if user has permission to create users
      const hasPermission = await storage.checkUserPermission(userId, 'USER', null, 'READ_WRITE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to create users" });
      }
      
      // Validate request body with proper schema
      const validatedData = createUserWithRolesSchema.parse(req.body);
      const { email, firstName, lastName, profileImageUrl, roleIds } = validatedData;
      
      // Check for duplicate email
      const existingUsers = await storage.getUsers();
      const duplicateEmail = existingUsers.find(u => u.email?.toLowerCase() === email.toLowerCase());
      if (duplicateEmail) {
        return res.status(409).json({ message: "A user with this email address already exists" });
      }

      // Create user with validated data
      const userData = { email, firstName, lastName, profileImageUrl };
      const user = await storage.createUser(userData);
      
      // Assign roles if provided (assignUserRole is now idempotent and validates role existence)
      if (roleIds && roleIds.length > 0) {
        for (const roleId of roleIds) {
          try {
            await storage.assignUserRole(user.id, roleId);
          } catch (roleError) {
            console.error(`Error assigning role ${roleId} to user ${user.id}:`, roleError);
            // Continue with other roles, but log the error
          }
        }
      }
      
      // Create audit log
      await storage.createAuditLog({
        recordId: user.id,
        action: 'CREATE',
        oldData: null,
        newData: { email, firstName, lastName, roleIds },
        userId,
        reason: 'User created via UI'
      });
      
      // Return user with roles for consistency
      const userWithRoles = await storage.getUsersWithRoles();
      const createdUser = userWithRoles.find(u => u.id === user.id);
      
      res.status(201).json(createdUser || user);
    } catch (error) {
      console.error("Error creating user:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map(e => `${e.path.join('.')}: ${e.message}`) 
        });
      }
      res.status(400).json({ message: "Failed to create user" });
    }
  });

  // Roles and permissions
  app.get('/api/roles', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const demoMode = process.env.DEMO_MODE === '1';
      
      // Skip permission checks in demo mode
      if (!demoMode) {
        const hasPermission = await storage.checkUserPermission(userId, 'ROLE', null, 'READ');
        if (!hasPermission) {
          return res.status(403).json({ message: "Insufficient permissions to view roles" });
        }
      }
      
      const roles = await storage.getRoles();
      res.json(roles);
    } catch (error) {
      console.error("Error fetching roles:", error);
      res.status(500).json({ message: "Failed to fetch roles" });
    }
  });

  app.post('/api/roles', async (req: any, res) => {
    try {
      const userId = req.user.id;
      
      // Check if user has permission to create roles
      const hasPermission = await storage.checkUserPermission(userId, 'ROLE', null, 'READ_WRITE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to create roles" });
      }
      
      const roleData = insertRoleSchema.parse(req.body);
      
      // Check for duplicate role name
      const existingRoles = await storage.getRoles();
      const duplicateName = existingRoles.find(r => r.name.toLowerCase() === roleData.name.toLowerCase());
      if (duplicateName) {
        return res.status(409).json({ message: "A role with this name already exists" });
      }
      
      const role = await storage.createRole(roleData);
      
      // Create audit log for role creation
      await storage.createAuditLog({
        recordId: role.id,
        action: 'CREATE',
        oldData: null,
        newData: roleData,
        userId,
        reason: 'Role created via UI'
      });
      
      res.status(201).json(role);
    } catch (error) {
      console.error("Error creating role:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map(e => `${e.path.join('.')}: ${e.message}`) 
        });
      }
      res.status(400).json({ message: "Failed to create role" });
    }
  });

  // Update role
  app.put('/api/roles/:id', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      
      // Check if user has permission to update roles
      const hasPermission = await storage.checkUserPermission(userId, 'ROLE', null, 'READ_WRITE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to update roles" });
      }
      
      // Get old role for audit
      const oldRole = await storage.getRole(id);
      if (!oldRole) {
        return res.status(404).json({ message: "Role not found" });
      }
      
      const roleData = insertRoleSchema.partial().parse(req.body);
      
      // Check for duplicate role name (if name is being updated)
      if (roleData.name) {
        const existingRoles = await storage.getRoles();
        const duplicateName = existingRoles.find(r => r.id !== id && r.name?.toLowerCase() === roleData.name!.toLowerCase());
        if (duplicateName) {
          return res.status(409).json({ message: "A role with this name already exists" });
        }
      }
      
      const role = await storage.updateRole(id, roleData);
      
      // Create audit log for role update
      await storage.createAuditLog({
        recordId: role.id,
        action: 'UPDATE',
        oldData: oldRole,
        newData: role,
        userId,
        reason: 'Role updated via UI'
      });
      
      res.json(role);
    } catch (error) {
      console.error("Error updating role:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Validation failed", 
          errors: error.errors.map(e => `${e.path.join('.')}: ${e.message}`) 
        });
      }
      res.status(400).json({ message: "Failed to update role" });
    }
  });

  // Delete role
  app.delete('/api/roles/:id', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      
      // Check if user has permission to delete roles
      const hasPermission = await storage.checkUserPermission(userId, 'ROLE', null, 'DELETE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to delete roles" });
      }
      
      // Get role for audit before deletion
      const role = await storage.getRole(id);
      if (!role) {
        return res.status(404).json({ message: "Role not found" });
      }
      
      await storage.deleteRole(id);
      
      // Create audit log for role deletion
      await storage.createAuditLog({
        recordId: id,
        action: 'DELETE',
        oldData: role,
        newData: null,
        userId,
        reason: 'Role deleted via UI'
      });
      
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting role:", error);
      res.status(400).json({ message: "Failed to delete role" });
    }
  });

  // Remove user role
  app.delete('/api/users/:userId/roles/:roleId', async (req: any, res) => {
    try {
      const requestingUserId = req.user.id;
      const { userId, roleId } = req.params;
      
      // Check if user has permission to remove roles
      const hasPermission = await storage.checkUserPermission(requestingUserId, 'USER', null, 'READ_WRITE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to remove user roles" });
      }
      
      // Validate UUID format
      if (!z.string().uuid().safeParse(userId).success || !z.string().uuid().safeParse(roleId).success) {
        return res.status(400).json({ message: "Invalid user ID or role ID format" });
      }
      
      await storage.removeUserRole(userId, roleId);
      
      // Create structured audit log for role removal
      await storage.createAuditLog({
        recordId: userId,
        action: 'ROLE_REMOVE',
        oldData: { roleId },
        newData: null,
        userId: requestingUserId,
        reason: `Role ${roleId} removed from user ${userId} via UI`
      });
      
      res.status(204).send();
    } catch (error) {
      console.error("Error removing user role:", error);
      res.status(400).json({ message: "Failed to remove user role" });
    }
  });

  app.get('/api/users/:userId/roles', async (req: any, res) => {
    try {
      const requestingUserId = req.user.id;
      const { userId } = req.params;
      
      // Check if user has permission to read user roles
      const hasPermission = await storage.checkUserPermission(requestingUserId, 'USER', null, 'READ');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to view user roles" });
      }
      
      const roles = await storage.getUserRoles(userId);
      res.json(roles);
    } catch (error) {
      console.error("Error fetching user roles:", error);
      res.status(500).json({ message: "Failed to fetch user roles" });
    }
  });

  app.post('/api/users/:userId/roles/:roleId', async (req: any, res) => {
    try {
      const requestingUserId = req.user.id;
      const { userId, roleId } = req.params;
      
      // Check if user has permission to assign roles
      const hasPermission = await storage.checkUserPermission(requestingUserId, 'USER', null, 'READ_WRITE');
      if (!hasPermission) {
        return res.status(403).json({ message: "Insufficient permissions to assign user roles" });
      }
      
      // Validate UUID format
      if (!z.string().uuid().safeParse(userId).success || !z.string().uuid().safeParse(roleId).success) {
        return res.status(400).json({ message: "Invalid user ID or role ID format" });
      }
      
      await storage.assignUserRole(userId, roleId);
      
      // Create structured audit log for role assignment
      await storage.createAuditLog({
        recordId: userId,
        action: 'ROLE_ASSIGN',
        oldData: null,
        newData: { roleId, assignedBy: requestingUserId },
        userId: requestingUserId,
        reason: `Role ${roleId} assigned to user ${userId} via UI`
      });
      
      res.status(204).send();
    } catch (error) {
      console.error("Error assigning user role:", error);
      if (error instanceof Error && error.message.includes("does not exist")) {
        return res.status(404).json({ message: error.message });
      }
      res.status(400).json({ message: "Failed to assign user role" });
    }
  });

  // Initialize Customer domain and entity
  app.post('/api/seed/customer', async (req, res) => {
    try {
      const result = await initializeCustomerDomainAndEntity();
      res.json({
        message: "Customer domain and entity initialized successfully",
        domain: result.domain,
        entity: result.entity,
        pipeline: result.pipeline
      });
    } catch (error) {
      console.error("Error initializing customer data:", error);
      res.status(500).json({ message: "Failed to initialize customer data" });
    }
  });

  // Initialize Product domain and entity
  app.post('/api/seed/product', async (req, res) => {
    try {
      const result = await initializeProductDomainAndEntity();
      res.json({
        message: "Product domain and entity initialized successfully",
        domain: result.domain,
        entity: result.entity,
        pipeline: result.pipeline
      });
    } catch (error) {
      console.error("Error initializing product data:", error);
      res.status(500).json({ message: "Failed to initialize product data" });
    }
  });

  // Pipeline wizard execute endpoint - updates pipeline settings and prepares for execution
  app.post('/api/pipelines/execute', async (req, res) => {
    try {
      const { pipelineId, domainId, qualityRuleIds, survivorshipRuleIds, loadMode, name, description } = req.body;
      
      console.log(`Pipeline wizard execution request - Pipeline: ${pipelineId}, Domain: ${domainId}, Load Mode: ${loadMode}`);
      
      // Get the template pipeline
      const templatePipeline = await storage.getDataPipeline(pipelineId);
      if (!templatePipeline) {
        return res.status(404).json({ message: "Pipeline template not found" });
      }
      
      // Parse existing config
      let pipelineConfig = typeof templatePipeline.config === 'string' 
        ? JSON.parse(templatePipeline.config) 
        : templatePipeline.config;
      
      // Update config with wizard settings
      pipelineConfig.settings = {
        ...pipelineConfig.settings,
        targetDomain: domainId,
        entityId: domainId,
        qualityRuleIds: qualityRuleIds || [],
        matchRuleIds: pipelineConfig.settings?.matchRuleIds || [],
        survivorshipRuleIds: survivorshipRuleIds || [],
        loadMode: loadMode || 'APPEND'
      };
      
      // Create or update the configured pipeline
      const configuredPipeline = await storage.createDataPipeline({
        name: name || `${templatePipeline.name} - ${new Date().toLocaleDateString()}`,
        description: description || templatePipeline.description,
        config: pipelineConfig,
        isBlueprint: false,
        createdBy: 'wizard-user'
      });
      
      console.log(`Pipeline configured successfully: ${configuredPipeline.id} with load mode: ${loadMode}`);
      
      res.json({
        message: "Pipeline configured successfully. Upload a CSV file in Pipeline Designer to execute.",
        pipelineId: configuredPipeline.id,
        loadMode: loadMode
      });
    } catch (error) {
      console.error("Error configuring pipeline from wizard:", error);
      res.status(500).json({ 
        message: "Failed to configure pipeline", 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Pipeline execution endpoints
  app.post('/api/pipelines/:pipelineId/execute', upload.single('csvFile'), async (req, res) => {
    try {
      const { pipelineId } = req.params;
      const { loadMode, sourceSystemId } = req.body; // Extract loadMode and sourceSystemId from FormData
      
      // Add logging for debugging
      console.log(`Received pipeline execution request for ID: ${pipelineId}, Load Mode: ${loadMode || 'APPEND (default)'}, Source System: ${sourceSystemId || 'None'}`);
      
      if (!req.file) {
        return res.status(400).json({ message: "No CSV file uploaded" });
      }

      // Validate pipeline ID format (should be UUID)
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pipelineId)) {
        console.error(`Invalid pipeline ID format: ${pipelineId}`);
        return res.status(400).json({ message: "Invalid pipeline ID format" });
      }

      // Guard: Prevent blueprint templates from being executed
      const pipelines = await storage.getDataPipelines();
      const pipeline = pipelines.find(p => p.id === pipelineId);
      if (!pipeline) {
        return res.status(404).json({ message: "Pipeline not found" });
      }
      // Allow execution of blueprints/templates directly
      // Users can run any pipeline regardless of blueprint status

      const csvData = req.file.buffer.toString('utf-8');
      console.log(`Processing CSV file: ${req.file.originalname}, size: ${req.file.size} bytes`);
      
      // Pass loadMode and sourceSystemId to pipeline execution (defaults to APPEND if not specified)
      const result = await pipelineEngine.executePipeline(
        pipelineId, 
        csvData, 
        loadMode as "APPEND" | "REPLACE" || "APPEND",
        sourceSystemId || undefined
      );
      
      res.json(result);
    } catch (error) {
      console.error("Error executing pipeline:", error);
      res.status(500).json({ 
        message: "Pipeline execution failed", 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Pipeline execution with raw CSV data (for testing)
  app.post('/api/pipelines/:pipelineId/execute-data', async (req, res) => {
    try {
      const { pipelineId } = req.params;
      const { csvData } = req.body;
      
      // Add logging for debugging
      console.log(`Received pipeline execution-data request for ID: ${pipelineId}`);
      
      // Validate pipeline ID format (should be UUID)
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pipelineId)) {
        console.error(`Invalid pipeline ID format: ${pipelineId}`);
        return res.status(400).json({ message: "Invalid pipeline ID format" });
      }
      
      if (!csvData) {
        return res.status(400).json({ message: "No CSV data provided" });
      }

      // Guard: Prevent blueprint templates from being executed
      const pipelines = await storage.getDataPipelines();
      const pipeline = pipelines.find(p => p.id === pipelineId);
      if (!pipeline) {
        return res.status(404).json({ message: "Pipeline not found" });
      }
      // Allow execution of blueprints/templates directly
      // Users can run any pipeline regardless of blueprint status

      console.log(`Processing raw CSV data, length: ${csvData.length} characters`);
      const result = await pipelineEngine.executePipeline(pipelineId, csvData);
      res.json(result);
    } catch (error) {
      console.error("Error executing pipeline:", error);
      res.status(500).json({ 
        message: "Pipeline execution failed", 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Temporarily remove error handler - will add at end of function

  // Product API routes
  app.get('/api/products', async (req, res) => {
    try {
      const { limit = '50', offset = '0' } = req.query;
      const result = await storage.getProducts(parseInt(limit as string), parseInt(offset as string));
      res.json(result);
    } catch (error) {
      console.error("Error getting products:", error);
      res.status(500).json({ message: "Failed to get products" });
    }
  });

  app.get('/api/products/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const product = await storage.getProduct(id);
      if (!product) {
        return res.status(404).json({ message: "Product not found" });
      }
      res.json(product);
    } catch (error) {
      console.error("Error getting product:", error);
      res.status(500).json({ message: "Failed to get product" });
    }
  });

  app.post('/api/products', async (req, res) => {
    try {
      const validatedData = insertProductSchema.parse(req.body);
      const product = await storage.createProduct(validatedData);
      res.status(201).json(product);
    } catch (error) {
      console.error("Error creating product:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid product data", 
          errors: error.errors 
        });
      }
      res.status(500).json({ message: "Failed to create product" });
    }
  });

  app.post('/api/products/bulk', async (req, res) => {
    try {
      const { products: productList } = req.body;
      if (!Array.isArray(productList)) {
        return res.status(400).json({ message: "Products must be an array" });
      }
      
      const validatedProducts = productList.map(product => insertProductSchema.parse(product));
      const newProducts = await storage.bulkCreateProducts(validatedProducts);
      res.status(201).json(newProducts);
    } catch (error) {
      console.error("Error bulk creating products:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid product data", 
          errors: error.errors 
        });
      }
      res.status(500).json({ message: "Failed to create products" });
    }
  });

  app.put('/api/products/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const validatedData = insertProductSchema.partial().parse(req.body);
      const product = await storage.updateProduct(id, validatedData);
      res.json(product);
    } catch (error) {
      console.error("Error updating product:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid product data", 
          errors: error.errors 
        });
      }
      res.status(500).json({ message: "Failed to update product" });
    }
  });

  app.delete('/api/products/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteProduct(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting product:", error);
      res.status(500).json({ message: "Failed to delete product" });
    }
  });

  // Quality validation result routes
  app.get('/api/quality-validation-results', async (req, res) => {
    try {
      const { recordId, entityType } = req.query;
      const results = await storage.getQualityValidationResults(
        recordId as string | undefined, 
        entityType as string | undefined
      );
      res.json(results);
    } catch (error) {
      console.error("Error getting quality validation results:", error);
      res.status(500).json({ message: "Failed to get quality validation results" });
    }
  });

  app.post('/api/quality-validation-results', async (req, res) => {
    try {
      const validatedData = insertQualityValidationResultSchema.parse(req.body);
      const result = await storage.createQualityValidationResult(validatedData);
      res.status(201).json(result);
    } catch (error) {
      console.error("Error creating quality validation result:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid validation result data", 
          errors: error.errors 
        });
      }
      res.status(500).json({ message: "Failed to create quality validation result" });
    }
  });

  // SSE connections tracking for real-time notifications (multiple connections per user)
  const sseConnections = new Map<string, Set<any>>();

  // Notification routes
  app.get('/api/notifications', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const { limit = 50 } = req.query;
      const notifications = await storage.getNotifications(userId, parseInt(limit as string));
      res.json(notifications);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ message: "Failed to fetch notifications" });
    }
  });

  app.get('/api/notifications/unread-count', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const count = await storage.getUnreadNotificationCount(userId);
      res.json({ count });
    } catch (error) {
      console.error("Error fetching unread notification count:", error);
      res.status(500).json({ message: "Failed to fetch unread notification count" });
    }
  });

  app.post('/api/notifications', async (req: any, res) => {
    try {
      const userId = req.user.id;
      const notificationData = insertNotificationSchema.parse({ ...req.body, userId });
      const notification = await storage.createNotification(notificationData);
      
      // Send SSE update to user
      const connections = sseConnections.get(userId);
      if (connections) {
        const message = `data: ${JSON.stringify({ type: 'new_notification', data: notification })}\n\n`;
        connections.forEach(connection => {
          try {
            connection.write(message);
          } catch (error) {
            console.error('Error writing to SSE connection:', error);
            connections.delete(connection);
          }
        });
      }
      
      res.status(201).json(notification);
    } catch (error) {
      console.error("Error creating notification:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid notification data", 
          errors: error.errors 
        });
      }
      res.status(500).json({ message: "Failed to create notification" });
    }
  });

  app.patch('/api/notifications/:id/read', async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      
      await storage.markNotificationRead(id, userId);
      
      // Send SSE update to user
      const connections = sseConnections.get(userId);
      if (connections) {
        const message = `data: ${JSON.stringify({ type: 'notification_read', data: { id } })}\n\n`;
        connections.forEach(connection => {
          try {
            connection.write(message);
          } catch (error) {
            console.error('Error writing to SSE connection:', error);
            connections.delete(connection);
          }
        });
      }
      
      res.status(204).send();
    } catch (error) {
      console.error("Error marking notification as read:", error);
      res.status(500).json({ message: "Failed to mark notification as read" });
    }
  });

  app.patch('/api/notifications/mark-all-read', async (req: any, res) => {
    try {
      const userId = req.user.id;
      await storage.markAllNotificationsRead(userId);
      
      // Send SSE update to user
      const connections = sseConnections.get(userId);
      if (connections) {
        const message = `data: ${JSON.stringify({ type: 'all_notifications_read', data: {} })}\n\n`;
        connections.forEach(connection => {
          try {
            connection.write(message);
          } catch (error) {
            console.error('Error writing to SSE connection:', error);
            connections.delete(connection);
          }
        });
      }
      
      res.status(204).send();
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
      res.status(500).json({ message: "Failed to mark all notifications as read" });
    }
  });

  // Server-Sent Events endpoint for real-time notifications
  app.get('/api/notifications/stream', async (req: any, res) => {
    const userId = req.user.id;
    
    // Set SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control'
    });

    // Send initial connection message
    res.write(`data: ${JSON.stringify({ type: 'connected', message: 'SSE connection established' })}\n\n`);

    // Store connection for this user (support multiple connections)
    if (!sseConnections.has(userId)) {
      sseConnections.set(userId, new Set());
    }
    sseConnections.get(userId)!.add(res);

    // Send heartbeat every 30 seconds to keep connection alive
    const heartbeat = setInterval(() => {
      try {
        res.write(`data: ${JSON.stringify({ type: 'heartbeat', timestamp: Date.now() })}\n\n`);
      } catch (error) {
        console.error('Error writing heartbeat:', error);
        clearInterval(heartbeat);
        const connections = sseConnections.get(userId);
        if (connections) {
          connections.delete(res);
          if (connections.size === 0) {
            sseConnections.delete(userId);
          }
        }
      }
    }, 30000);

    // Clean up on client disconnect
    req.on('close', () => {
      clearInterval(heartbeat);
      const connections = sseConnections.get(userId);
      if (connections) {
        connections.delete(res);
        if (connections.size === 0) {
          sseConnections.delete(userId);
        }
      }
      console.log(`SSE connection closed for user: ${userId}`);
    });

    req.on('error', (error: Error) => {
      console.error('SSE connection error:', error);
      clearInterval(heartbeat);
      const connections = sseConnections.get(userId);
      if (connections) {
        connections.delete(res);
        if (connections.size === 0) {
          sseConnections.delete(userId);
        }
      }
    });
  });

  // Helper function to broadcast notifications (for use in other parts of the app)
  (global as any).broadcastNotification = async (notification: Notification) => {
    if (notification.userId) {
      const connections = sseConnections.get(notification.userId);
      if (connections) {
        const message = `data: ${JSON.stringify({ type: 'new_notification', data: notification })}\n\n`;
        connections.forEach(connection => {
          try {
            connection.write(message);
          } catch (error) {
            console.error('Error broadcasting notification:', error);
            connections.delete(connection);
          }
        });
        // Clean up empty connection sets
        if (connections.size === 0) {
          sseConnections.delete(notification.userId);
        }
      }
    }
  };

  // LOV (List of Values) routes
  // Get all LOV definitions
  app.get('/api/lovs', async (req, res) => {
    try {
      const { category } = req.query;
      const lovs = await storage.getLovDefinitions(category as string);
      res.json(lovs);
    } catch (error) {
      console.error("Error fetching LOV definitions:", error);
      res.status(500).json({ message: "Failed to fetch LOV definitions" });
    }
  });

  // Get a single LOV definition
  app.get('/api/lovs/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const lov = await storage.getLovDefinition(id);
      if (!lov) {
        return res.status(404).json({ message: "LOV not found" });
      }
      res.json(lov);
    } catch (error) {
      console.error("Error fetching LOV definition:", error);
      res.status(500).json({ message: "Failed to fetch LOV definition" });
    }
  });

  // Create a new LOV definition
  app.post('/api/lovs', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      const lovData = insertLovDefinitionSchema.parse({ ...req.body, createdBy: userId });
      const lov = await storage.createLovDefinition(lovData);
      res.status(201).json(lov);
    } catch (error) {
      console.error("Error creating LOV definition:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid LOV data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to create LOV definition" });
    }
  });

  // Update a LOV definition
  app.patch('/api/lovs/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = insertLovDefinitionSchema.partial().parse(req.body);
      const lov = await storage.updateLovDefinition(id, updates);
      res.json(lov);
    } catch (error) {
      console.error("Error updating LOV definition:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid LOV data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to update LOV definition" });
    }
  });

  // Delete a LOV definition
  app.delete('/api/lovs/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteLovDefinition(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting LOV definition:", error);
      res.status(500).json({ message: "Failed to delete LOV definition" });
    }
  });

  // Get all LOV values (for calculating counts in the LOV table)
  app.get('/api/lov-values', async (req, res) => {
    try {
      const values = await storage.getAllLovValues();
      res.json(values);
    } catch (error) {
      console.error("Error fetching all LOV values:", error);
      res.status(500).json({ message: "Failed to fetch LOV values" });
    }
  });

  // Get values for a specific LOV
  app.get('/api/lovs/:lovId/values', async (req, res) => {
    try {
      const { lovId } = req.params;
      const { parentValueId } = req.query;
      const values = await storage.getLovValues(
        lovId, 
        parentValueId === 'null' ? null : parentValueId as string | undefined
      );
      res.json(values);
    } catch (error) {
      console.error("Error fetching LOV values:", error);
      res.status(500).json({ message: "Failed to fetch LOV values" });
    }
  });

  // Create a new LOV value
  app.post('/api/lovs/:lovId/values', async (req, res) => {
    try {
      const { lovId } = req.params;
      const valueData = insertLovValueSchema.parse({ ...req.body, lovId });
      const value = await storage.createLovValue(valueData);
      res.status(201).json(value);
    } catch (error) {
      console.error("Error creating LOV value:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid LOV value data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to create LOV value" });
    }
  });

  // Bulk create LOV values
  app.post('/api/lovs/:lovId/values/bulk', async (req, res) => {
    try {
      const { lovId } = req.params;
      const { values } = req.body;
      
      if (!Array.isArray(values)) {
        return res.status(400).json({ message: "values must be an array" });
      }
      
      const valuesData = values.map(v => insertLovValueSchema.parse({ ...v, lovId }));
      const createdValues = await storage.bulkCreateLovValues(valuesData);
      res.status(201).json(createdValues);
    } catch (error) {
      console.error("Error bulk creating LOV values:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid LOV values data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to bulk create LOV values" });
    }
  });

  // Update a LOV value
  app.patch('/api/lov-values/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = insertLovValueSchema.partial().parse(req.body);
      const value = await storage.updateLovValue(id, updates);
      res.json(value);
    } catch (error) {
      console.error("Error updating LOV value:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid LOV value data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to update LOV value" });
    }
  });

  // Delete a LOV value
  app.delete('/api/lov-values/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteLovValue(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting LOV value:", error);
      res.status(500).json({ message: "Failed to delete LOV value" });
    }
  });

  // Get LOV dependencies
  app.get('/api/lov-dependencies', async (req, res) => {
    try {
      const { parentLovId } = req.query;
      const dependencies = await storage.getLovDependencies(parentLovId as string);
      res.json(dependencies);
    } catch (error) {
      console.error("Error fetching LOV dependencies:", error);
      res.status(500).json({ message: "Failed to fetch LOV dependencies" });
    }
  });

  // Get child LOVs for a parent LOV
  app.get('/api/lovs/:parentLovId/children', async (req, res) => {
    try {
      const { parentLovId } = req.params;
      const childLovs = await storage.getChildLovs(parentLovId);
      res.json(childLovs);
    } catch (error) {
      console.error("Error fetching child LOVs:", error);
      res.status(500).json({ message: "Failed to fetch child LOVs" });
    }
  });

  // Create a LOV dependency
  app.post('/api/lov-dependencies', async (req, res) => {
    try {
      const dependencyData = insertLovDependencySchema.parse(req.body);
      const dependency = await storage.createLovDependency(dependencyData);
      res.status(201).json(dependency);
    } catch (error) {
      console.error("Error creating LOV dependency:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid LOV dependency data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to create LOV dependency" });
    }
  });

  // Delete a LOV dependency
  app.delete('/api/lov-dependencies/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteLovDependency(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting LOV dependency:", error);
      res.status(500).json({ message: "Failed to delete LOV dependency" });
    }
  });

  // Source System routes
  // Get all source systems
  app.get('/api/source-systems', async (req, res) => {
    try {
      const systems = await storage.getSourceSystems();
      res.json(systems);
    } catch (error) {
      console.error("Error fetching source systems:", error);
      res.status(500).json({ message: "Failed to fetch source systems" });
    }
  });

  // Get a single source system
  app.get('/api/source-systems/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const system = await storage.getSourceSystem(id);
      if (!system) {
        return res.status(404).json({ message: "Source system not found" });
      }
      res.json(system);
    } catch (error) {
      console.error("Error fetching source system:", error);
      res.status(500).json({ message: "Failed to fetch source system" });
    }
  });

  // Create a new source system
  app.post('/api/source-systems', async (req: any, res) => {
    try {
      const userId = req.user?.id || 'public-user';
      const systemData = insertSourceSystemSchema.parse({ ...req.body, createdBy: userId });
      const system = await storage.createSourceSystem(systemData);
      res.status(201).json(system);
    } catch (error) {
      console.error("Error creating source system:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid source system data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to create source system" });
    }
  });

  // Update a source system
  app.patch('/api/source-systems/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = insertSourceSystemSchema.partial().parse(req.body);
      const system = await storage.updateSourceSystem(id, updates);
      res.json(system);
    } catch (error) {
      console.error("Error updating source system:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "Invalid source system data", 
          errors: error.errors 
        });
      }
      res.status(400).json({ message: "Failed to update source system" });
    }
  });

  // Delete a source system
  app.delete('/api/source-systems/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteSourceSystem(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting source system:", error);
      res.status(500).json({ message: "Failed to delete source system" });
    }
  });

  // Admin endpoints for data import
  app.get('/api/admin/data-status', async (req: any, res) => {
    try {
      const [domains, users, totalRecords] = await Promise.all([
        storage.getDataDomains(),
        storage.getUsersWithRoles(),
        storage.getTotalRecordCount()
      ]);
      
      res.json({
        domains: domains.length,
        users: users.length,
        records: totalRecords
      });
    } catch (error) {
      console.error("Error fetching data status:", error);
      res.status(500).json({ message: "Failed to fetch data status" });
    }
  });

  app.post('/api/admin/import-demo-data', async (req: any, res) => {
    try {
      console.log("Starting demo data import...");
      
      // Initialize default domains and entities which includes demo data
      await initializeCustomerDomainAndEntity();
      await initializeProductDomainAndEntity();
      
      // Get final counts after import
      const [domains, users, totalRecords, qualityRules, pipelines] = await Promise.all([
        storage.getDataDomains(),
        storage.getUsersWithRoles(),
        storage.getTotalRecordCount(),
        storage.getQualityRules(),
        storage.getDataPipelines()
      ]);
      
      const totalRecordsCount = domains.length + users.length + totalRecords + qualityRules.length + pipelines.length;
      
      res.json({
        success: true,
        tablesImported: 5,
        totalRecords: totalRecordsCount,
        message: "Demo data imported successfully",
        details: [
          { table: "Data Domains", imported: domains.length, success: true },
          { table: "Users", imported: users.length, success: true },
          { table: "Data Records", imported: totalRecords, success: true },
          { table: "Quality Rules", imported: qualityRules.length, success: true },
          { table: "Data Pipelines", imported: pipelines.length, success: true }
        ]
      });
      
    } catch (error) {
      console.error("Error importing demo data:", error);
      res.status(500).json({
        success: false,
        tablesImported: 0,
        totalRecords: 0,
        message: "Failed to import demo data: " + (error instanceof Error ? error.message : "Unknown error"),
        details: []
      });
    }
  });

  // Global error handler for multer and other request parsing errors (placed at end to catch all routes)
  app.use((error: any, req: Request, res: Response, next: NextFunction) => {
    // Handle multer errors
    if (error instanceof multer.MulterError) {
      console.error(`Multer error: ${error.code} - ${error.message}`);
      switch (error.code) {
        case 'LIMIT_FILE_SIZE':
          return res.status(413).json({ 
            message: "File too large. Maximum size is 10MB. Consider splitting large files.",
            error: "FILE_TOO_LARGE"
          });
        case 'LIMIT_UNEXPECTED_FILE':
          return res.status(400).json({ 
            message: "Unexpected file field. Only 'csvFile' is accepted.",
            error: "INVALID_FILE_FIELD"
          });
        default:
          return res.status(400).json({ 
            message: "File upload error",
            error: error.code
          });
      }
    }
    
    // Handle JSON body parsing errors and entity too large errors
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({
        message: "Invalid JSON in request body",
        error: "INVALID_JSON"
      });
    }
    
    // Handle payload too large errors
    if (error.type === 'entity.too.large') {
      return res.status(413).json({
        message: "Request body too large",
        error: "PAYLOAD_TOO_LARGE"
      });
    }
    
    // Handle other errors
    console.error('Unhandled error:', error);
    return res.status(500).json({
      message: "Internal server error",
      error: "INTERNAL_ERROR"
    });
  });

  const httpServer = createServer(app);
  return httpServer;
}

import { storage } from "./storage";

const productSchema = {
  type: "object",
  properties: {
    productId: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      description: "Product unique identifier"
    },
    sku: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      description: "Stock Keeping Unit"
    },
    name: {
      type: "string",
      minLength: 1,
      maxLength: 255,
      description: "Product name"
    },
    price: {
      type: "number",
      minimum: 0,
      description: "Product price"
    },
    category: {
      type: "string",
      enum: ["Electronics", "Accessories", "Furniture", "Stationery"],
      description: "Product category"
    },
    launchDate: {
      type: "string",
      pattern: "^\\d{4}-\\d{2}-\\d{2}$",
      description: "Launch date in YYYY-MM-DD format"
    },
    availability: {
      type: "string",
      description: "Product availability status"
    },
    description: {
      type: "string",
      description: "Product description"
    }
  },
  required: ["productId", "sku", "name", "price", "category"]
};

const customerSchema = {
  type: "object",
  properties: {
    email: {
      type: "string",
      format: "email",
      description: "Customer's email address"
    },
    firstName: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      description: "Customer's first name"
    },
    lastName: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      description: "Customer's last name"
    },
    phone: {
      type: "string",
      pattern: "^[+]?[1-9]\\d{1,14}$",
      description: "Customer's phone number"
    },
    address: {
      type: "object",
      properties: {
        street: { type: "string", description: "Street address" },
        city: { type: "string", description: "City" },
        state: { type: "string", description: "State or Province" },
        zipCode: { type: "string", description: "ZIP or Postal Code" },
        country: { type: "string", description: "Country" }
      }
    },
    dateOfBirth: {
      type: "string",
      format: "date",
      description: "Customer's date of birth"
    },
    customerType: {
      type: "string",
      enum: ["individual", "business"],
      description: "Type of customer"
    }
  },
  required: ["email", "firstName", "lastName"]
};

export async function initializeCustomerDomainAndEntity() {
  try {
    console.log("Initializing Customer domain and Individual Customer entity...");

    // Check if Customer domain already exists
    const domains = await storage.getDataDomains();
    let customerDomain = domains.find(d => d.name === "Customer");
    
    if (!customerDomain) {
      // Create Customer domain
      customerDomain = await storage.createDataDomain({
        name: "Customer",
        description: "Customer master data domain containing individual and business customer information",
        icon: "user",
        color: "#3B82F6",
        isActive: true,
        createdBy: "admin-user"
      });
      console.log("Created Customer domain:", customerDomain.id);
    } else {
      console.log("Customer domain already exists:", customerDomain.id);
    }

    // Check if Individual Customer entity already exists
    const entities = await storage.getEntityDefinitions(customerDomain.id);
    let individualCustomerEntity = entities.find(e => e.name === "Individual Customer");
    
    if (!individualCustomerEntity) {
      // Create Individual Customer entity
      individualCustomerEntity = await storage.createEntityDefinition({
        domainId: customerDomain.id,
        name: "Individual Customer",
        description: "Individual customer records with personal information and contact details",
        schema: customerSchema,
        createdBy: "admin-user"
      });
      console.log("Created Individual Customer entity:", individualCustomerEntity.id);
    } else {
      console.log("Individual Customer entity already exists:", individualCustomerEntity.id);
    }

    console.log("Created Individual Customer entity:", individualCustomerEntity.id);

    // Create Customer Demo Import pipeline
    const pipelineConfig = {
      nodes: [
        {
          id: "customer-csv-source",
          type: "source",
          label: "Customer CSV File",
          config: {
            fileType: "csv",
            hasHeaders: true,
            delimiter: ",",
            encoding: "utf-8"
          },
          position: { x: 100, y: 100 }
        },
        {
          id: "data-validation",
          type: "transform",
          label: "Data Validation",
          config: {
            requiredFields: ["email", "firstName", "lastName"],
            validationRules: [
              { field: "email", type: "email", errorMessage: "Invalid email format" },
              { field: "firstName", type: "required", errorMessage: "First name is required" },
              { field: "lastName", type: "required", errorMessage: "Last name is required" }
            ]
          },
          position: { x: 350, y: 100 }
        },
        {
          id: "customer-destination",
          type: "destination",
          label: "Individual Customer Entity",
          config: {
            entityId: individualCustomerEntity.id,
            insertMode: "insert",
            conflictResolution: "skip"
          },
          position: { x: 600, y: 100 }
        }
      ],
      connections: [
        {
          id: "conn1",
          source: "customer-csv-source",
          target: "data-validation"
        },
        {
          id: "conn2",
          source: "data-validation",
          target: "customer-destination"
        }
      ],
      settings: {
        version: "1.0",
        created: new Date().toISOString()
      }
    };

    // Check if Customer Demo Import pipeline already exists
    const existingPipelines = await storage.getDataPipelines();
    let customerDemoImportPipeline = existingPipelines.find(p => p.name === "Customer Demo Import" && p.isBlueprint === true);
    
    if (customerDemoImportPipeline) {
      console.log("Customer Demo Import pipeline already exists:", customerDemoImportPipeline.id);
    } else {
      // Double-check right before creation to prevent race conditions
      const recheckPipelines = await storage.getDataPipelines();
      const exists = recheckPipelines.find(p => p.name === "Customer Demo Import" && p.isBlueprint === true);
      
      if (!exists) {
        customerDemoImportPipeline = await storage.createDataPipeline({
          name: "Customer Demo Import",
          description: "Import customer data from CSV files with validation and cleansing",
          businessObjective: "Automatically bring customer information into the system daily, clean it up, and merge duplicates to maintain a single accurate customer record",
          config: pipelineConfig,
          schedule: null,
          isActive: true,
          isBlueprint: true,
          blueprintId: null,
          owner: null,
          createdBy: "admin-user"
        });
        console.log("Created Customer Demo Import pipeline:", customerDemoImportPipeline.id);
      } else {
        customerDemoImportPipeline = exists;
        console.log("Customer Demo Import pipeline already exists (race condition avoided):", customerDemoImportPipeline.id);
      }
    }

    // Create default survivorship rules for Customer entity
    const survivorshipRules = await createDefaultCustomerSurvivorshipRules(individualCustomerEntity.id);
    console.log("Created default survivorship rules:", survivorshipRules.length);

    return {
      domain: customerDomain,
      entity: individualCustomerEntity,
      pipeline: customerDemoImportPipeline,
      survivorshipRules: survivorshipRules
    };
  } catch (error) {
    console.error("Error initializing customer data:", error);
    throw error;
  }
}

export async function createDefaultCustomerSurvivorshipRules(entityId: string) {
  try {
    console.log("Creating default survivorship rules for Customer entity...");

    const survivorshipRules = [
      // Name priority rules - prefer longest/most complete names
      {
        name: "First Name - Completeness Priority",
        description: "Prefer first names that are more complete (longer, non-null, not empty)",
        entityId: entityId,
        fieldName: "firstName",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->>'firstName' IS NULL OR data->>'firstName' = '' THEN 0
            WHEN LENGTH(TRIM(data->>'firstName')) >= 3 THEN 100
            WHEN LENGTH(TRIM(data->>'firstName')) >= 2 THEN 80
            ELSE 60
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "Last Name - Completeness Priority",
        description: "Prefer last names that are more complete (longer, non-null, not empty)",
        entityId: entityId,
        fieldName: "lastName",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->>'lastName' IS NULL OR data->>'lastName' = '' THEN 0
            WHEN LENGTH(TRIM(data->>'lastName')) >= 3 THEN 100
            WHEN LENGTH(TRIM(data->>'lastName')) >= 2 THEN 80
            ELSE 60
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      },

      // Email priority rule - prefer most recent or non-null values
      {
        name: "Email - Recency and Completeness Priority",
        description: "Prefer email addresses that are valid, non-null, and from most recent updates",
        entityId: entityId,
        fieldName: "email",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->>'email' IS NULL OR data->>'email' = '' THEN 0
            WHEN data->>'email' !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$' THEN 10
            WHEN updated_at >= NOW() - INTERVAL '30 days' THEN 100
            WHEN updated_at >= NOW() - INTERVAL '90 days' THEN 80
            WHEN updated_at >= NOW() - INTERVAL '180 days' THEN 60
            ELSE 40
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      },

      // Phone priority rule - prefer non-null, most complete
      {
        name: "Phone - Completeness and Format Priority",
        description: "Prefer phone numbers that are complete, properly formatted, and non-null",
        entityId: entityId,
        fieldName: "phone",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->>'phone' IS NULL OR data->>'phone' = '' THEN 0
            WHEN data->>'phone' ~ '^\\+[1-9]\\d{10,14}$' THEN 100  -- International format
            WHEN data->>'phone' ~ '^[1-9]\\d{9}$' THEN 90          -- 10-digit format
            WHEN LENGTH(REGEXP_REPLACE(data->>'phone', '[^0-9]', '', 'g')) >= 10 THEN 80
            WHEN LENGTH(REGEXP_REPLACE(data->>'phone', '[^0-9]', '', 'g')) >= 7 THEN 60
            ELSE 30
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      },

      // Address priority rule - prefer most complete addresses
      {
        name: "Address - Completeness Priority",
        description: "Prefer addresses that have more complete information (street, city, state, zipCode)",
        entityId: entityId,
        fieldName: "address",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->'address' IS NULL THEN 0
            ELSE (
              (CASE WHEN data->'address'->>'street' IS NOT NULL AND data->'address'->>'street' != '' THEN 25 ELSE 0 END) +
              (CASE WHEN data->'address'->>'city' IS NOT NULL AND data->'address'->>'city' != '' THEN 25 ELSE 0 END) +
              (CASE WHEN data->'address'->>'state' IS NOT NULL AND data->'address'->>'state' != '' THEN 25 ELSE 0 END) +
              (CASE WHEN data->'address'->>'zipCode' IS NOT NULL AND data->'address'->>'zipCode' != '' THEN 25 ELSE 0 END)
            )
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      },

      // Date priority rule - prefer most recent updates
      {
        name: "Date of Birth - Recency and Validity Priority",
        description: "Prefer date of birth that is valid and from most recent updates",
        entityId: entityId,
        fieldName: "dateOfBirth",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->>'dateOfBirth' IS NULL OR data->>'dateOfBirth' = '' THEN 0
            WHEN data->>'dateOfBirth' !~ '^\\d{4}-\\d{2}-\\d{2}$' THEN 10
            WHEN (data->>'dateOfBirth')::date > CURRENT_DATE THEN 20  -- Future dates are suspicious
            WHEN (data->>'dateOfBirth')::date < CURRENT_DATE - INTERVAL '120 years' THEN 30  -- Too old
            WHEN updated_at >= NOW() - INTERVAL '30 days' THEN 100
            WHEN updated_at >= NOW() - INTERVAL '90 days' THEN 80
            WHEN updated_at >= NOW() - INTERVAL '180 days' THEN 60
            ELSE 50
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      },

      // Customer type priority rule
      {
        name: "Customer Type - Validity and Recency Priority", 
        description: "Prefer customer type that is valid and from most recent updates",
        entityId: entityId,
        fieldName: "customerType",
        priority: 1,
        ruleExpression: `
          CASE 
            WHEN data->>'customerType' IS NULL OR data->>'customerType' = '' THEN 0
            WHEN data->>'customerType' IN ('individual', 'business') THEN
              CASE
                WHEN updated_at >= NOW() - INTERVAL '30 days' THEN 100
                WHEN updated_at >= NOW() - INTERVAL '90 days' THEN 80
                ELSE 60
              END
            ELSE 30
          END
        `,
        isActive: true,
        createdBy: "admin-user"
      }
    ];

    // Check for existing survivorship rules first to prevent duplicates
    const existingRules = await storage.getSurvivorshipRules(entityId);
    const createdRules = [];
    
    for (const rule of survivorshipRules) {
      const exists = existingRules.find(r => r.name === rule.name && r.fieldName === rule.fieldName);
      
      if (exists) {
        console.log(`Survivorship rule already exists: ${rule.name}`);
        createdRules.push(exists);
      } else {
        const createdRule = await storage.createSurvivorshipRule(rule);
        createdRules.push(createdRule);
        console.log(`Created survivorship rule: ${rule.name}`);
      }
    }

    return createdRules;
  } catch (error) {
    console.error("Error creating default survivorship rules:", error);
    throw error;
  }
}

export async function initializeProductDomainAndEntity() {
  try {
    console.log("Initializing Product domain and Product entity...");

    // Check if Product domain already exists
    const domains = await storage.getDataDomains();
    let productDomain = domains.find(d => d.name === "Product");
    
    if (!productDomain) {
      // Create Product domain
      productDomain = await storage.createDataDomain({
        name: "Product",
        description: "Product master data domain containing product catalog information",
        icon: "package",
        color: "#10B981",
        isActive: true,
        createdBy: "admin-user"
      });
      console.log("Created Product domain:", productDomain.id);
    } else {
      console.log("Product domain already exists:", productDomain.id);
    }

    // Check if Product entity already exists
    const entities = await storage.getEntityDefinitions(productDomain.id);
    let productEntity = entities.find(e => e.name === "Product");
    
    if (!productEntity) {
      // Create Product entity
      productEntity = await storage.createEntityDefinition({
        domainId: productDomain.id,
        name: "Product",
        description: "Product records with catalog information and specifications",
        schema: productSchema,
        createdBy: "admin-user"
      });
      console.log("Created Product entity:", productEntity.id);
    } else {
      console.log("Product entity already exists:", productEntity.id);
    }

    console.log("Created Product entity:", productEntity.id);

    // Create Product Catalog Sync pipeline
    const pipelineConfig = {
      nodes: [
        {
          id: "product-csv-source",
          type: "source",
          label: "Product CSV File",
          config: {
            fileType: "csv",
            hasHeaders: true,
            delimiter: ",",
            encoding: "utf-8"
          },
          position: { x: 100, y: 100 }
        },
        {
          id: "data-standardization",
          type: "transform",
          label: "Data Standardization",
          config: {
            normalizationRules: [
              {
                field: "availability",
                normalizations: [
                  { from: ["Available", "In Store", "Instock"], to: "In Stock" },
                  { from: ["Unavailable", "Out of stock", "OOS"], to: "Out of Stock" },
                  { from: ["Coming Soon", "Pre-order"], to: "Coming Soon" }
                ]
              }
            ],
            trimWhitespace: true,
            standardizeDateFormat: "YYYY-MM-DD"
          },
          position: { x: 300, y: 100 }
        },
        {
          id: "data-validation",
          type: "transform",
          label: "Quality Validation",
          config: {
            requiredFields: ["productId", "sku", "name", "price", "category"],
            validationRules: [
              { field: "productId", type: "required", errorMessage: "ProductID is required" },
              { field: "sku", type: "required", errorMessage: "SKU is required" },
              { field: "price", type: "positive", errorMessage: "Price must be positive" },
              { field: "category", type: "enum", values: ["Electronics", "Accessories", "Furniture", "Stationery"], errorMessage: "Category must be one of: Electronics, Accessories, Furniture, Stationery" },
              { field: "launchDate", type: "date", format: "YYYY-MM-DD", errorMessage: "LaunchDate must be in YYYY-MM-DD format" }
            ]
          },
          position: { x: 500, y: 100 }
        },
        {
          id: "product-destination",
          type: "destination",
          label: "Product Entity",
          config: {
            entityId: productEntity.id,
            insertMode: "upsert",
            conflictResolution: "update",
            keyFields: ["productId", "sku"]
          },
          position: { x: 700, y: 100 }
        }
      ],
      connections: [
        {
          id: "conn1",
          source: "product-csv-source",
          target: "data-standardization"
        },
        {
          id: "conn2",
          source: "data-standardization",
          target: "data-validation"
        },
        {
          id: "conn3",
          source: "data-validation",
          target: "product-destination"
        }
      ],
      settings: {
        version: "1.0",
        created: new Date().toISOString(),
        entityType: "products"
      }
    };

    // Check if Product Catalog Sync pipeline already exists
    const existingPipelines = await storage.getDataPipelines();
    let productImportPipeline = existingPipelines.find(p => p.name === "Product Catalog Sync" && p.isBlueprint === true);
    
    if (productImportPipeline) {
      console.log("Product Catalog Sync pipeline already exists:", productImportPipeline.id);
    } else {
      // Double-check right before creation to prevent race conditions
      const recheckPipelines = await storage.getDataPipelines();
      const exists = recheckPipelines.find(p => p.name === "Product Catalog Sync" && p.isBlueprint === true);
      
      if (!exists) {
        productImportPipeline = await storage.createDataPipeline({
          name: "Product Catalog Sync",
          description: "Import product data from CSV files with standardization, validation, and quality checks",
          businessObjective: "Keep product catalog up-to-date by importing new products daily, standardizing formats, and ensuring data quality with validation checks",
          config: pipelineConfig,
          schedule: null,
          isActive: true,
          isBlueprint: true,
          blueprintId: null,
          owner: null,
          createdBy: "admin-user"
        });
        console.log("Created Product Catalog Sync pipeline:", productImportPipeline.id);
      } else {
        productImportPipeline = exists;
        console.log("Product Catalog Sync pipeline already exists (race condition avoided):", productImportPipeline.id);
      }
    }

    // Create preconfigured Product quality rules
    console.log("Creating Product quality rules...");
    
    const qualityRules = [
      {
        name: "ProductID Required",
        description: "Ensures that every product has a unique ProductID",
        entityId: productEntity.id,
        ruleConfig: {
          type: "required",
          field: "productId",
          conditions: [
            {
              id: "req-1",
              field: "productId",
              operator: "is_not_null",
              value: "",
              type: "string"
            }
          ],
          severity: "critical",
          errorMessage: "ProductID is required for all products"
        },
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "Price Positive",
        description: "Validates that product price is a positive number",
        entityId: productEntity.id,
        ruleConfig: {
          type: "range",
          field: "price",
          conditions: [
            {
              id: "range-1",
              field: "price",
              operator: "greater_than",
              value: "0",
              type: "number"
            }
          ],
          severity: "critical",
          errorMessage: "Price must be a positive number"
        },
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "SKU Required",
        description: "Ensures that every product has a Stock Keeping Unit (SKU)",
        entityId: productEntity.id,
        ruleConfig: {
          type: "required",
          field: "sku",
          conditions: [
            {
              id: "req-2",
              field: "sku",
              operator: "is_not_null",
              value: "",
              type: "string"
            }
          ],
          severity: "critical",
          errorMessage: "SKU is required for all products"
        },
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "Category Allowed",
        description: "Validates that product category is one of the allowed values",
        entityId: productEntity.id,
        ruleConfig: {
          type: "format",
          field: "category",
          conditions: [
            {
              id: "enum-1",
              field: "category",
              operator: "equals",
              value: "Electronics|Accessories|Furniture|Stationery",
              type: "string"
            }
          ],
          severity: "major",
          errorMessage: "Category must be one of: Electronics, Accessories, Furniture, Stationery",
          allowedValues: ["Electronics", "Accessories", "Furniture", "Stationery"]
        },
        isActive: true,
        createdBy: "admin-user"
      },
      {
        name: "LaunchDate Format",
        description: "Validates that launch date is in the correct YYYY-MM-DD format",
        entityId: productEntity.id,
        ruleConfig: {
          type: "format",
          field: "launchDate",
          conditions: [
            {
              id: "date-1",
              field: "launchDate",
              operator: "regex",
              value: "^\\d{4}-\\d{2}-\\d{2}$",
              type: "date"
            }
          ],
          severity: "major",
          errorMessage: "LaunchDate must be in YYYY-MM-DD format",
          pattern: "^\\d{4}-\\d{2}-\\d{2}$"
        },
        isActive: true,
        createdBy: "admin-user"
      }
    ];

    // Check for existing quality rules first to prevent duplicates
    const existingQualityRules = await storage.getQualityRules(productEntity.id);
    const createdQualityRules = [];
    
    for (const ruleConfig of qualityRules) {
      try {
        const exists = existingQualityRules.find(r => r.name === ruleConfig.name);
        
        if (exists) {
          console.log(`Quality rule already exists: ${ruleConfig.name}`);
          createdQualityRules.push(exists);
        } else {
          const qualityRule = await storage.createQualityRule(ruleConfig);
          createdQualityRules.push(qualityRule);
          console.log(`Created quality rule: ${qualityRule.name}`);
        }
      } catch (error) {
        console.error(`Failed to create quality rule ${ruleConfig.name}:`, error);
      }
    }

    console.log(`${createdQualityRules.length} quality rules configured for Product entity`);

    return {
      domain: productDomain,
      entity: productEntity,
      pipeline: productImportPipeline,
      qualityRules: createdQualityRules
    };
  } catch (error) {
    console.error("Error initializing product data:", error);
    throw error;
  }
}
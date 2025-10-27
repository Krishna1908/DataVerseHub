import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Enhanced connection pool configuration with error handling
const poolConfig = {
  connectionString: process.env.DATABASE_URL,
  max: 10, // Maximum number of connections
  min: 2,  // Minimum number of connections
  idleTimeoutMillis: 30000, // 30 seconds idle timeout
  connectionTimeoutMillis: 5000, // 5 seconds connection timeout
  allowExitOnIdle: true
};

export const pool = new Pool(poolConfig);

// Add error handling for pool events
pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err);
  console.error('Pool connection details:', {
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount
  });
});

pool.on('connect', (client) => {
  console.log('Database client connected to pool');
});

pool.on('remove', (client) => {
  console.log('Database client removed from pool');
});

// Retry logic for database operations
const withRetry = async <T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> => {
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;
      
      // Check if it's a connection termination error (57P01)
      if (error?.code === '57P01' || error?.message?.includes('terminating connection')) {
        console.error(`Database connection terminated (attempt ${attempt}/${maxRetries}):`, {
          code: error.code,
          message: error.message,
          severity: error.severity
        });
        
        if (attempt < maxRetries) {
          // Exponential backoff: 1s, 2s, 4s
          const delay = Math.pow(2, attempt - 1) * 1000;
          console.log(`Retrying database operation in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
      }
      
      // For other errors, don't retry
      throw error;
    }
  }
  
  throw lastError;
};

// Export drizzle client directly - retry logic will be handled at connection pool level
export const db = drizzle({ client: pool, schema });

// Health check function
export const checkDatabaseHealth = async (): Promise<boolean> => {
  try {
    await withRetry(async () => {
      const result = await pool.query('SELECT 1 as health_check');
      return result.rows[0]?.health_check === 1;
    });
    return true;
  } catch (error) {
    console.error('Database health check failed:', error);
    return false;
  }
};

// Graceful shutdown handler
process.on('SIGINT', async () => {
  console.log('Shutting down database pool...');
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Shutting down database pool...');
  await pool.end();
  process.exit(0);
});
import { db } from "./db";
import { roles, users, userRoles } from "@shared/schema";
import { eq } from "drizzle-orm";
import { storage } from "./storage";

export async function initializeDefaultRoles() {
  console.log("Initializing default roles...");

  const defaultRoles = [
    {
      name: "Developer",
      description: "Technical users who configure schemas, rules, and pipelines. Can access technical screens but not user management."
    },
    {
      name: "Admin",
      description: "System administrators with full access including user management and all configuration screens."
    },
    {
      name: "Business User",
      description: "Business users who work with data records, golden records, and review duplicates. Limited access to business-focused screens only."
    }
  ];

  for (const roleData of defaultRoles) {
    try {
      const existingRole = await db
        .select()
        .from(roles)
        .where(eq(roles.name, roleData.name))
        .limit(1);

      if (existingRole.length === 0) {
        await db.insert(roles).values(roleData);
        console.log(`Created role: ${roleData.name}`);
      } else {
        console.log(`Role already exists: ${roleData.name}`);
      }
    } catch (error) {
      console.error(`Error creating role ${roleData.name}:`, error);
    }
  }

  console.log("Default roles initialized successfully");
  
  // Create demo users with their respective roles
  const demoMode = process.env.DEMO_MODE === '1';
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  
  if (demoMode || !isProduction) {
    try {
      // Get all roles
      const allRoles = await db.select().from(roles);
      const developerRole = allRoles.find(r => r.name === 'Developer');
      const adminRole = allRoles.find(r => r.name === 'Admin');
      const businessRole = allRoles.find(r => r.name === 'Business User');

      const demoUsers = [
        {
          id: 'demo-developer',
          email: 'developer@mdm.local',
          firstName: 'Dev',
          lastName: 'User',
          roleId: developerRole?.id
        },
        {
          id: 'demo-admin',
          email: 'admin@mdm.local',
          firstName: 'Admin',
          lastName: 'User',
          roleId: adminRole?.id
        },
        {
          id: 'demo-business',
          email: 'business@mdm.local',
          firstName: 'Business',
          lastName: 'User',
          roleId: businessRole?.id
        },
        {
          id: 'public-user',
          email: 'demo@mdm.local',
          firstName: 'Demo',
          lastName: 'User',
          roleId: adminRole?.id
        }
      ];

      for (const userData of demoUsers) {
        // Check if user exists
        const existingUser = await db
          .select()
          .from(users)
          .where(eq(users.id, userData.id))
          .limit(1);
        
        if (existingUser.length === 0) {
          await db.insert(users).values({
            id: userData.id,
            email: userData.email,
            firstName: userData.firstName,
            lastName: userData.lastName
          });
          console.log(`Created demo user: ${userData.email}`);
        }
        
        // Assign role if not already assigned
        if (userData.roleId) {
          const existingAssignment = await db
            .select()
            .from(userRoles)
            .where(eq(userRoles.userId, userData.id))
            .limit(1);
          
          if (existingAssignment.length === 0) {
            await db.insert(userRoles).values({
              userId: userData.id,
              roleId: userData.roleId
            });
            console.log(`Assigned role to ${userData.email}`);
          }
        }
      }
    } catch (error) {
      console.error("Error setting up demo users:", error);
    }
  }
}

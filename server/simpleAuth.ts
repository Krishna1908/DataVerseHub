import session from "express-session";
import type { Express, RequestHandler } from "express";
import connectPg from "connect-pg-simple";
import { z } from "zod";
import { storage } from "./storage";

// Hardcoded credentials (WARNING: This is not secure for production)
const HARDCODED_USER = {
  id: "admin-user",
  email: "admin@example.com",
  firstName: "Admin",
  lastName: "User", 
  username: "admin",
  password: "password123"
};

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });
  return session({
    secret: process.env.SESSION_SECRET || 'fallback-secret-key',
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: sessionTtl,
    },
  });
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());

  // Login endpoint
  app.post("/api/login", async (req, res) => {
    try {
      const loginSchema = z.object({
        username: z.string(),
        password: z.string(),
      });

      const { username, password } = loginSchema.parse(req.body);

      // Check hardcoded credentials
      if (username === HARDCODED_USER.username && password === HARDCODED_USER.password) {
        // Ensure user record exists in database
        await storage.upsertUser({
          id: HARDCODED_USER.id,
          email: HARDCODED_USER.email,
          firstName: HARDCODED_USER.firstName,
          lastName: HARDCODED_USER.lastName,
          profileImageUrl: null,
        });

        // Store user in session
        (req.session as any).user = {
          id: HARDCODED_USER.id,
          email: HARDCODED_USER.email,
          firstName: HARDCODED_USER.firstName,
          lastName: HARDCODED_USER.lastName,
        };
        
        res.json({ 
          success: true, 
          user: {
            id: HARDCODED_USER.id,
            email: HARDCODED_USER.email,
            firstName: HARDCODED_USER.firstName,
            lastName: HARDCODED_USER.lastName,
          }
        });
      } else {
        res.status(401).json({ message: "Invalid credentials" });
      }
    } catch (error) {
      console.error("Login error:", error);
      res.status(400).json({ message: "Invalid request" });
    }
  });

  // Logout endpoint
  app.post("/api/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        console.error("Session destruction error:", err);
        res.status(500).json({ message: "Failed to logout" });
      } else {
        res.json({ success: true });
      }
    });
  });

  // Get current user endpoint
  app.get("/api/auth/user", async (req, res) => {
    const user = (req.session as any)?.user;
    if (user) {
      res.json(user);
    } else {
      res.status(401).json({ message: "Unauthorized" });
    }
  });
}

export const isAuthenticated: RequestHandler = async (req, res, next) => {
  const user = (req.session as any)?.user;
  
  if (!user) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  
  // Add user to request for use in protected routes
  (req as any).user = user;
  next();
};
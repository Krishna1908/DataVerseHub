import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { hasRouteAccess } from "@shared/roleConfig";
import {
  Database,
  Search,
  BarChart3,
  Boxes,
  Star,
  GitBranch,
  TrendingUp,
  ArrowRightLeft,
  Shield,
  Layers,
  Trophy,
  Users,
  UserCheck,
  History,
  LogOut,
  GitMerge,
  List,
  Server
} from "lucide-react";

export function Sidebar() {
  const [location, setLocation] = useLocation();
  const { user } = useAuth();
  const { role, username } = useUserRole();
  const [searchQuery, setSearchQuery] = useState("");

  const handleLogout = () => {
    localStorage.removeItem("userRole");
    localStorage.removeItem("username");
    setLocation("/login");
  };

  const navigationItems = [
    { path: "/", label: "Dashboard", icon: BarChart3, section: null },
    
    // Data Management
    { path: "/domains", label: "Data Domains", icon: Boxes, section: "Data Management" },
    { path: "/entities", label: "Entity Management", icon: Database, section: "Data Management" },
    { path: "/lovs", label: "LOV Management", icon: List, section: "Data Management" },
    { path: "/source-systems", label: "Source Systems", icon: Server, section: "Data Management" },
    { path: "/records", label: "Data Records", icon: ArrowRightLeft, section: "Data Management" },
    { path: "/golden-records", label: "Golden Records", icon: Star, section: "Data Management" },
    
    // Data Integration
    { path: "/pipelines", label: "Pipeline Designer", icon: GitBranch, section: "Data Integration" },
    { path: "/pipeline-wizard", label: "Run Pipeline", icon: GitBranch, section: "Data Integration" },
    { path: "/monitoring", label: "Job Monitoring", icon: TrendingUp, section: "Data Integration" },
    
    // Data Quality
    { path: "/quality", label: "Quality Rules", icon: Shield, section: "Data Quality" },
    { path: "/deduplication", label: "Deduplication", icon: Layers, section: "Data Quality" },
    { path: "/survivorship", label: "Survivorship", icon: GitMerge, section: "Data Quality" },
    
    // Analytics
    { path: "/profiling", label: "Data Profiling", icon: BarChart3, section: "Analytics" },
    { path: "/audit", label: "Audit History", icon: History, section: "Analytics" },
    
    // Administration
    { path: "/users", label: "User Management", icon: Users, section: "Administration" },
  ];

  // Filter by both search query and role-based access
  const filteredItems = navigationItems.filter(item => {
    const matchesSearch = item.label.toLowerCase().includes(searchQuery.toLowerCase());
    const hasAccess = hasRouteAccess(role, item.path);
    return matchesSearch && hasAccess;
  });

  const groupedItems = filteredItems.reduce((acc, item) => {
    if (!item.section) {
      if (!acc.null) acc.null = [];
      acc.null.push(item);
    } else {
      if (!acc[item.section]) acc[item.section] = [];
      acc[item.section].push(item);
    }
    return acc;
  }, {} as Record<string, typeof navigationItems>);

  const isActive = (path: string) => {
    if (path === "/" && location === "/") return true;
    if (path !== "/" && location.startsWith(path)) return true;
    return false;
  };

  return (
    <div className="w-64 bg-card border-r border-border flex flex-col" data-testid="sidebar">
      {/* Logo Section */}
      <div className="p-6 border-b border-border">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
            <Database className="h-6 w-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground" data-testid="text-app-title">
              MDM Platform
            </h1>
            <p className="text-xs text-muted-foreground">Master Data Management</p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="p-4 border-b border-border">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            type="text"
            placeholder="Global search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
            data-testid="input-global-search"
          />
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
        {/* Main navigation items without section */}
        {groupedItems.null?.map((item) => (
          <Link key={item.path} href={item.path}>
            <Button
              variant={isActive(item.path) ? "default" : "ghost"}
              className={`w-full justify-start ${isActive(item.path) ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              data-testid={`nav-item-${item.path.replace("/", "") || "dashboard"}`}
            >
              <item.icon className="mr-3 h-4 w-4" />
              {item.label}
            </Button>
          </Link>
        ))}

        {/* Grouped navigation sections */}
        {Object.entries(groupedItems).map(([section, items]) => {
          if (section === "null") return null;
          
          return (
            <div key={section} className="pt-2">
              <h3 className="px-3 text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                {section}
              </h3>
              <div className="space-y-1">
                {items.map((item) => (
                  <Link key={item.path} href={item.path}>
                    <Button
                      variant="ghost"
                      className={`w-full justify-start ${isActive(item.path) ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent'}`}
                      data-testid={`nav-item-${item.path.replace("/", "")}`}
                    >
                      <item.icon className="mr-3 h-4 w-4" />
                      {item.label}
                    </Button>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* User Profile */}
      <div className="p-4 border-t border-border">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
            <span className="text-xs font-medium text-primary-foreground">
              {username?.[0]?.toUpperCase() || role?.[0]?.toUpperCase() || "U"}
            </span>
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground capitalize" data-testid="text-user-name">
              {username || "User"}
            </p>
            <Badge 
              variant={role === 'Admin' ? 'default' : role === 'Developer' ? 'secondary' : 'outline'} 
              className="text-xs mt-1"
              data-testid="badge-user-role"
            >
              {role || 'No Role'}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="text-muted-foreground hover:text-foreground"
            data-testid="button-logout"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

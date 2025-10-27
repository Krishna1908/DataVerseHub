import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Bell } from "lucide-react";

const pageConfig = {
  "/": {
    title: "Dashboard Overview",
    description: "Monitor your master data management platform"
  },
  "/domains": {
    title: "Data Domains",
    description: "Manage entity definitions and domain structures"
  },
  "/pipelines": {
    title: "Pipeline Designer",
    description: "Build and manage ETL/ELT data pipelines"
  },
  "/quality": {
    title: "Data Quality Rules",
    description: "Configure validation and quality rules"
  },
  "/deduplication": {
    title: "Deduplication",
    description: "Manage matching rules and duplicate detection"
  },
  "/golden-records": {
    title: "Golden Records",
    description: "Manage master records and survivorship rules"
  },
  "/audit": {
    title: "Audit History",
    description: "Track data changes and versioning"
  },
  "/users": {
    title: "User Management",
    description: "Manage users and role-based access"
  }
};

export function Header() {
  const [location] = useLocation();
  const config = pageConfig[location as keyof typeof pageConfig] || {
    title: "MDM Platform",
    description: "Master Data Management"
  };

  return (
    <header className="bg-card border-b border-border px-6 py-4" data-testid="header">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground" data-testid="text-page-title">
            {config.title}
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="text-page-description">
            {config.description}
          </p>
        </div>
        <div className="flex items-center space-x-4">
          <div className="relative">
            <Button 
              variant="ghost" 
              size="sm" 
              className="relative"
              data-testid="button-notifications"
            >
              <Bell className="h-5 w-5" />
              <Badge 
                variant="destructive" 
                className="absolute -top-1 -right-1 w-5 h-5 text-xs flex items-center justify-center p-0"
              >
                3
              </Badge>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}

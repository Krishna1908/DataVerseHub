import { Switch, Route, useLocation } from "wouter";
import { useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { hasRouteAccess } from "@shared/roleConfig";
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import DataDomains from "@/pages/data-domains";
import DomainDetails from "@/pages/domain-details";
import EntityManagement from "@/pages/entity-management";
import DomainModelSetup from "@/pages/domain-model-setup";
import DataRecords from "@/pages/data-records";
import PipelineDesigner from "@/pages/pipeline-designer";
import PipelineWizard from "@/pages/pipeline-wizard";
import DataQuality from "@/pages/data-quality";
import Deduplication from "@/pages/deduplication";
import GoldenRecords from "@/pages/golden-records";
import Survivorship from "@/pages/survivorship";
import AuditHistory from "@/pages/audit-history";
import DataProfiling from "@/pages/data-profiling";
import UserManagement from "@/pages/user-management";
import JobMonitoring from "@/pages/job-monitoring";
import AdminImport from "@/pages/admin-import";
import LovManagement from "@/pages/lov-management";
import SourceSystemManagement from "@/pages/source-system-management";

function ProtectedRoute({ component: Component, path }: { component: React.ComponentType; path: string }) {
  const [location, setLocation] = useLocation();
  const userRole = localStorage.getItem("userRole");

  useEffect(() => {
    if (!userRole) {
      setLocation("/login");
    } else if (!hasRouteAccess(userRole, path)) {
      // User is logged in but doesn't have access to this route
      setLocation("/");
    }
  }, [userRole, path, setLocation]);

  if (!userRole) {
    return null;
  }

  if (!hasRouteAccess(userRole, path)) {
    return null;
  }

  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/">
        {() => <ProtectedRoute component={Dashboard} path="/" />}
      </Route>
      <Route path="/domains">
        {() => <ProtectedRoute component={DataDomains} path="/domains" />}
      </Route>
      <Route path="/domains/:id">
        {() => <ProtectedRoute component={DomainDetails} path="/domains" />}
      </Route>
      <Route path="/entities">
        {() => <ProtectedRoute component={EntityManagement} path="/entities" />}
      </Route>
      <Route path="/domain-model-setup">
        {() => <ProtectedRoute component={DomainModelSetup} path="/domain-model-setup" />}
      </Route>
      <Route path="/records">
        {() => <ProtectedRoute component={DataRecords} path="/records" />}
      </Route>
      <Route path="/pipelines">
        {() => <ProtectedRoute component={PipelineDesigner} path="/pipelines" />}
      </Route>
      <Route path="/pipeline-wizard">
        {() => <ProtectedRoute component={PipelineWizard} path="/pipeline-wizard" />}
      </Route>
      <Route path="/quality">
        {() => <ProtectedRoute component={DataQuality} path="/quality" />}
      </Route>
      <Route path="/deduplication">
        {() => <ProtectedRoute component={Deduplication} path="/deduplication" />}
      </Route>
      <Route path="/survivorship">
        {() => <ProtectedRoute component={Survivorship} path="/survivorship" />}
      </Route>
      <Route path="/golden-records">
        {() => <ProtectedRoute component={GoldenRecords} path="/golden-records" />}
      </Route>
      <Route path="/profiling">
        {() => <ProtectedRoute component={DataProfiling} path="/profiling" />}
      </Route>
      <Route path="/audit">
        {() => <ProtectedRoute component={AuditHistory} path="/audit" />}
      </Route>
      <Route path="/users">
        {() => <ProtectedRoute component={UserManagement} path="/users" />}
      </Route>
      <Route path="/monitoring">
        {() => <ProtectedRoute component={JobMonitoring} path="/monitoring" />}
      </Route>
      <Route path="/lovs">
        {() => <ProtectedRoute component={LovManagement} path="/lovs" />}
      </Route>
      <Route path="/source-systems">
        {() => <ProtectedRoute component={SourceSystemManagement} path="/source-systems" />}
      </Route>
      <Route path="/admin/import">
        {() => <ProtectedRoute component={AdminImport} path="/admin/import" />}
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;

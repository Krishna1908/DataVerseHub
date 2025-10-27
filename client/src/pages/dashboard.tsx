import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { MainLayout } from "@/components/layout/main-layout";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { DashboardMetrics } from "@/types";
import { DataDomain } from "@shared/schema";

type EntityDefinition = typeof import("@shared/schema").entityDefinitions.$inferSelect;
import { 
  Database, 
  Star, 
  AlertTriangle, 
  Shield, 
  Plus,
  TrendingUp,
  TrendingDown,
  Users,
  Upload,
  Settings,
  Play,
  CheckCircle,
  XCircle,
  Clock,
  Route
} from "lucide-react";
import { Link } from "wouter";

export default function Dashboard() {
  const { user } = useAuth();
  const { username, role } = useUserRole();
  const { data: metrics, isLoading } = useQuery<DashboardMetrics>({
    queryKey: ["/api/dashboard/metrics"],
  });

  const { data: pipelines } = useQuery({
    queryKey: ["/api/pipelines"],
  });

  const { data: flaggedItems } = useQuery({
    queryKey: ["/api/flagged-items"],
  });

  // Dynamic data queries - must be at top level
  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  const { data: domains } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  // Dynamic recent activities from audit logs
  const { data: auditLogs } = useQuery({
    queryKey: ["/api/audit-logs"],
    queryFn: async () => {
      const response = await fetch("/api/audit-logs?limit=5", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch audit logs");
      return response.json();
    },
  });

  // Dynamic active pipelines from pipeline runs
  const { data: pipelineRuns } = useQuery({
    queryKey: ["/api/pipeline-runs"],
    queryFn: async () => {
      const response = await fetch("/api/pipeline-runs?limit=3", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch pipeline runs");
      return response.json();
    },
  });

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading dashboard...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  const quickActions = [
    {
      title: "Create Data Domain",
      description: `${domains?.length || 0} domains configured`,
      icon: Plus,
      color: "bg-primary/10 text-primary",
      href: "/domains"
    },
    {
      title: "Import Data",
      description: `${entities?.length || 0} entities available`,
      icon: Upload,
      color: "bg-blue-100 text-blue-600",
      href: "/pipelines"
    },
    {
      title: "Build Pipeline",
      description: "Visual ETL/ELT designer",
      icon: Settings,
      color: "bg-green-100 text-green-600",
      href: "/pipelines"
    },
    {
      title: "Configure Rules",
      description: "Quality & matching rules",
      icon: Shield,
      color: "bg-purple-100 text-purple-600",
      href: "/quality"
    }
  ];

  // Computed data arrays based on query results
  const recentActivities = auditLogs?.logs?.map((log: any) => ({
    id: log.id,
    type: log.action?.includes('DELETE') ? 'warning' : 
          log.action?.includes('CREATE') ? 'success' : 'info',
    icon: log.action?.includes('DELETE') ? AlertTriangle :
          log.action?.includes('CREATE') ? CheckCircle :
          log.action?.includes('PIPELINE') ? Route :
          log.action?.includes('QUALITY') ? Shield : Users,
    title: log.reason || `${log.action?.replace('_', ' ')} operation`,
    time: new Date(log.timestamp).toLocaleString(),
    color: log.action?.includes('DELETE') ? 'text-red-600' :
           log.action?.includes('CREATE') ? 'text-green-600' :
           log.action?.includes('QUALITY') ? 'text-purple-600' : 'text-blue-600'
  })) || [];

  const activePipelines = pipelineRuns?.map((run: any) => {
    const pipeline = pipelines?.find((p: any) => p.id === run.pipelineId);
    const progress = run.recordsProcessed > 0 && run.recordsSuccess > 0 ? 
      Math.round((run.recordsSuccess / run.recordsProcessed) * 100) : 
      run.status === 'SUCCESS' ? 100 : run.status === 'RUNNING' ? 50 : 0;
      
    return {
      id: run.id,
      name: pipeline?.name || 'Unknown Pipeline',
      status: run.status?.toLowerCase() || 'unknown',
      lastRun: run.endTime ? new Date(run.endTime).toLocaleString() : 'N/A',
      progress: progress,
      recordsProcessed: run.recordsProcessed || 0,
      icon: run.status === 'SUCCESS' ? CheckCircle : 
            run.status === 'RUNNING' ? Clock : 
            run.status === 'FAILED' ? XCircle : CheckCircle,
      color: run.status === 'SUCCESS' ? 'text-green-600' :
             run.status === 'RUNNING' ? 'text-blue-600' :
             run.status === 'FAILED' ? 'text-red-600' : 'text-gray-600'
    };
  }) || [];

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Clean Professional Header */}
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-4">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900 dark:text-white" data-testid="text-dashboard-title">
              Welcome back, {username || user?.firstName || user?.name || role || 'User'}
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              Master Data Management system overview and progress
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <Badge variant="outline" className="px-3 py-1">
              <Route className="w-3 h-3 mr-1" />
              Data Admin
            </Badge>
            <Button data-testid="button-create-new">
              <Plus className="mr-2 h-4 w-4" />
              Create New
            </Button>
          </div>
        </div>


        {/* Key Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
          <Card className="hover:shadow-md transition-shadow" data-testid="card-total-records">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Records</p>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                    {metrics?.totalRecords?.toLocaleString() || '0'}
                  </p>
                </div>
                <div className="w-12 h-12 bg-orange-100 dark:bg-orange-900/30 rounded-lg flex items-center justify-center">
                  <Database className="h-6 w-6 text-orange-600 dark:text-orange-400" />
                </div>
              </div>
              <div className="mt-4 flex items-center">
                <TrendingUp className="h-4 w-4 text-green-600 mr-1" />
                <span className="text-xs text-green-600 font-medium">+12.5%</span>
                <span className="text-xs text-gray-500 ml-2">vs last month</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow" data-testid="card-golden-records">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Golden Records</p>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                    {metrics?.goldenRecords?.toLocaleString() || '0'}
                  </p>
                </div>
                <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/30 rounded-lg flex items-center justify-center">
                  <Star className="h-6 w-6 text-amber-600 dark:text-amber-400" />
                </div>
              </div>
              <div className="mt-4 flex items-center">
                <TrendingUp className="h-4 w-4 text-green-600 mr-1" />
                <span className="text-xs text-green-600 font-medium">+8.2%</span>
                <span className="text-xs text-gray-500 ml-2">vs last month</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow" data-testid="card-duplicates">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Duplicates Found</p>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                    {metrics?.duplicatesFound?.toLocaleString() || '0'}
                  </p>
                </div>
                <div className="w-12 h-12 bg-rose-100 dark:bg-rose-900/30 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="h-6 w-6 text-rose-600 dark:text-rose-400" />
                </div>
              </div>
              <div className="mt-4 flex items-center">
                <TrendingDown className="h-4 w-4 text-green-600 mr-1" />
                <span className="text-xs text-green-600 font-medium">-5.3%</span>
                <span className="text-xs text-gray-500 ml-2">vs last month</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow" data-testid="card-quality-score">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Data Quality Score</p>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                    {metrics?.dataQualityScore || 0}%
                  </p>
                </div>
                <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg flex items-center justify-center">
                  <Shield className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                </div>
              </div>
              <div className="mt-4 flex items-center">
                <TrendingUp className="h-4 w-4 text-green-600 mr-1" />
                <span className="text-xs text-green-600 font-medium">+2.1%</span>
                <span className="text-xs text-gray-500 ml-2">vs last month</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow" data-testid="card-flagged-items">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Flagged for Review</p>
                  <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                    {flaggedItems?.length || 0}
                  </p>
                </div>
                <div className="w-12 h-12 bg-orange-100 dark:bg-orange-900/30 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="h-6 w-6 text-orange-600 dark:text-orange-400" />
                </div>
              </div>
              <div className="mt-4 flex items-center">
                <Clock className="h-4 w-4 text-orange-600 mr-1" />
                <span className="text-xs text-orange-600 dark:text-orange-400 font-medium">Manual Review Required</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Data Domains Overview */}
          <div className="lg:col-span-2">
            <Card data-testid="card-data-domains">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Data Domains</CardTitle>
                  <Button variant="ghost" size="sm" data-testid="button-view-all-domains">
                    View All
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {metrics?.domainMetrics?.filter((domain: any) => domain.totalRecords > 0).map((domain: any, index: number) => (
                    <div key={index} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                          <Database className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{domain.domain}</p>
                          <p className="text-sm text-muted-foreground">
                            {domain.totalRecords.toLocaleString()} records
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-foreground">
                          {domain.goldenRecords.toLocaleString()} golden
                        </p>
                        <Badge variant={domain.qualityScore >= 95 ? "default" : domain.qualityScore >= 90 ? "secondary" : "destructive"}>
                          {domain.qualityScore}%
                        </Badge>
                      </div>
                    </div>
                  ))}
                  {(!metrics?.domainMetrics || metrics.domainMetrics.filter((domain: any) => domain.totalRecords > 0).length === 0) && (
                    <div className="text-center py-8 text-gray-500">
                      <Database className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                      <p className="text-sm">No domains with data found</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions & Recent Activity */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <Card data-testid="card-quick-actions">
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Get started with common tasks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Link href="/domains">
                  <button className="w-full flex items-center space-x-3 p-3 text-left border rounded-lg hover:bg-accent transition-colors">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-primary/10 text-primary">
                      <Database className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">Create Data Domain</p>
                      <p className="text-xs text-muted-foreground">Define new entity structure</p>
                    </div>
                  </button>
                </Link>
                <Link href="/pipelines">
                  <button className="w-full flex items-center space-x-3 p-3 text-left border rounded-lg hover:bg-accent transition-colors">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-blue-100 text-blue-600">
                      <Upload className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">Import Data</p>
                      <p className="text-xs text-muted-foreground">Upload CSV, JSON, or XML</p>
                    </div>
                  </button>
                </Link>
                <Link href="/quality">
                  <button className="w-full flex items-center space-x-3 p-3 text-left border rounded-lg hover:bg-accent transition-colors">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-purple-100 text-purple-600">
                      <Shield className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">Configure Rules</p>
                      <p className="text-xs text-muted-foreground">Quality & matching rules</p>
                    </div>
                  </button>
                </Link>
              </CardContent>
            </Card>

            {/* Recent Activity */}
            <Card data-testid="card-recent-activity">
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {recentActivities.map((activity) => (
                    <div key={activity.id} className="flex items-start space-x-3">
                      <div className={`w-8 h-8 bg-${activity.type === 'success' ? 'green' : activity.type === 'warning' ? 'yellow' : 'blue'}-100 rounded-full flex items-center justify-center flex-shrink-0`}>
                        <activity.icon className={`h-4 w-4 ${activity.color}`} />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-foreground">{activity.title}</p>
                        <p className="text-xs text-muted-foreground">{activity.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <Button variant="ghost" size="sm" className="w-full mt-4" data-testid="button-view-all-activity">
                  View All Activity
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Active Data Pipelines */}
        <Card data-testid="card-active-pipelines">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Active Data Pipelines</CardTitle>
              <Button variant="ghost" size="sm" data-testid="button-manage-pipelines">
                Manage Pipelines
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {activePipelines.map((pipeline) => (
                <div key={pipeline.id} className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center space-x-4">
                    <div className={`w-10 h-10 bg-${pipeline.status === 'success' ? 'green' : pipeline.status === 'running' ? 'blue' : 'red'}-100 rounded-lg flex items-center justify-center`}>
                      {pipeline.status === 'running' ? (
                        <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <pipeline.icon className={`h-5 w-5 ${pipeline.color}`} />
                      )}
                    </div>
                    <div>
                      <h4 className="font-medium text-foreground">{pipeline.name}</h4>
                      <p className="text-xs text-muted-foreground">
                        {pipeline.status === 'success' && `Last run: ${pipeline.lastRun} • Next: ${pipeline.nextRun}`}
                        {pipeline.status === 'running' && `Running • Started: ${pipeline.startedAt}`}
                        {pipeline.status === 'failed' && `Failed • Last attempt: ${pipeline.lastAttempt}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4">
                    <div className="text-right">
                      {pipeline.status === 'success' && (
                        <>
                          <p className="text-sm text-foreground">{pipeline.recordsProcessed} records processed</p>
                          <p className="text-xs text-green-600">Success</p>
                        </>
                      )}
                      {pipeline.status === 'running' && (
                        <>
                          <div className="w-32 bg-muted rounded-full h-2 mb-1">
                            <div 
                              className="bg-blue-500 h-2 rounded-full transition-all duration-300" 
                              style={{ width: `${pipeline.progress}%` }}
                            ></div>
                          </div>
                          <p className="text-xs text-blue-600">{pipeline.progress}% complete</p>
                        </>
                      )}
                      {pipeline.status === 'failed' && (
                        <>
                          <p className="text-sm text-foreground">Error: {pipeline.error}</p>
                          <p className="text-xs text-red-600">Failed</p>
                        </>
                      )}
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button variant="ghost" size="sm" data-testid={`button-view-pipeline-${pipeline.id}`}>
                        <Database className="h-4 w-4" />
                      </Button>
                      {pipeline.status === 'failed' && (
                        <Button variant="ghost" size="sm" data-testid={`button-retry-pipeline-${pipeline.id}`}>
                          <Play className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}

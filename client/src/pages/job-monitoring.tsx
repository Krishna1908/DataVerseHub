import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { DataPipeline, PipelineRun } from "@shared/schema";
import { 
  TrendingUp, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertTriangle,
  Play,
  Pause,
  RotateCcw,
  Eye,
  Activity,
  Calendar,
  ChevronDown,
  AlertCircle,
  CheckCircle2
} from "lucide-react";

export default function JobMonitoring() {
  const [selectedPipeline, setSelectedPipeline] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState("history");
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [showLogsDialog, setShowLogsDialog] = useState(false);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();

  const { data: pipelines } = useQuery<DataPipeline[]>({
    queryKey: ["/api/pipelines"],
  });

  const { data: recentRuns } = useQuery<PipelineRun[]>({
    queryKey: ["/api/pipeline-runs"],
    refetchInterval: 2000, // Refresh every 2 seconds for real-time updates
  });

  // Get pipeline name mapping
  const pipelineMap = pipelines?.reduce((acc, pipeline) => {
    acc[pipeline.id] = pipeline.name;
    return acc;
  }, {} as Record<string, string>) || {};

  // Sample pipeline execution data based on Customer Demo Import (fallback)
  const samplePipelineRuns = [
    {
      id: "run-1",
      pipelineName: "Customer Demo Import",
      status: "SUCCESS",
      startTime: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // 15 mins ago
      endTime: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // 10 mins ago
      duration: "5m 12s",
      recordsProcessed: 5,
      recordsSuccess: 5,
      recordsFailed: 0,
      runBy: "Admin User",
      logs: "2024-09-17 11:45:00 - Pipeline started\n2024-09-17 11:45:01 - CSV file uploaded: Trail_1758109148152.csv\n2024-09-17 11:45:02 - Validation started for 5 records\n2024-09-17 11:45:03 - All records passed validation\n2024-09-17 11:45:04 - Inserting records into Individual Customer entity\n2024-09-17 11:45:12 - Pipeline completed successfully"
    },
    {
      id: "run-2", 
      pipelineName: "Customer Demo Import",
      status: "FAILED",
      startTime: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2 hours ago
      endTime: new Date(Date.now() - 2 * 60 * 60 * 1000 + 30000).toISOString(), // 2 hours ago + 30s
      duration: "30s",
      recordsProcessed: 0,
      recordsSuccess: 0,
      recordsFailed: 0,
      runBy: "Admin User",
      errorMessage: "Validation configuration mismatch - requiredFields not found",
      logs: "2024-09-17 09:45:00 - Pipeline started\n2024-09-17 09:45:01 - CSV file uploaded\n2024-09-17 09:45:02 - Error: Pipeline validation config format mismatch\n2024-09-17 09:45:30 - Pipeline failed"
    },
    {
      id: "run-3",
      pipelineName: "Customer Demo Import", 
      status: "RUNNING",
      startTime: new Date(Date.now() - 2 * 60 * 1000).toISOString(), // 2 mins ago
      endTime: null,
      duration: "2m 15s",
      recordsProcessed: 3,
      recordsSuccess: 3,
      recordsFailed: 0,
      runBy: "Admin User",
      progress: 60,
      logs: "2024-09-17 11:50:00 - Pipeline started\n2024-09-17 11:50:01 - CSV file uploaded\n2024-09-17 11:50:02 - Processing record 1 of 5\n2024-09-17 11:50:05 - Processing record 2 of 5\n2024-09-17 11:50:08 - Processing record 3 of 5"
    }
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "SUCCESS":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "FAILED":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "RUNNING":
        return <Clock className="h-4 w-4 text-blue-600 animate-spin" />;
      default:
        return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "SUCCESS":
        return <Badge className="bg-green-100 text-green-800">Success</Badge>;
      case "FAILED":
        return <Badge className="bg-red-100 text-red-800">Failed</Badge>;
      case "RUNNING":
        return <Badge className="bg-blue-100 text-blue-800">Running</Badge>;
      default:
        return <Badge className="bg-yellow-100 text-yellow-800">Unknown</Badge>;
    }
  };

  const formatDuration = (start: string, end: string | null) => {
    if (!end) {
      const duration = Math.floor((Date.now() - new Date(start).getTime()) / 1000);
      const minutes = Math.floor(duration / 60);
      const seconds = duration % 60;
      return `${minutes}m ${seconds}s`;
    }
    const duration = Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 1000);
    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;
    return `${minutes}m ${seconds}s`;
  };

  // Use real data if available, otherwise fallback to sample data
  const displayRuns = recentRuns && recentRuns.length > 0 ? recentRuns : samplePipelineRuns;

  const jobStats = {
    totalRuns: displayRuns.length,
    successfulRuns: displayRuns.filter(r => r.status === "SUCCESS").length,
    failedRuns: displayRuns.filter(r => r.status === "FAILED").length,
    runningJobs: displayRuns.filter(r => r.status === "RUNNING").length
  };

  // Parse pipeline logs for real-time notifications
  const parseLogEntries = (logs: string) => {
    if (!logs) return [];
    const lines = logs.split('\n').filter(line => line.trim());
    return lines.map((line, index) => {
      const match = line.match(/^\[(.*?)\] (.*)$/);
      if (match) {
        return {
          id: index,
          timestamp: match[1],
          message: match[2],
          time: new Date(match[1]).toLocaleTimeString()
        };
      }
      return {
        id: index,
        timestamp: new Date().toISOString(),
        message: line,
        time: new Date().toLocaleTimeString()
      };
    });
  };

  // Get latest pipeline run logs for notifications
  const latestRun = displayRuns?.[0];
  const logEntries = latestRun?.logs ? parseLogEntries(latestRun.logs) : [];
  
  // Filter to show only recent log entries (last 10)
  const recentLogEntries = logEntries.slice(-10).reverse();

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-job-monitoring-title">
              Job Monitoring
            </h2>
            <p className="text-muted-foreground">
              Monitor pipeline executions and job performance in real-time
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <Button 
              variant="outline" 
              data-testid="button-refresh-jobs"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ['/api/pipeline-runs'] });
                queryClient.invalidateQueries({ queryKey: ['/api/pipelines'] });
              }}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card data-testid="card-total-runs">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-foreground">{jobStats.totalRuns}</div>
                  <p className="text-sm text-muted-foreground">Total Runs</p>
                </div>
                <Activity className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-successful-runs">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-green-600">{jobStats.successfulRuns}</div>
                  <p className="text-sm text-muted-foreground">Successful</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-failed-runs">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-red-600">{jobStats.failedRuns}</div>
                  <p className="text-sm text-muted-foreground">Failed</p>
                </div>
                <XCircle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-running-jobs">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-blue-600">{jobStats.runningJobs}</div>
                  <p className="text-sm text-muted-foreground">Running</p>
                </div>
                <Clock className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Real-time Pipeline Log Notifications */}
        {recentLogEntries.length > 0 && (
          <Card data-testid="card-pipeline-notifications">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center space-x-2">
                    <Activity className="h-5 w-5 text-blue-500" />
                    <span>Latest Pipeline Activity</span>
                  </CardTitle>
                  <CardDescription>
                    Recent log entries from: {latestRun ? ('pipelineId' in latestRun ? pipelineMap[latestRun.pipelineId] || 'Unknown Pipeline' : latestRun.pipelineName || 'Unknown Pipeline') : 'N/A'}
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-xs">
                  Live Updates
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-64">
                <div className="space-y-2">
                  {recentLogEntries.map((entry) => (
                    <div 
                      key={entry.id} 
                      className="flex items-start space-x-3 p-3 rounded-lg bg-muted/30 border-l-2 border-blue-500"
                      data-testid={`notification-log-${entry.id}`}
                    >
                      <div className="flex-shrink-0">
                        <div className="w-2 h-2 bg-blue-500 rounded-full mt-2"></div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium text-foreground">
                            {entry.message}
                          </p>
                          <span className="text-xs text-muted-foreground ml-2">
                            {entry.time}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-4">
              <div className="flex-1">
                <Select value={selectedPipeline} onValueChange={setSelectedPipeline}>
                  <SelectTrigger data-testid="select-pipeline-filter">
                    <SelectValue placeholder="Filter by pipeline" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Pipelines</SelectItem>
                    <SelectItem value="customer-demo">Customer Demo Import</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger data-testid="select-status-filter">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="SUCCESS">Success</SelectItem>
                    <SelectItem value="FAILED">Failed</SelectItem>
                    <SelectItem value="RUNNING">Running</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="history" data-testid="tab-execution-history">Execution History</TabsTrigger>
            <TabsTrigger value="recent" data-testid="tab-recent-runs">Recent Runs</TabsTrigger>
            <TabsTrigger value="active" data-testid="tab-active-jobs">Active Jobs</TabsTrigger>
          </TabsList>

          <TabsContent value="history" className="space-y-4">
            {/* Execution History Table */}
            <Card>
              <CardHeader>
                <CardTitle>Pipeline Execution History</CardTitle>
                <CardDescription>
                  Detailed execution history with column-level filtering
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-gray-50 dark:bg-gray-700">
                        <TableHead className="min-w-[200px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">Pipeline Name</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.pipelineName || ''}
                              onChange={(e) => setColumnFilters(prev => ({ ...prev, pipelineName: e.target.value }))}
                              className="h-7 text-xs"
                              data-testid="filter-pipelineName"
                            />
                          </div>
                        </TableHead>
                        <TableHead className="min-w-[120px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">Status</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.status || ''}
                              onChange={(e) => setColumnFilters(prev => ({ ...prev, status: e.target.value }))}
                              className="h-7 text-xs"
                              data-testid="filter-status"
                            />
                          </div>
                        </TableHead>
                        <TableHead className="min-w-[180px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">Execution Time</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.startTime || ''}
                              onChange={(e) => setColumnFilters(prev => ({ ...prev, startTime: e.target.value }))}
                              className="h-7 text-xs"
                              data-testid="filter-startTime"
                            />
                          </div>
                        </TableHead>
                        <TableHead className="min-w-[100px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">Duration</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.duration || ''}
                              onChange={(e) => setColumnFilters(prev => ({ ...prev, duration: e.target.value }))}
                              className="h-7 text-xs"
                              data-testid="filter-duration"
                            />
                          </div>
                        </TableHead>
                        <TableHead className="min-w-[120px]">
                          <div className="font-semibold text-xs">Records</div>
                        </TableHead>
                        <TableHead className="min-w-[120px]">
                          <div className="font-semibold text-xs">Success Rate</div>
                        </TableHead>
                        <TableHead className="w-24">
                          <div className="font-semibold text-xs">Actions</div>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {displayRuns
                        .filter((run) => {
                          // Column-specific filters
                          const pipelineName = 'pipelineId' in run 
                            ? pipelineMap[run.pipelineId] || 'Unknown Pipeline' 
                            : run.pipelineName || 'Unknown Pipeline';
                          
                          if (columnFilters.pipelineName && !pipelineName.toLowerCase().includes(columnFilters.pipelineName.toLowerCase())) {
                            return false;
                          }
                          if (columnFilters.status && !run.status.toLowerCase().includes(columnFilters.status.toLowerCase())) {
                            return false;
                          }
                          if (columnFilters.startTime && !String(run.startTime || '').toLowerCase().includes(columnFilters.startTime.toLowerCase())) {
                            return false;
                          }
                          if (columnFilters.duration) {
                            const durationStr = run.startTime ? formatDuration(run.startTime.toString(), run.endTime?.toString() || null) : 'N/A';
                            if (!durationStr.toLowerCase().includes(columnFilters.duration.toLowerCase())) {
                              return false;
                            }
                          }
                          
                          return true;
                        })
                        .map((run) => {
                          const pipelineName = 'pipelineId' in run 
                            ? pipelineMap[run.pipelineId] || 'Unknown Pipeline' 
                            : run.pipelineName || 'Unknown Pipeline';
                          const successRate = (run.recordsProcessed || 0) > 0 
                            ? Math.round(((run.recordsSuccess || 0) / (run.recordsProcessed || 1)) * 100)
                            : 0;

                          return (
                            <TableRow 
                              key={run.id} 
                              className="hover:bg-gray-50 dark:hover:bg-gray-700"
                              data-testid={`row-execution-${run.id}`}
                            >
                              <TableCell className="font-medium">
                                {pipelineName}
                              </TableCell>
                              <TableCell>
                                {getStatusBadge(run.status)}
                              </TableCell>
                              <TableCell className="text-sm">
                                {run.startTime ? new Date(run.startTime).toLocaleString() : 'N/A'}
                              </TableCell>
                              <TableCell className="text-sm">
                                {run.startTime ? formatDuration(run.startTime.toString(), run.endTime?.toString() || null) : 'N/A'}
                              </TableCell>
                              <TableCell className="text-sm">
                                {run.recordsProcessed || 0}
                              </TableCell>
                              <TableCell className="text-sm">
                                <div className="flex items-center space-x-2">
                                  <span>{successRate}%</span>
                                  {successRate === 100 ? (
                                    <CheckCircle className="h-4 w-4 text-green-600" />
                                  ) : successRate === 0 && run.status === 'FAILED' ? (
                                    <XCircle className="h-4 w-4 text-red-600" />
                                  ) : null}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  data-testid={`button-view-logs-table-${run.id}`}
                                  onClick={() => {
                                    setSelectedRun(run);
                                    setShowLogsDialog(true);
                                  }}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                    </TableBody>
                  </Table>
                  {displayRuns.filter((run) => {
                    const pipelineName = 'pipelineId' in run 
                      ? pipelineMap[run.pipelineId] || 'Unknown Pipeline' 
                      : run.pipelineName || 'Unknown Pipeline';
                    
                    if (columnFilters.pipelineName && !pipelineName.toLowerCase().includes(columnFilters.pipelineName.toLowerCase())) {
                      return false;
                    }
                    if (columnFilters.status && !run.status.toLowerCase().includes(columnFilters.status.toLowerCase())) {
                      return false;
                    }
                    if (columnFilters.startTime && !String(run.startTime || '').toLowerCase().includes(columnFilters.startTime.toLowerCase())) {
                      return false;
                    }
                    if (columnFilters.duration) {
                      const durationStr = run.startTime ? formatDuration(run.startTime.toString(), run.endTime?.toString() || null) : 'N/A';
                      if (!durationStr.toLowerCase().includes(columnFilters.duration.toLowerCase())) {
                        return false;
                      }
                    }
                    return true;
                  }).length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      No executions match the current filters
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="recent" className="space-y-4">
            {/* Recent Pipeline Runs */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Pipeline Runs</CardTitle>
                <CardDescription>
                  Latest executions of your data pipelines
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {displayRuns.map((run) => (
                    <Card key={run.id} className="p-4" data-testid={`card-pipeline-run-${run.id}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center space-x-3 mb-2">
                            {getStatusIcon(run.status)}
                            <h4 className="font-semibold">
                              {'pipelineId' in run ? pipelineMap[run.pipelineId] || 'Unknown Pipeline' : run.pipelineName}
                            </h4>
                            {getStatusBadge(run.status)}
                            <span className="text-sm text-muted-foreground">
                              Run ID: {run.id}
                            </span>
                          </div>
                          
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                              <span className="text-muted-foreground">Started:</span>
                              <div className="font-medium">
                                {run.startTime ? new Date(run.startTime).toLocaleTimeString() : 'N/A'}
                              </div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Duration:</span>
                              <div className="font-medium">
                                {run.startTime ? formatDuration(run.startTime.toString(), run.endTime?.toString() || null) : 'N/A'}
                              </div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Records:</span>
                              <div className="font-medium">
                                {run.recordsProcessed || 0} processed
                              </div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Success Rate:</span>
                              <div className="font-medium">
                                {(run.recordsProcessed || 0) > 0 
                                  ? Math.round(((run.recordsSuccess || 0) / (run.recordsProcessed || 1)) * 100)
                                  : 0}%
                              </div>
                            </div>
                          </div>

                          {run.status === "RUNNING" && 'progress' in run && run.progress && (
                            <div className="mt-3">
                              <div className="flex justify-between text-sm mb-1">
                                <span>Progress</span>
                                <span>{run.progress}%</span>
                              </div>
                              <Progress value={run.progress} className="h-2" />
                            </div>
                          )}

                          {run.errorMessage && (
                            <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
                              <strong>Error:</strong> {run.errorMessage}
                            </div>
                          )}
                        </div>
                        
                        <div className="flex items-center space-x-2 ml-4">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            data-testid={`button-view-logs-${run.id}`}
                            onClick={() => {
                              setSelectedRun(run);
                              setShowLogsDialog(true);
                            }}
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            View Logs
                          </Button>
                          {run.status === "RUNNING" && (
                            <Button variant="outline" size="sm" data-testid={`button-stop-${run.id}`}>
                              <Pause className="mr-2 h-4 w-4" />
                              Stop
                            </Button>
                          )}
                          {run.status === "FAILED" && (
                            <Button variant="outline" size="sm" data-testid={`button-retry-${run.id}`}>
                              <Play className="mr-2 h-4 w-4" />
                              Retry
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="active" className="space-y-4">
            {/* Active Jobs */}
            <Card>
              <CardHeader>
                <CardTitle>Active Jobs</CardTitle>
                <CardDescription>
                  Currently running pipeline executions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {displayRuns.filter(run => run.status === "RUNNING").map((run) => (
                    <Card key={run.id} className="p-4 border-l-4 border-l-blue-500" data-testid={`card-active-job-${run.id}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center space-x-3 mb-3">
                            <Clock className="h-5 w-5 text-blue-600 animate-spin" />
                            <h4 className="font-semibold">
                              {'pipelineId' in run ? pipelineMap[run.pipelineId] || 'Unknown Pipeline' : run.pipelineName}
                            </h4>
                            <Badge className="bg-blue-100 text-blue-800">Running</Badge>
                          </div>

                          <div className="space-y-3">
                            <div className="flex justify-between text-sm">
                              <span>Progress: {'progress' in run ? (run.progress || 0) : 0}%</span>
                              <span>Running for {run.startTime ? formatDuration(run.startTime.toString(), null) : 'N/A'}</span>
                            </div>
                            <Progress value={'progress' in run ? (run.progress || 0) : 0} className="h-3" />
                            
                            <div className="text-sm text-muted-foreground">
                              Processing record {run.recordsProcessed || 0} of 5...
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex items-center space-x-2 ml-4">
                          <Button variant="outline" size="sm" data-testid={`button-pause-${run.id}`}>
                            <Pause className="mr-2 h-4 w-4" />
                            Pause
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            data-testid={`button-view-active-logs-${run.id}`}
                            onClick={() => {
                              setSelectedRun(run);
                              setShowLogsDialog(true);
                            }}
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            Live Logs
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                  
                  {displayRuns.filter(run => run.status === "RUNNING").length === 0 && (
                    <div className="text-center py-8">
                      <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <h3 className="text-lg font-semibold mb-2">No Active Jobs</h3>
                      <p className="text-muted-foreground">
                        All pipeline executions have completed. Start a new pipeline to see active jobs here.
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Logs Dialog */}
        <Dialog open={showLogsDialog} onOpenChange={setShowLogsDialog}>
          <DialogContent className="max-w-6xl max-h-[85vh]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                Pipeline Execution Logs
              </DialogTitle>
              <DialogDescription>
                {selectedRun && (
                  <span>
                    {selectedRun.pipelineId 
                      ? pipelineMap[selectedRun.pipelineId] || 'Unknown Pipeline'
                      : selectedRun.pipelineName || 'Unknown Pipeline'
                    } - Run ID: {selectedRun.id}
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>
            
            {selectedRun?.executionDetails?.stages && selectedRun.executionDetails.stages.length > 0 ? (
              <Tabs defaultValue="stages" className="w-full">
                <TabsList>
                  <TabsTrigger value="stages">Stage Details</TabsTrigger>
                  <TabsTrigger value="logs">Raw Logs</TabsTrigger>
                </TabsList>
                
                <TabsContent value="stages" className="mt-4">
                  <ScrollArea className="h-[58vh]">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-3 gap-4 mb-4">
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-2xl font-bold text-green-600">
                            {selectedRun.executionDetails.summary.successfulStages || 0}
                          </div>
                          <div className="text-sm text-muted-foreground">Successful Stages</div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-2xl font-bold text-red-600">
                            {selectedRun.executionDetails.summary.failedStages || 0}
                          </div>
                          <div className="text-sm text-muted-foreground">Failed Stages</div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-2xl font-bold text-blue-600">
                            {selectedRun.executionDetails.summary.totalStages || 0}
                          </div>
                          <div className="text-sm text-muted-foreground">Total Stages</div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Stage Breakdown */}
                    <Accordion type="multiple" className="space-y-2">
                      {selectedRun.executionDetails.stages.map((stage: any, idx: number) => (
                        <AccordionItem key={idx} value={`stage-${idx}`} className="border rounded-lg px-4">
                          <AccordionTrigger className="hover:no-underline">
                            <div className="flex items-center justify-between w-full pr-4">
                              <div className="flex items-center gap-3">
                                {stage.recordsFailed > 0 ? (
                                  <AlertCircle className="h-5 w-5 text-red-500" />
                                ) : (
                                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                                )}
                                <div className="text-left">
                                  <div className="font-semibold">{stage.stage}</div>
                                  <div className="text-sm text-muted-foreground">
                                    {stage.recordsIn} in → {stage.recordsOut} out 
                                    {stage.recordsFailed > 0 && (
                                      <span className="text-red-600 ml-2">
                                        • {stage.recordsFailed} failed
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {stage.duration ? `${(stage.duration / 1000).toFixed(2)}s` : 'N/A'}
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent>
                            <div className="pt-4 space-y-4">
                              {/* Stage Metrics */}
                              <div className="grid grid-cols-4 gap-4 text-sm">
                                <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded">
                                  <div className="font-semibold text-blue-700 dark:text-blue-300">Records In</div>
                                  <div className="text-2xl font-bold text-blue-600">{stage.recordsIn}</div>
                                </div>
                                <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded">
                                  <div className="font-semibold text-green-700 dark:text-green-300">Records Out</div>
                                  <div className="text-2xl font-bold text-green-600">{stage.recordsOut}</div>
                                </div>
                                <div className="bg-red-50 dark:bg-red-900/20 p-3 rounded">
                                  <div className="font-semibold text-red-700 dark:text-red-300">Failed</div>
                                  <div className="text-2xl font-bold text-red-600">{stage.recordsFailed}</div>
                                </div>
                                <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded">
                                  <div className="font-semibold text-gray-700 dark:text-gray-300">Duration</div>
                                  <div className="text-2xl font-bold">{stage.duration ? `${(stage.duration / 1000).toFixed(2)}s` : 'N/A'}</div>
                                </div>
                              </div>

                              {/* Error Details */}
                              {stage.errors && stage.errors.length > 0 && (
                                <div>
                                  <h4 className="font-semibold mb-2 text-red-600 flex items-center gap-2">
                                    <AlertTriangle className="h-4 w-4" />
                                    Error Details ({stage.errors.length} records)
                                  </h4>
                                  <div className="border rounded overflow-hidden">
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead>Record</TableHead>
                                          <TableHead>Error Message</TableHead>
                                          <TableHead>Field</TableHead>
                                          <TableHead>Value</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {stage.errors.slice(0, 10).map((error: any, errorIdx: number) => (
                                          <TableRow key={errorIdx}>
                                            <TableCell className="font-mono text-sm">
                                              {error.recordIdentifier}
                                            </TableCell>
                                            <TableCell className="text-sm text-red-600">
                                              {error.errorMessage}
                                            </TableCell>
                                            <TableCell className="text-sm">
                                              {error.field || '-'}
                                            </TableCell>
                                            <TableCell className="text-sm font-mono">
                                              {error.value ? `"${error.value}"` : '-'}
                                            </TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                    {stage.errors.length > 10 && (
                                      <div className="p-2 bg-muted text-sm text-center text-muted-foreground">
                                        ... and {stage.errors.length - 10} more errors
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  </ScrollArea>
                </TabsContent>
                
                <TabsContent value="logs" className="mt-4">
                  <ScrollArea className="h-[58vh] w-full rounded border bg-muted p-4">
                    <div className="space-y-2 text-sm font-mono">
                      {selectedRun.logs ? (
                        selectedRun.logs.split('\n').map((log: string, index: number) => (
                          <div 
                            key={index} 
                            className={`p-1 rounded ${
                              log.includes('Error') || log.includes('FAILED') 
                                ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                                : log.includes('SUCCESS') || log.includes('complete')
                                ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                                : log.includes('Step') || log.includes('Starting')
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                                : 'text-foreground'
                            }`}
                          >
                            {log}
                          </div>
                        ))
                      ) : (
                        <div className="text-muted-foreground text-center py-8">
                          No logs available for this pipeline run.
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            ) : (
              <ScrollArea className="h-[60vh] w-full rounded border bg-muted p-4">
                <div className="space-y-2 text-sm font-mono">
                  {selectedRun?.logs ? (
                    selectedRun.logs.split('\n').map((log: string, index: number) => (
                      <div 
                        key={index} 
                        className={`p-1 rounded ${
                          log.includes('Error') || log.includes('FAILED') 
                            ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                            : log.includes('SUCCESS') || log.includes('complete')
                            ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                            : log.includes('Step') || log.includes('Starting')
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                            : 'text-foreground'
                        }`}
                      >
                        {log}
                      </div>
                    ))
                  ) : (
                    <div className="text-muted-foreground text-center py-8">
                      No logs available for this pipeline run.
                    </div>
                  )}
                </div>
              </ScrollArea>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
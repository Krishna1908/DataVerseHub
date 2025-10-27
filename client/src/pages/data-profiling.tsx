import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from "recharts";
import { 
  BarChart3, 
  CheckCircle, 
  AlertTriangle, 
  XCircle,
  TrendingUp,
  Database,
  Target,
  Eye,
  RefreshCw,
  Download,
  Filter
} from "lucide-react";
import { EntityDefinition } from "@shared/schema";
import { exportToCSV } from "@/lib/exportUtils";
import { useToast } from "@/hooks/use-toast";

interface FieldMetric {
  field: string;
  score: number;
  status: "excellent" | "good" | "warning" | "poor";
  totalRecords: number;
  validRecords: number;
}

interface QualityMetrics {
  completeness: FieldMetric[];
  consistency: FieldMetric[];
  uniqueness: FieldMetric[];
  overallQualityScore: number;
  overallStatus: "excellent" | "good" | "warning" | "poor";
  totalRecords: number;
}

interface DataProfileStats {
  fieldCount: number;
  recordCount: number;
  completenessAvg: number;
  consistencyAvg: number;
  uniquenessAvg: number;
  lastUpdated: string;
}

export default function DataProfiling() {
  const [selectedEntity, setSelectedEntity] = useState<string>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { toast } = useToast();

  // Fetch entities for entity selection
  const { data: entities } = useQuery({
    queryKey: ["/api/entities"],
    queryFn: async () => {
      const response = await fetch("/api/entities", { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch entities");
      return response.json();
    },
  });

  // Fetch data profiling metrics
  const { data: profilingData, isLoading: isLoadingProfiling, refetch: refetchProfiling } = useQuery({
    queryKey: ["/api/data-profiling", selectedEntity],
    queryFn: async (): Promise<QualityMetrics> => {
      const params = selectedEntity !== "all" ? `?entityId=${selectedEntity}` : "";
      const response = await fetch(`/api/data-profiling${params}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch profiling data");
      const data = await response.json();
      return data as QualityMetrics;
    },
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetchProfiling();
    setIsRefreshing(false);
  };

  const handleExportReport = () => {
    if (!profilingData) {
      toast({
        title: "No data to export",
        description: "There is no profiling data available to export",
        variant: "destructive",
      });
      return;
    }

    const allMetrics = [
      ...(profilingData.completeness?.map(m => ({ ...m, type: 'Completeness' })) || []),
      ...(profilingData.consistency?.map(m => ({ ...m, type: 'Consistency' })) || []),
      ...(profilingData.uniqueness?.map(m => ({ ...m, type: 'Uniqueness' })) || [])
    ];

    const exportData = allMetrics.map(metric => ({
      type: metric.type,
      field: metric.field,
      score: metric.score,
      status: metric.status,
      totalRecords: metric.totalRecords,
      validRecords: metric.validRecords,
      validPercentage: `${((metric.validRecords / metric.totalRecords) * 100).toFixed(2)}%`
    }));

    const entityName = selectedEntity === 'all' ? 'all-entities' : 
      entities?.find((e: EntityDefinition) => e.id === selectedEntity)?.name?.toLowerCase().replace(/\s+/g, '-') || 'unknown';
    
    const filename = `data-profiling-report-${entityName}-${new Date().toISOString().split('T')[0]}`;
    exportToCSV(exportData, filename);

    toast({
      title: "Export successful",
      description: `Exported profiling report to ${filename}.csv`,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "excellent": return "text-green-600 bg-green-100";
      case "good": return "text-blue-600 bg-blue-100";
      case "warning": return "text-yellow-600 bg-yellow-100";
      case "poor": return "text-red-600 bg-red-100";
      default: return "text-gray-600 bg-gray-100";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "excellent": return <CheckCircle className="h-4 w-4" />;
      case "good": return <TrendingUp className="h-4 w-4" />;
      case "warning": return <AlertTriangle className="h-4 w-4" />;
      case "poor": return <XCircle className="h-4 w-4" />;
      default: return <Database className="h-4 w-4" />;
    }
  };

  // Calculate profile stats with proper null checks
  const profileStats: DataProfileStats = {
    fieldCount: (profilingData?.completeness?.length || 0) + 
                (profilingData?.consistency?.length || 0) + 
                (profilingData?.uniqueness?.length || 0),
    recordCount: profilingData?.totalRecords || 0,
    completenessAvg: profilingData?.completeness ? 
      profilingData.completeness.reduce((sum, item) => sum + item.score, 0) / (profilingData.completeness.length || 1) : 0,
    consistencyAvg: profilingData?.consistency ? 
      profilingData.consistency.reduce((sum, item) => sum + item.score, 0) / (profilingData.consistency.length || 1) : 0,
    uniquenessAvg: profilingData?.uniqueness ? 
      profilingData.uniqueness.reduce((sum, item) => sum + item.score, 0) / (profilingData.uniqueness.length || 1) : 0,
    lastUpdated: new Date().toLocaleString()
  };

  // Prepare chart data
  const chartData = [
    { name: 'Completeness', score: Math.round(profileStats.completenessAvg) },
    { name: 'Consistency', score: Math.round(profileStats.consistencyAvg) },
    { name: 'Uniqueness', score: Math.round(profileStats.uniquenessAvg) },
  ];

  const pieData = [
    { name: 'Excellent', value: 0, color: '#10b981' },
    { name: 'Good', value: 0, color: '#3b82f6' },
    { name: 'Warning', value: 0, color: '#f59e0b' },
    { name: 'Poor', value: 0, color: '#ef4444' },
  ];

  // Calculate status distribution
  const allMetrics = [
    ...(profilingData?.completeness || []),
    ...(profilingData?.consistency || []),
    ...(profilingData?.uniqueness || [])
  ];

  allMetrics.forEach(metric => {
    const pieItem = pieData.find(item => item.name.toLowerCase() === metric.status);
    if (pieItem) pieItem.value++;
  });

  if (isLoadingProfiling) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Analyzing data quality...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Data Profiling</h1>
            <p className="text-muted-foreground">
              Comprehensive data quality analysis and field-level metrics
            </p>
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <Label htmlFor="entity-select">Entity:</Label>
              <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                <SelectTrigger className="w-48" data-testid="select-profiling-entity">
                  <SelectValue placeholder="Select entity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Entities</SelectItem>
                  {entities?.map((entity: EntityDefinition) => (
                    <SelectItem key={entity.id} value={entity.id}>
                      {entity.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={handleRefresh}
              disabled={isRefreshing}
              variant="outline"
              data-testid="button-refresh-profiling"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh Analysis
            </Button>
            <Button variant="outline" onClick={handleExportReport} data-testid="button-export-profiling">
              <Download className="h-4 w-4 mr-2" />
              Export Report
            </Button>
          </div>
        </div>

        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Overall Quality</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="flex items-center space-x-2">
                <div className="text-2xl font-bold">
                  {Math.round(profilingData?.overallQualityScore || 0)}%
                </div>
                <Badge className={getStatusColor(profilingData?.overallStatus || "poor")}>
                  {getStatusIcon(profilingData?.overallStatus || "poor")}
                  <span className="ml-1 capitalize">{profilingData?.overallStatus || "Unknown"}</span>
                </Badge>
              </div>
              <Progress 
                value={profilingData?.overallQualityScore || 0} 
                className="mt-2" 
                data-testid="progress-overall-quality"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Records</CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-total-records">
                {profilingData?.totalRecords?.toLocaleString() || 0}
              </div>
              <p className="text-xs text-muted-foreground">
                Across {selectedEntity === "all" ? "all entities" : "selected entity"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Analyzed Fields</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-analyzed-fields">
                {allMetrics.length}
              </div>
              <p className="text-xs text-muted-foreground">
                Quality metrics calculated
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Last Updated</CardTitle>
              <Eye className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-sm font-bold">
                {profileStats.lastUpdated}
              </div>
              <p className="text-xs text-muted-foreground">
                Real-time analysis
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview" data-testid="tab-profiling-overview">Overview</TabsTrigger>
            <TabsTrigger value="completeness" data-testid="tab-profiling-completeness">Completeness</TabsTrigger>
            <TabsTrigger value="consistency" data-testid="tab-profiling-consistency">Consistency</TabsTrigger>
            <TabsTrigger value="uniqueness" data-testid="tab-profiling-uniqueness">Uniqueness</TabsTrigger>
            <TabsTrigger value="details" data-testid="tab-profiling-details">Field Details</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Quality Metrics Chart */}
              <Card>
                <CardHeader>
                  <CardTitle>Quality Metrics Overview</CardTitle>
                  <CardDescription>Average scores across all quality dimensions</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis domain={[0, 100]} />
                      <Tooltip formatter={(value) => [`${value}%`, 'Score']} />
                      <Bar dataKey="score" fill="#3b82f6" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Status Distribution */}
              <Card>
                <CardHeader>
                  <CardTitle>Quality Status Distribution</CardTitle>
                  <CardDescription>Distribution of field quality statuses</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={pieData.filter(item => item.value > 0)}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, value }) => `${name}: ${value}`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Completeness Tab */}
          <TabsContent value="completeness" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Data Completeness Analysis</CardTitle>
                <CardDescription>Field-level completeness metrics showing data availability</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {profilingData?.completeness?.map((metric, index) => (
                    <div key={index} className="flex items-center justify-between p-4 border rounded-lg" data-testid={`completeness-metric-${index}`}>
                      <div className="flex items-center space-x-4">
                        <div className={`p-2 rounded-full ${getStatusColor(metric.status)}`}>
                          {getStatusIcon(metric.status)}
                        </div>
                        <div>
                          <h3 className="font-medium">{metric.field}</h3>
                          <p className="text-sm text-muted-foreground">
                            {metric.validRecords} of {metric.totalRecords} records have valid data
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="text-right">
                          <div className="text-lg font-semibold">{metric.score}%</div>
                          <Badge variant="outline" className={getStatusColor(metric.status)}>
                            {metric.status}
                          </Badge>
                        </div>
                        <Progress value={metric.score} className="w-24" />
                      </div>
                    </div>
                  )) || <p className="text-muted-foreground text-center py-8">No completeness data available</p>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Consistency Tab */}
          <TabsContent value="consistency" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Data Consistency Analysis</CardTitle>
                <CardDescription>Field-level consistency metrics showing data format adherence</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {profilingData?.consistency?.map((metric, index) => (
                    <div key={index} className="flex items-center justify-between p-4 border rounded-lg" data-testid={`consistency-metric-${index}`}>
                      <div className="flex items-center space-x-4">
                        <div className={`p-2 rounded-full ${getStatusColor(metric.status)}`}>
                          {getStatusIcon(metric.status)}
                        </div>
                        <div>
                          <h3 className="font-medium">{metric.field}</h3>
                          <p className="text-sm text-muted-foreground">
                            {metric.validRecords} of {metric.totalRecords} records follow expected format
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="text-right">
                          <div className="text-lg font-semibold">{metric.score}%</div>
                          <Badge variant="outline" className={getStatusColor(metric.status)}>
                            {metric.status}
                          </Badge>
                        </div>
                        <Progress value={metric.score} className="w-24" />
                      </div>
                    </div>
                  )) || <p className="text-muted-foreground text-center py-8">No consistency data available</p>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Uniqueness Tab */}
          <TabsContent value="uniqueness" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Data Uniqueness Analysis</CardTitle>
                <CardDescription>Field-level uniqueness metrics showing duplicate detection</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {profilingData?.uniqueness?.map((metric, index) => (
                    <div key={index} className="flex items-center justify-between p-4 border rounded-lg" data-testid={`uniqueness-metric-${index}`}>
                      <div className="flex items-center space-x-4">
                        <div className={`p-2 rounded-full ${getStatusColor(metric.status)}`}>
                          {getStatusIcon(metric.status)}
                        </div>
                        <div>
                          <h3 className="font-medium">{metric.field}</h3>
                          <p className="text-sm text-muted-foreground">
                            {metric.validRecords} of {metric.totalRecords} records are unique
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="text-right">
                          <div className="text-lg font-semibold">{metric.score}%</div>
                          <Badge variant="outline" className={getStatusColor(metric.status)}>
                            {metric.status}
                          </Badge>
                        </div>
                        <Progress value={metric.score} className="w-24" />
                      </div>
                    </div>
                  )) || <p className="text-muted-foreground text-center py-8">No uniqueness data available</p>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Field Details Tab */}
          <TabsContent value="details" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Detailed Field Analysis</CardTitle>
                <CardDescription>Comprehensive view of all field metrics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="text-left p-3 font-medium">Field</th>
                        <th className="text-left p-3 font-medium">Type</th>
                        <th className="text-left p-3 font-medium">Score</th>
                        <th className="text-left p-3 font-medium">Status</th>
                        <th className="text-left p-3 font-medium">Valid Records</th>
                        <th className="text-left p-3 font-medium">Total Records</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allMetrics.map((metric, index) => {
                        const metricType = profilingData?.completeness?.includes(metric) ? 'Completeness' :
                                         profilingData?.consistency?.includes(metric) ? 'Consistency' : 'Uniqueness';
                        return (
                          <tr key={index} className="border-t hover:bg-muted/30" data-testid={`detail-metric-${index}`}>
                            <td className="p-3 font-medium">{metric.field}</td>
                            <td className="p-3">
                              <Badge variant="outline">{metricType}</Badge>
                            </td>
                            <td className="p-3 font-semibold">{metric.score}%</td>
                            <td className="p-3">
                              <Badge className={getStatusColor(metric.status)}>
                                {getStatusIcon(metric.status)}
                                <span className="ml-1 capitalize">{metric.status}</span>
                              </Badge>
                            </td>
                            <td className="p-3">{metric.validRecords.toLocaleString()}</td>
                            <td className="p-3">{metric.totalRecords.toLocaleString()}</td>
                          </tr>
                        );
                      })}
                      {allMetrics.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-muted-foreground">
                            No profiling data available. Select an entity and refresh to generate analysis.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
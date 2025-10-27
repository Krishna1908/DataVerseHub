import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { QualityRule, EntityDefinition, DataDomain, QualityMetrics, LovDefinition, LovValue } from "@shared/schema";
import { RuleBuilder } from "@/components/quality/rule-builder";
import { DataTable } from "@/components/data-table/data-table";
import { createQualityRulesColumns } from "@/components/quality/quality-rules-table";
import { Link } from "wouter";
import { 
  Plus, 
  Shield, 
  BarChart3,
  Settings,
  Edit,
  Trash2,
  ExternalLink,
  Target,
  Crown,
  Eye,
  Copy
} from "lucide-react";

export default function DataQuality() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isRuleBuilderOpen, setIsRuleBuilderOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<QualityRule | null>(null);
  const [testingRuleId, setTestingRuleId] = useState<string | null>(null);
  const [testResultsByRule, setTestResultsByRule] = useState<Record<string, {
    ruleValid: boolean;
    totalRecords: number;
    passedRecords: number;
    failedRecords: number;
    violations: Array<{
      recordIndex: number;
      recordId: string;
      field: string;
      value: any;
      errorMessage: string;
    }>;
    executionTime: number;
    ruleExpression: string;
  }>>({}); 
  const [showViolationsDialog, setShowViolationsDialog] = useState(false);
  const [activeRuleId, setActiveRuleId] = useState<string | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<string>(() => {
    // Initialize with first Product entity or "all" as fallback
    const savedEntity = localStorage.getItem('mdm-selected-entity');
    return savedEntity || "all";
  });
  const [activeTab, setActiveTab] = useState("rules");
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    entityId: "",
    ruleConfig: {
      type: "required",
      field: "",
      parameters: {},
      errorMessage: ""
    }
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: domains } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  const { data: lovs = [] } = useQuery<LovDefinition[]>({
    queryKey: ["/api/lovs"],
  });

  const { data: lovValues = [] } = useQuery<LovValue[]>({
    queryKey: ["/api/lov-values"],
  });

  // Auto-select first Product entity using useEffect to avoid state updates during render
  useEffect(() => {
    if (entities && selectedEntity === "all") {
      const productEntities = entities.filter(entity => 
        entity.name.toLowerCase().includes('product')
      );
      
      if (productEntities.length > 0) {
        const firstProductEntity = productEntities[0].id;
        setSelectedEntity(firstProductEntity);
        localStorage.setItem('mdm-selected-entity', firstProductEntity);
      }
    }
  }, [entities, selectedEntity]);

  const { data: qualityRules, isLoading } = useQuery<QualityRule[]>({
    queryKey: ["/api/quality-rules", selectedEntity === 'all' ? undefined : selectedEntity],
    queryFn: async () => {
      const url = selectedEntity && selectedEntity !== 'all' 
        ? `/api/quality-rules?entityId=${selectedEntity}` 
        : "/api/quality-rules";
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch quality rules");
      return response.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await apiRequest("POST", "/api/quality-rules", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quality-rules"] });
      setIsCreateDialogOpen(false);
      resetForm();
      toast({
        title: "Success",
        description: "Quality rule created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (ruleId: string) => {
      await apiRequest("DELETE", `/api/quality-rules/${ruleId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quality-rules"] });
      toast({
        title: "Success",
        description: "Quality rule deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await apiRequest("PUT", `/api/quality-rules/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quality-rules"] });
      toast({
        title: "Success",
        description: "Quality rule status updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      await apiRequest("PUT", `/api/quality-rules/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quality-rules"] });
      setEditingRule(null);
      toast({
        title: "Success",
        description: "Quality rule updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      name: "",
      description: "",
      entityId: "",
      ruleConfig: {
        type: "required",
        field: "",
        parameters: {},
        errorMessage: ""
      }
    });
  };

  const handleCreate = () => {
    setIsCreateDialogOpen(true);
    resetForm();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  // Test rule mutation for testing quality rules dynamically
  const testRuleMutation = useMutation({
    mutationFn: async (testData: { ruleConfig: any; entityId: string; ruleId: string }) => {
      setTestingRuleId(testData.ruleId);
      const response = await apiRequest('POST', '/api/quality-rules/test', {
        ruleConfig: testData.ruleConfig,
        entityId: testData.entityId,
        useLatestRecords: true,
        recordLimit: 50
      });
      const result = await response.json();
      return result as { 
        passedRecords: number; 
        totalRecords: number; 
        failedRecords: number; 
        ruleValid: boolean;
        violations: Array<{
          recordIndex: number;
          recordId: string;
          field: string;
          value: any;
          errorMessage: string;
        }>;
        executionTime: number;
        ruleExpression: string;
      };
    },
    onSuccess: (result) => {
      const passedCount = result.passedRecords || 0;
      const totalCount = result.totalRecords || 0;
      const failedCount = result.failedRecords || 0;
      
      // Store results for detailed view by rule ID - testingRuleId is the current rule being tested
      setTestResultsByRule(prev => ({
        ...prev,
        [testingRuleId!]: result
      }));
      
      toast({
        title: "Rule Test Complete",
        description: `${passedCount}/${totalCount} records passed validation${
          totalCount === 0 ? ' (No test data available)' : ''
        }`,
        variant: failedCount > 0 ? "destructive" : "default"
      });
      setTestingRuleId(null);
    },
    onError: (error) => {
      toast({
        title: "Test Failed",
        description: error.message,
        variant: "destructive"
      });
      setTestingRuleId(null);
      // Don't clear testResultsByRule on error, keep previous results
    }
  });

  const handleTestRule = async (rule: QualityRule) => {
    // Prevent multiple tests running at once
    if (testingRuleId) {
      return;
    }
    
    // Use the rule's entityId instead of selectedEntity
    if (!rule.entityId) {
      toast({
        title: "Entity Required",
        description: "Rule does not have an associated entity",
        variant: "destructive"
      });
      return;
    }

    testRuleMutation.mutate({
      ruleConfig: rule.ruleConfig,
      entityId: rule.entityId,
      ruleId: rule.id
    });
  };

  // Fetch quality metrics from API
  const { data: qualityMetrics, isLoading: isMetricsLoading } = useQuery<QualityMetrics>({
    queryKey: ['/api/quality-metrics', selectedEntity === 'all' ? undefined : selectedEntity],
    queryFn: async () => {
      const url = selectedEntity && selectedEntity !== 'all' 
        ? `/api/quality-metrics?entityId=${selectedEntity}` 
        : '/api/quality-metrics';
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch quality metrics");
      return response.json();
    },
    enabled: true
  });

  const getScoreColor = (score: number) => {
    if (score >= 95) return "bg-green-500";
    if (score >= 90) return "bg-yellow-500";
    return "bg-red-500";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "excellent":
        return <Badge className="bg-green-100 text-green-800">Excellent</Badge>;
      case "good":
        return <Badge className="bg-blue-100 text-blue-800">Good</Badge>;
      case "warning":
        return <Badge className="bg-yellow-100 text-yellow-800">Needs Attention</Badge>;
      default:
        return <Badge className="bg-red-100 text-red-800">Poor</Badge>;
    }
  };

  if (isLoading || isMetricsLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading data quality information...</p>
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
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-quality-title">
              Data Quality Management
            </h2>
            <p className="text-muted-foreground">
              Configure validation rules and monitor data quality metrics
            </p>
          </div>
          <div className="flex space-x-2">
            <Button onClick={handleCreate} data-testid="button-create-rule">
              <Plus className="mr-2 h-4 w-4" />
              Create Rule
            </Button>
            <Button 
              variant="outline" 
              onClick={() => setIsRuleBuilderOpen(true)} 
              data-testid="button-rule-builder"
            >
              <Settings className="mr-2 h-4 w-4" />
              Rule Builder
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-4">
              <div className="flex-1">
                <Label htmlFor="entity-filter">Filter by Entity</Label>
                <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                  <SelectTrigger data-testid="select-entity-filter">
                    <SelectValue placeholder="All entities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All entities</SelectItem>
                    {entities?.map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="rules" data-testid="tab-quality-rules">Quality Rules</TabsTrigger>
            <TabsTrigger value="metrics" data-testid="tab-quality-metrics">Quality Metrics</TabsTrigger>
          </TabsList>

          <TabsContent value="rules" className="space-y-6">
            {/* Database Quality Rules Table */}
            {qualityRules?.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Shield className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Database Quality Rules</h3>
                  <p className="text-muted-foreground mb-4">
                    Create persistent quality rules that will be stored in the database.
                  </p>
                  <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Rule
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-6">
                  <DataTable
                    columns={createQualityRulesColumns({
                      onEdit: setEditingRule,
                      onDelete: (ruleId) => deleteMutation.mutate(ruleId),
                      onTest: handleTestRule,
                      onToggleActive: (ruleId, isActive) => toggleActiveMutation.mutate({ id: ruleId, isActive }),
                      onCopyId: (ruleId) => {
                        navigator.clipboard.writeText(ruleId);
                        toast({
                          title: "Copied!",
                          description: "Rule ID copied to clipboard",
                        });
                      },
                      onViewViolations: (ruleId) => {
                        setActiveRuleId(ruleId);
                        setShowViolationsDialog(true);
                      },
                      testingRuleId,
                      testResultsByRule,
                    })}
                    data={qualityRules || []}
                    searchPlaceholder="Search quality rules..."
                    enableSearch={true}
                    enableExport={true}
                    showRowNumbers={true}
                  />
                </CardContent>
              </Card>
            )}

            {/* Navigation Cards to Related Pages */}
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="border-dashed border-2 hover:border-primary transition-colors">
                <CardContent className="p-6">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/20 rounded-lg flex items-center justify-center">
                      <Target className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg">Deduplication</h3>
                      <p className="text-sm text-muted-foreground mb-3">
                        Configure match rules and identify duplicate records across entities
                      </p>
                      <Link to="/deduplication">
                        <Button variant="outline" size="sm" className="w-full" data-testid="link-deduplication">
                          Manage Deduplication
                          <ExternalLink className="ml-2 h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-dashed border-2 hover:border-primary transition-colors">
                <CardContent className="p-6">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 bg-yellow-100 dark:bg-yellow-900/20 rounded-lg flex items-center justify-center">
                      <Crown className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg">Golden Records</h3>
                      <p className="text-sm text-muted-foreground mb-3">
                        Define survivorship rules and create authoritative master records
                      </p>
                      <Link to="/golden-records">
                        <Button variant="outline" size="sm" className="w-full" data-testid="link-golden-records">
                          Manage Golden Records
                          <ExternalLink className="ml-2 h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="metrics" className="space-y-6">
            {/* Quality Metrics Dashboard */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card data-testid="card-completeness">
                <CardHeader>
                  <CardTitle className="text-lg">Completeness</CardTitle>
                  <CardDescription>Field population rates</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {qualityMetrics?.completeness?.map((metric, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium">{metric.field}</span>
                        <div className="flex items-center space-x-2">
                          <span className="text-sm font-medium">{metric.score}%</span>
                          {getStatusBadge(metric.status)}
                        </div>
                      </div>
                      <Progress value={metric.score} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card data-testid="card-consistency">
                <CardHeader>
                  <CardTitle className="text-lg">Consistency</CardTitle>
                  <CardDescription>Format and pattern compliance</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {qualityMetrics?.consistency?.map((metric, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium">{metric.field}</span>
                        <div className="flex items-center space-x-2">
                          <span className="text-sm font-medium">{metric.score}%</span>
                          {getStatusBadge(metric.status)}
                        </div>
                      </div>
                      <Progress value={metric.score} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card data-testid="card-uniqueness">
                <CardHeader>
                  <CardTitle className="text-lg">Uniqueness</CardTitle>
                  <CardDescription>Duplicate detection rates</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {qualityMetrics?.uniqueness?.map((metric, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium">{metric.field}</span>
                        <div className="flex items-center space-x-2">
                          <span className="text-sm font-medium">{metric.score}%</span>
                          {getStatusBadge(metric.status)}
                        </div>
                      </div>
                      <Progress value={metric.score} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Overall Quality Score */}
            <Card>
              <CardHeader>
                <CardTitle>Overall Data Quality Score</CardTitle>
                <CardDescription>
                  Aggregated quality metrics across all data domains
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center py-8">
                  <div className="text-center">
                    <div className="text-6xl font-bold text-primary mb-2">
                      {qualityMetrics ? `${qualityMetrics.overallQualityScore}%` : '0%'}
                    </div>
                    <p className="text-lg text-muted-foreground">Overall Quality Score</p>
                    {qualityMetrics && (
                      <div className="mt-2">
                        {getStatusBadge(qualityMetrics.overallStatus)}
                      </div>
                    )}
                    {qualityMetrics && qualityMetrics.totalRecords > 0 && (
                      <p className="text-sm text-muted-foreground mt-2">
                        Based on {qualityMetrics.totalRecords} records
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>

        {/* Rule Builder Dialog */}
        <Dialog open={isRuleBuilderOpen} onOpenChange={setIsRuleBuilderOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-rule-builder">
            <DialogHeader>
              <DialogTitle>Visual Rule Builder</DialogTitle>
              <DialogDescription>
                Build complex validation rules using the drag-and-drop interface
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <RuleBuilder 
                entities={entities || []}
                onSave={(ruleConfig) => {
                  setIsRuleBuilderOpen(false);
                  toast({
                    title: "Rule Saved",
                    description: "Quality rule has been saved successfully",
                  });
                }}
              />
            </div>
          </DialogContent>
        </Dialog>

        {/* Create Rule Dialog */}
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogContent data-testid="dialog-create-rule">
            <DialogHeader>
              <DialogTitle>Create Quality Rule</DialogTitle>
              <DialogDescription>
                Define a new data validation rule for ensuring data quality
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">Rule Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Email Format Validation"
                  required
                  data-testid="input-rule-name"
                />
              </div>
              
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe what this rule validates"
                  rows={3}
                  data-testid="textarea-rule-description"
                />
              </div>
              
              <div>
                <Label htmlFor="entity">Entity</Label>
                <Select 
                  value={formData.entityId} 
                  onValueChange={(value) => setFormData({ ...formData, entityId: value })}
                >
                  <SelectTrigger data-testid="select-rule-entity">
                    <SelectValue placeholder="Select entity" />
                  </SelectTrigger>
                  <SelectContent>
                    {entities?.map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Field Selection */}
              {formData.entityId && (
                <div>
                  <Label htmlFor="field">Field to Validate</Label>
                  <Select 
                    value={formData.ruleConfig.field} 
                    onValueChange={(value) => setFormData({ 
                      ...formData, 
                      ruleConfig: { ...formData.ruleConfig, field: value }
                    })}
                  >
                    <SelectTrigger data-testid="select-rule-field">
                      <SelectValue placeholder="Select field" />
                    </SelectTrigger>
                    <SelectContent>
                      {(() => {
                        const selectedEntity = entities?.find(e => e.id === formData.entityId);
                        const schema = selectedEntity?.schema as any;
                        if (schema?.properties) {
                          return Object.keys(schema.properties).map((fieldName) => (
                            <SelectItem key={fieldName} value={fieldName}>
                              {fieldName}
                            </SelectItem>
                          ));
                        }
                        return null;
                      })()} 
                    </SelectContent>
                  </Select>
                </div>
              )}
              
              {/* Rule Type Selection */}
              <div>
                <Label htmlFor="ruleType">Rule Type</Label>
                <Select 
                  value={formData.ruleConfig.type} 
                  onValueChange={(value) => setFormData({ 
                    ...formData, 
                    ruleConfig: { ...formData.ruleConfig, type: value, parameters: {} }
                  })}
                >
                  <SelectTrigger data-testid="select-rule-type">
                    <SelectValue placeholder="Select rule type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="required">Required (Not Empty)</SelectItem>
                    <SelectItem value="format">Format Validation</SelectItem>
                    <SelectItem value="allowed_values">Allowed Values</SelectItem>
                    <SelectItem value="range">Range Check</SelectItem>
                    <SelectItem value="custom">Custom Expression</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {/* Format Rules */}
              {formData.ruleConfig.type === "format" && (
                <div>
                  <Label htmlFor="format">Format Type</Label>
                  <Select 
                    value={(formData.ruleConfig.parameters as any)?.format || ""} 
                    onValueChange={(value) => setFormData({ 
                      ...formData, 
                      ruleConfig: { 
                        ...formData.ruleConfig, 
                        parameters: { ...(formData.ruleConfig.parameters as any), format: value }
                      }
                    })}
                  >
                    <SelectTrigger data-testid="select-format-type">
                      <SelectValue placeholder="Select format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="email">Email Address</SelectItem>
                      <SelectItem value="phone">Phone Number</SelectItem>
                      <SelectItem value="date">Date (YYYY-MM-DD)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              
              {/* Allowed Values */}
              {formData.ruleConfig.type === "allowed_values" && (
                <div className="space-y-4">
                  <div>
                    <Label>Value Source</Label>
                    <Select 
                      value={(formData.ruleConfig.parameters as any)?.valueSource || "manual"} 
                      onValueChange={(value) => setFormData({ 
                        ...formData, 
                        ruleConfig: { 
                          ...formData.ruleConfig, 
                          parameters: { 
                            ...(formData.ruleConfig.parameters as any), 
                            valueSource: value
                            // Keep both allowedValues and lovId - only the active one will be used
                          }
                        }
                      })}
                    >
                      <SelectTrigger data-testid="select-value-source">
                        <SelectValue placeholder="Select value source" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manual">Manual Entry (type values)</SelectItem>
                        <SelectItem value="lov">Use Existing LOV</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {(formData.ruleConfig.parameters as any)?.valueSource === "lov" ? (
                    <div>
                      <Label htmlFor="lovId">Select LOV</Label>
                      <Select 
                        value={(formData.ruleConfig.parameters as any)?.lovId || ""} 
                        onValueChange={(value) => setFormData({ 
                          ...formData, 
                          ruleConfig: { 
                            ...formData.ruleConfig, 
                            parameters: { ...(formData.ruleConfig.parameters as any), lovId: value }
                          }
                        })}
                      >
                        <SelectTrigger data-testid="select-lov-for-rule">
                          <SelectValue placeholder="Select a LOV" />
                        </SelectTrigger>
                        <SelectContent>
                          {lovs.map((lov) => (
                            <SelectItem key={lov.id} value={lov.id}>
                              {lov.name} ({lovValues.filter(v => v.lovId === lov.id).length} values)
                            </SelectItem>
                          ))}
                          {lovs.length === 0 && (
                            <SelectItem value="none" disabled>No LOVs available - create one first</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                      {(formData.ruleConfig.parameters as any)?.lovId && (
                        <p className="text-xs text-muted-foreground mt-2">
                          Values: {lovValues
                            .filter(v => v.lovId === (formData.ruleConfig.parameters as any)?.lovId)
                            .map(v => v.value)
                            .join(", ") || "No values defined"}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <Label htmlFor="allowedValues">Allowed Values (comma-separated)</Label>
                      <Input
                        id="allowedValues"
                        value={(formData.ruleConfig.parameters as any)?.allowedValues || ""}
                        onChange={(e) => setFormData({ 
                          ...formData, 
                          ruleConfig: { 
                            ...formData.ruleConfig, 
                            parameters: { ...(formData.ruleConfig.parameters as any), allowedValues: e.target.value }
                          }
                        })}
                        placeholder="e.g., HR,IT,Finance,Marketing"
                        data-testid="input-allowed-values"
                      />
                    </div>
                  )}
                </div>
              )}
              
              {/* Range Check */}
              {formData.ruleConfig.type === "range" && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="minValue">Minimum Value</Label>
                    <Input
                      id="minValue"
                      type="number"
                      value={(formData.ruleConfig.parameters as any)?.minValue || ""}
                      onChange={(e) => setFormData({ 
                        ...formData, 
                        ruleConfig: { 
                          ...formData.ruleConfig, 
                          parameters: { ...(formData.ruleConfig.parameters as any), minValue: e.target.value }
                        }
                      })}
                      placeholder="e.g., 0"
                      data-testid="input-min-value"
                    />
                  </div>
                  <div>
                    <Label htmlFor="maxValue">Maximum Value</Label>
                    <Input
                      id="maxValue"
                      type="number"
                      value={(formData.ruleConfig.parameters as any)?.maxValue || ""}
                      onChange={(e) => setFormData({ 
                        ...formData, 
                        ruleConfig: { 
                          ...formData.ruleConfig, 
                          parameters: { ...(formData.ruleConfig.parameters as any), maxValue: e.target.value }
                        }
                      })}
                      placeholder="e.g., 100000"
                      data-testid="input-max-value"
                    />
                  </div>
                </div>
              )}
              
              {/* Custom Expression */}
              {formData.ruleConfig.type === "custom" && (
                <div>
                  <Label htmlFor="customExpression">Custom Validation Expression</Label>
                  <Textarea
                    id="customExpression"
                    value={(formData.ruleConfig.parameters as any)?.customExpression || ""}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      ruleConfig: { 
                        ...formData.ruleConfig, 
                        parameters: { ...(formData.ruleConfig.parameters as any), customExpression: e.target.value }
                      }
                    })}
                    placeholder="e.g., value.length > 10 && value.includes('@')"
                    rows={4}
                    data-testid="input-custom-expression"
                  />
                  <p className="text-sm text-muted-foreground mt-2">
                    Write a JavaScript expression that returns true/false. Use 'value' to reference the field value.
                  </p>
                </div>
              )}
              
              {/* Error Message */}
              <div>
                <Label htmlFor="errorMessage">Custom Error Message</Label>
                <Input
                  id="errorMessage"
                  value={formData.ruleConfig.errorMessage}
                  onChange={(e) => setFormData({ 
                    ...formData, 
                    ruleConfig: { ...formData.ruleConfig, errorMessage: e.target.value }
                  })}
                  placeholder="Error message when validation fails"
                  data-testid="input-error-message"
                />
              </div>
              
              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateDialogOpen(false)}
                  data-testid="button-cancel-rule"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending}
                  data-testid="button-save-rule"
                >
                  {createMutation.isPending ? "Creating..." : "Create Rule"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Edit Quality Rule Dialog */}
        <Dialog open={!!editingRule} onOpenChange={(open) => !open && setEditingRule(null)}>
          <DialogContent data-testid="dialog-edit-rule">
            <DialogHeader>
              <DialogTitle>Edit Quality Rule</DialogTitle>
              <DialogDescription>
                Update validation rule configuration
              </DialogDescription>
            </DialogHeader>
            {editingRule && (
              <div className="space-y-4">
                {/* Rule Name */}
                <div>
                  <Label htmlFor="edit-name">Rule Name</Label>
                  <Input
                    id="edit-name"
                    value={editingRule.name}
                    onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                    placeholder="e.g., Email Format Validation"
                    data-testid="input-edit-rule-name"
                  />
                </div>

                {/* Description */}
                <div>
                  <Label htmlFor="edit-description">Description</Label>
                  <Textarea
                    id="edit-description"
                    value={editingRule.description || ""}
                    onChange={(e) => setEditingRule({ ...editingRule, description: e.target.value })}
                    placeholder="Describe what this rule validates"
                    data-testid="input-edit-rule-description"
                  />
                </div>

                {/* Entity (Read-only) */}
                <div>
                  <Label htmlFor="edit-entity">Entity</Label>
                  <Input
                    id="edit-entity"
                    value={entities?.find(e => e.id === editingRule.entityId)?.name || ""}
                    disabled
                    className="bg-muted cursor-not-allowed"
                    data-testid="input-edit-entity"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Entity cannot be changed after creation</p>
                </div>

                {/* Field Name (Read-only) */}
                <div>
                  <Label htmlFor="edit-field">Field Name</Label>
                  <Input
                    id="edit-field"
                    value={(editingRule.ruleConfig as any)?.field || ""}
                    disabled
                    className="bg-muted cursor-not-allowed"
                    data-testid="input-edit-field"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Field cannot be changed after creation</p>
                </div>

                {/* Rule Type */}
                <div>
                  <Label>Rule Type</Label>
                  <Select
                    value={(editingRule.ruleConfig as any)?.type || ""}
                    onValueChange={(value) => {
                      // Reset parameters when type changes
                      setEditingRule({
                        ...editingRule,
                        ruleConfig: {
                          ...(editingRule.ruleConfig as any),
                          type: value,
                          parameters: {}
                        }
                      });
                    }}
                  >
                    <SelectTrigger data-testid="select-edit-rule-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="required">Required (Not Empty)</SelectItem>
                      <SelectItem value="format">Format Validation</SelectItem>
                      <SelectItem value="allowed_values">Allowed Values</SelectItem>
                      <SelectItem value="range">Range Check</SelectItem>
                      <SelectItem value="custom">Custom Expression</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Parameters based on type */}
                {(editingRule.ruleConfig as any)?.type === "format" && (
                  <div>
                    <Label>Format Type</Label>
                    <Select
                      value={(editingRule.ruleConfig as any)?.parameters?.format || ""}
                      onValueChange={(value) => setEditingRule({
                        ...editingRule,
                        ruleConfig: {
                          ...(editingRule.ruleConfig as any),
                          parameters: { ...(editingRule.ruleConfig as any)?.parameters, format: value }
                        }
                      })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="email">Email Address</SelectItem>
                        <SelectItem value="phone">Phone Number</SelectItem>
                        <SelectItem value="date">Date (YYYY-MM-DD)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {(editingRule.ruleConfig as any)?.type === "allowed_values" && (
                  <div className="space-y-4">
                    <div>
                      <Label>Value Source</Label>
                      <Select 
                        value={(editingRule.ruleConfig as any)?.parameters?.valueSource || "manual"} 
                        onValueChange={(value) => setEditingRule({
                          ...editingRule,
                          ruleConfig: {
                            ...(editingRule.ruleConfig as any),
                            parameters: {
                              ...(editingRule.ruleConfig as any)?.parameters,
                              valueSource: value
                              // Keep both allowedValues and lovId - only the active one will be used
                            }
                          }
                        })}
                      >
                        <SelectTrigger data-testid="select-edit-value-source">
                          <SelectValue placeholder="Select value source" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="manual">Manual Entry (type values)</SelectItem>
                          <SelectItem value="lov">Use Existing LOV</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {(editingRule.ruleConfig as any)?.parameters?.valueSource === "lov" ? (
                      <div>
                        <Label>Select LOV</Label>
                        <Select 
                          value={(editingRule.ruleConfig as any)?.parameters?.lovId || ""} 
                          onValueChange={(value) => setEditingRule({
                            ...editingRule,
                            ruleConfig: {
                              ...(editingRule.ruleConfig as any),
                              parameters: { ...(editingRule.ruleConfig as any)?.parameters, lovId: value }
                            }
                          })}
                        >
                          <SelectTrigger data-testid="select-edit-lov-for-rule">
                            <SelectValue placeholder="Select a LOV" />
                          </SelectTrigger>
                          <SelectContent>
                            {lovs.map((lov) => (
                              <SelectItem key={lov.id} value={lov.id}>
                                {lov.name} ({lovValues.filter(v => v.lovId === lov.id).length} values)
                              </SelectItem>
                            ))}
                            {lovs.length === 0 && (
                              <SelectItem value="none" disabled>No LOVs available</SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                        {(editingRule.ruleConfig as any)?.parameters?.lovId && (
                          <p className="text-xs text-muted-foreground mt-2">
                            Values: {lovValues
                              .filter(v => v.lovId === (editingRule.ruleConfig as any)?.parameters?.lovId)
                              .map(v => v.value)
                              .join(", ") || "No values defined"}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <Label>Allowed Values (comma-separated)</Label>
                        <Input
                          value={(editingRule.ruleConfig as any)?.parameters?.allowedValues || ""}
                          onChange={(e) => setEditingRule({
                            ...editingRule,
                            ruleConfig: {
                              ...(editingRule.ruleConfig as any),
                              parameters: { ...(editingRule.ruleConfig as any)?.parameters, allowedValues: e.target.value }
                            }
                          })}
                          placeholder="e.g., HR,IT,Finance"
                        />
                      </div>
                    )}
                  </div>
                )}

                {(editingRule.ruleConfig as any)?.type === "range" && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Min Value</Label>
                      <Input
                        type="number"
                        value={(editingRule.ruleConfig as any)?.parameters?.minValue || ""}
                        onChange={(e) => setEditingRule({
                          ...editingRule,
                          ruleConfig: {
                            ...(editingRule.ruleConfig as any),
                            parameters: { ...(editingRule.ruleConfig as any)?.parameters, minValue: e.target.value }
                          }
                        })}
                      />
                    </div>
                    <div>
                      <Label>Max Value</Label>
                      <Input
                        type="number"
                        value={(editingRule.ruleConfig as any)?.parameters?.maxValue || ""}
                        onChange={(e) => setEditingRule({
                          ...editingRule,
                          ruleConfig: {
                            ...(editingRule.ruleConfig as any),
                            parameters: { ...(editingRule.ruleConfig as any)?.parameters, maxValue: e.target.value }
                          }
                        })}
                      />
                    </div>
                  </div>
                )}

                {(editingRule.ruleConfig as any)?.type === "custom" && (
                  <div>
                    <Label>Custom Expression</Label>
                    <Textarea
                      value={(editingRule.ruleConfig as any)?.parameters?.customExpression || ""}
                      onChange={(e) => setEditingRule({
                        ...editingRule,
                        ruleConfig: {
                          ...(editingRule.ruleConfig as any),
                          parameters: { ...(editingRule.ruleConfig as any)?.parameters, customExpression: e.target.value }
                        }
                      })}
                      rows={4}
                    />
                  </div>
                )}

                {/* Error Message */}
                <div>
                  <Label htmlFor="edit-error-message">Custom Error Message</Label>
                  <Input
                    id="edit-error-message"
                    value={(editingRule.ruleConfig as any)?.errorMessage || ""}
                    onChange={(e) => setEditingRule({ 
                      ...editingRule, 
                      ruleConfig: { ...(editingRule.ruleConfig as any), errorMessage: e.target.value }
                    })}
                    placeholder="Error message when validation fails"
                    data-testid="input-edit-error-message"
                  />
                </div>

                {/* Actions */}
                <div className="flex justify-end space-x-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingRule(null)}
                    data-testid="button-cancel-edit-rule"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      const { createdAt, updatedAt, ...updateData } = editingRule;
                      updateMutation.mutate({ id: editingRule.id, data: updateData });
                    }}
                    disabled={updateMutation.isPending}
                    data-testid="button-save-edit-rule"
                  >
                    {updateMutation.isPending ? "Updating..." : "Update Rule"}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Violations Dialog */}
        <Dialog open={showViolationsDialog} onOpenChange={setShowViolationsDialog}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Quality Rule Violations</DialogTitle>
              <DialogDescription>
                Detailed breakdown of records that failed validation
              </DialogDescription>
            </DialogHeader>
            
            {activeRuleId && testResultsByRule[activeRuleId] && (
              <div className="space-y-4">
                {/* Summary */}
                <div className="grid grid-cols-4 gap-4 p-4 bg-muted/50 rounded-lg">
                  <div className="text-center">
                    <div className="text-2xl font-bold">{testResultsByRule[activeRuleId]?.totalRecords}</div>
                    <div className="text-sm text-muted-foreground">Total Records</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600">{testResultsByRule[activeRuleId]?.passedRecords}</div>
                    <div className="text-sm text-muted-foreground">Passed</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red-600">{testResultsByRule[activeRuleId]?.failedRecords}</div>
                    <div className="text-sm text-muted-foreground">Failed</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-600">{testResultsByRule[activeRuleId]?.executionTime}ms</div>
                    <div className="text-sm text-muted-foreground">Execution Time</div>
                  </div>
                </div>

                {/* Rule Expression */}
                <div className="p-3 bg-muted/30 rounded">
                  <Label className="font-medium">Rule Expression:</Label>
                  <p className="text-sm font-mono mt-1">{testResultsByRule[activeRuleId]?.ruleExpression}</p>
                </div>

                {/* Violations Table */}
                {testResultsByRule[activeRuleId]?.violations.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-semibold">Violations ({testResultsByRule[activeRuleId]?.violations.length})</h4>
                    <div className="border rounded-lg">
                      <div className="max-h-96 overflow-y-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50 sticky top-0">
                            <tr>
                              <th className="text-left p-3 font-medium">Record</th>
                              <th className="text-left p-3 font-medium">Field</th>
                              <th className="text-left p-3 font-medium">Value</th>
                              <th className="text-left p-3 font-medium">Error Message</th>
                            </tr>
                          </thead>
                          <tbody>
                            {testResultsByRule[activeRuleId]?.violations.map((violation, index) => (
                              <tr key={index} className="border-t hover:bg-muted/30" data-testid={`violation-row-${index}`}>
                                <td className="p-3 font-mono text-xs">{violation.recordId}</td>
                                <td className="p-3 font-medium">{violation.field}</td>
                                <td className="p-3 max-w-32 truncate" title={String(violation.value)}>
                                  {violation.value ?? 'null'}
                                </td>
                                <td className="p-3 text-red-600">{violation.errorMessage}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

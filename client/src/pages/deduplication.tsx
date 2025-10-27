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
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { MatchRule, EntityDefinition } from "@shared/schema";
import { DataTable } from "@/components/data-table/data-table";
import { createMatchRulesColumns } from "@/components/deduplication/match-rules-table";
import { createMatchGroupsColumns } from "@/components/deduplication/match-groups-table";
import { 
  Plus, 
  Layers, 
  Users, 
  Target,
  Settings,
  Edit,
  Trash2,
  PlayCircle,
  CheckCircle,
  AlertTriangle,
  Merge,
  Eye,
  Search,
  Zap,
  BarChart3,
  Copy
} from "lucide-react";

export default function Deduplication() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<MatchRule | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<string>(() => {
    // Initialize with first Product entity or empty as fallback
    const savedEntity = localStorage.getItem('mdm-selected-entity-dedup');
    return savedEntity || "";
  });
  const [activeTab, setActiveTab] = useState("rules");
  const [comparisonDialogOpen, setComparisonDialogOpen] = useState(false);
  const [selectedMatchGroupId, setSelectedMatchGroupId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    entityId: "",
    matchConfig: {
      algorithm: "exact",
      fields: [] as string[],
      weights: {} as Record<string, number>,
      threshold: 90
    },
    threshold: 90,
    autoMatchThreshold: 95,
    manualReviewThreshold: 70,
    autoRejectThreshold: 50,
    ranking: 1
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Merge mutation
  const mergeMutation = useMutation({
    mutationFn: async (matchGroupId: string) => {
      await apiRequest("POST", `/api/match-groups/${matchGroupId}/merge`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/match-groups"] });
      toast({
        title: "Success",
        description: "Records merged successfully",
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

  // Ignore mutation
  const ignoreMutation = useMutation({
    mutationFn: async (matchGroupId: string) => {
      await apiRequest("PATCH", `/api/match-groups/${matchGroupId}/review`, {
        status: "ignored",
        reviewComments: "Manually ignored by user"
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/match-groups"] });
      toast({
        title: "Success",
        description: "Match group ignored successfully",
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


  // Update match rule mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string, data: any }) => {
      await apiRequest("PUT", `/api/match-rules/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/match-rules"] });
      toast({
        title: "Success",
        description: "Match rule updated successfully",
      });
      setEditingRule(null);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete match rule mutation
  const deleteMutation = useMutation({
    mutationFn: async (ruleId: string) => {
      await apiRequest("DELETE", `/api/match-rules/${ruleId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/match-rules"] });
      toast({
        title: "Success",
        description: "Match rule deleted successfully",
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

  // Toggle match rule active status
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await apiRequest("PUT", `/api/match-rules/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/match-rules"] });
      toast({
        title: "Success",
        description: "Match rule status updated successfully",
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

  const handleMerge = (matchGroupId: string) => {
    // For manual review cases, navigate to survivorship screen with entity context
    window.location.href = `/survivorship?matchGroupId=${matchGroupId}&entityId=${selectedEntity}`;
  };

  const handleIgnore = (matchGroupId: string) => {
    ignoreMutation.mutate(matchGroupId);
  };

  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Auto-select first Product entity using useEffect
  useEffect(() => {
    if (entities && !selectedEntity) {
      const productEntities = entities.filter(entity => 
        entity.name.toLowerCase().includes('product')
      );
      
      if (productEntities.length > 0) {
        const firstProductEntity = productEntities[0].id;
        setSelectedEntity(firstProductEntity);
        localStorage.setItem('mdm-selected-entity-dedup', firstProductEntity);
      }
    }
  }, [entities, selectedEntity]);

  const { data: matchRules, isLoading } = useQuery<MatchRule[]>({
    queryKey: ["/api/match-rules", selectedEntity],
    queryFn: async () => {
      const url = selectedEntity ? `/api/match-rules?entityId=${selectedEntity}` : "/api/match-rules";
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch match rules");
      return response.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await apiRequest("POST", "/api/match-rules", data);
    },
    onSuccess: () => {
      // Switch to the entity for which the rule was created
      if (formData.entityId && formData.entityId !== selectedEntity) {
        setSelectedEntity(formData.entityId);
        localStorage.setItem('mdm-selected-entity-dedup', formData.entityId);
      }
      
      // Invalidate both general and entity-specific match rules queries
      queryClient.invalidateQueries({ queryKey: ["/api/match-rules"] });
      if (selectedEntity) {
        queryClient.invalidateQueries({ queryKey: ["/api/match-rules", selectedEntity] });
      }
      if (formData.entityId) {
        queryClient.invalidateQueries({ queryKey: ["/api/match-rules", formData.entityId] });
      }
      
      setIsCreateDialogOpen(false);
      resetForm();
      toast({
        title: "Success",
        description: "Match rule created successfully",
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
      matchConfig: {
        algorithm: "exact",
        fields: [],
        weights: {},
        threshold: 90
      },
      threshold: 90,
      autoMatchThreshold: 95,
      manualReviewThreshold: 70,
      autoRejectThreshold: 50,
      ranking: 1
    });
  };

  const handleCreate = () => {
    setIsCreateDialogOpen(true);
    resetForm();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Keep threshold as number for frontend, backend will handle conversion
    const submitData = {
      ...formData,
      threshold: formData.threshold,
      matchConfig: {
        ...formData.matchConfig,
        threshold: formData.matchConfig.threshold
      }
    };
    createMutation.mutate(submitData);
  };

  // Fetch real match groups from the database (flagged = needs manual review for deduplication or survivorship)
  const { data: matchGroups, isLoading: isLoadingMatches, error: matchGroupsError } = useQuery({
    queryKey: ["/api/match-groups", selectedEntity, "flagged"],
    queryFn: async () => {
      if (!selectedEntity) return [];
      // Fetch approved (pending merge) and flagged (manual review) match groups
      const response = await fetch(`/api/match-groups?entityId=${selectedEntity}&status=approved,flagged`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch match groups");
      return response.json();
    },
    enabled: !!selectedEntity,
  });

  const recentMatches = matchGroups || [];

  // Fetch entity record count for accurate stats
  const { data: entityRecords } = useQuery({
    queryKey: ["/api/records", selectedEntity],
    queryFn: async () => {
      if (!selectedEntity) return { records: [] };
      const response = await fetch(`/api/records/${selectedEntity}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch entity records");
      return response.json();
    },
    enabled: !!selectedEntity,
  });

  // Fetch match group details for side-by-side comparison
  const { data: matchGroupDetails, isLoading: isLoadingDetails } = useQuery({
    queryKey: ["/api/match-groups", selectedMatchGroupId, "details"],
    queryFn: async () => {
      if (!selectedMatchGroupId) return null;
      const response = await fetch(`/api/match-groups/${selectedMatchGroupId}/details`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch match group details");
      return response.json();
    },
    enabled: !!selectedMatchGroupId,
  });

  // Fetch golden record preview
  const { data: goldenRecordPreview, isLoading: isLoadingPreview } = useQuery({
    queryKey: ["/api/match-groups", selectedMatchGroupId, "preview"],
    queryFn: async () => {
      if (!selectedMatchGroupId) return null;
      const response = await fetch(`/api/match-groups/${selectedMatchGroupId}/preview`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch golden record preview");
      return response.json();
    },
    enabled: !!selectedMatchGroupId,
  });

  const handleViewDetails = (matchGroupId: string) => {
    setSelectedMatchGroupId(matchGroupId);
    setComparisonDialogOpen(true);
  };

  // Calculate stats based on real data
  const totalEntityRecords = entityRecords?.records?.length || 0;
  const totalDuplicateGroups = matchGroups?.length || 0;
  const pendingGroups = matchGroups?.filter((g: any) => g.status === 'flagged').length || 0;
  const resolvedGroups = matchGroups?.filter((g: any) => g.status === 'resolved' || g.status === 'merged' || g.status === 'approved').length || 0;
  
  // Calculate total individual records that are part of duplicate groups
  const totalDuplicateRecords = matchGroups?.reduce((total: number, group: any) => {
    return total + (group.records?.length || 0);
  }, 0) || 0;
  
  const duplicateStats = {
    totalRecords: totalEntityRecords,
    duplicatesFound: totalDuplicateRecords, // Individual records that are duplicates
    duplicatePercentage: totalEntityRecords > 0 ? Math.round((totalDuplicateRecords / totalEntityRecords) * 100) : 0,
    resolvedDuplicates: resolvedGroups, // Number of resolved duplicate groups
    pendingReview: pendingGroups // Number of pending duplicate groups
  };

  const getScoreColor = (score: number) => {
    if (score >= 95) return "text-red-600";
    if (score >= 85) return "text-yellow-600";
    return "text-green-600";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="border-yellow-400 text-yellow-700">Pending Review</Badge>;
      case "resolved":
      case "merged":
        return <Badge variant="outline" className="border-green-400 text-green-700">Resolved</Badge>;
      case "ignored":
        return <Badge variant="outline" className="border-gray-400 text-gray-700">Ignored</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  if (isLoading || isLoadingMatches) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">{isLoadingMatches ? 'Loading duplicate matches...' : 'Loading match rules...'}</p>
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
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-deduplication-title">
              Deduplication & Matching
            </h2>
            <p className="text-muted-foreground">
              Configure matching rules and manage duplicate record detection
            </p>
          </div>
          <Button onClick={handleCreate} data-testid="button-create-match-rule">
            <Plus className="mr-2 h-4 w-4" />
            Create Match Rule
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card data-testid="card-total-records">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-foreground">
                  {duplicateStats.totalRecords.toLocaleString()}
                </div>
                <p className="text-sm text-muted-foreground">Total Records</p>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-duplicates-found">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">
                  {duplicateStats.duplicatesFound.toLocaleString()}
                </div>
                <p className="text-sm text-muted-foreground">Duplicates Found</p>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-duplicate-rate">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-600">
                  {duplicateStats.duplicatePercentage}%
                </div>
                <p className="text-sm text-muted-foreground">Duplicate Rate</p>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-resolved">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {duplicateStats.resolvedDuplicates.toLocaleString()}
                </div>
                <p className="text-sm text-muted-foreground">Resolved</p>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-pending-review">
            <CardContent className="p-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">
                  {duplicateStats.pendingReview.toLocaleString()}
                </div>
                <p className="text-sm text-muted-foreground">Pending Review</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-4">
              <div className="flex-1">
                <Label htmlFor="entity-filter">Filter by Entity</Label>
                <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                  <SelectTrigger data-testid="select-entity-filter">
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
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="rules" data-testid="tab-match-rules">Match Rules</TabsTrigger>
            <TabsTrigger value="matches" data-testid="tab-duplicate-matches">Duplicate Matches</TabsTrigger>
            <TabsTrigger value="config" data-testid="tab-rule-config">Rule Configuration</TabsTrigger>
          </TabsList>

          <TabsContent value="rules" className="space-y-6">
            {/* Match Rules Table */}
            {matchRules?.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Layers className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Match Rules</h3>
                  <p className="text-muted-foreground mb-4">
                    Get started by creating your first match rule to detect duplicate records.
                  </p>
                  <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Match Rule
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-6">
                  <DataTable
                    columns={createMatchRulesColumns({
                      onEdit: setEditingRule,
                      onDelete: (ruleId) => deleteMutation.mutate(ruleId),
                      onCopyId: (ruleId) => {
                        navigator.clipboard.writeText(ruleId);
                        toast({
                          title: "Copied!",
                          description: "Match Rule ID copied to clipboard",
                        });
                      },
                    })}
                    data={matchRules || []}
                    searchPlaceholder="Search match rules..."
                    enableSearch={true}
                    enableExport={true}
                    showRowNumbers={true}
                  />
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="matches" className="space-y-6">
            {/* Real Duplicate Matches from Database */}
            <Card>
              <CardHeader>
                <CardTitle>Duplicate Records</CardTitle>
                <CardDescription>
                  Duplicate records detected for {entities?.find(e => e.id === selectedEntity)?.name || 'selected entity'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {matchGroupsError ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-red-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                      <AlertTriangle className="h-8 w-8 text-red-600" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground mb-2">Error Loading Duplicates</h3>
                    <p className="text-muted-foreground mb-4">
                      {matchGroupsError instanceof Error ? matchGroupsError.message : 'Failed to load duplicate records'}
                    </p>
                    <Button variant="outline" onClick={() => window.location.reload()}>
                      Try Again
                    </Button>
                  </div>
                ) : isLoadingMatches ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="text-center">
                      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                      <p className="text-muted-foreground">Loading duplicates...</p>
                    </div>
                  </div>
                ) : recentMatches.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-muted rounded-lg flex items-center justify-center mx-auto mb-4">
                      <Search className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground mb-2">No Duplicates Found</h3>
                    <p className="text-muted-foreground mb-4">
                      No duplicate records detected for this entity. Run the deduplication pipeline to identify potential matches.
                    </p>
                    <Button variant="outline">
                      <PlayCircle className="mr-2 h-4 w-4" />
                      Run Deduplication
                    </Button>
                  </div>
                ) : (
                  <DataTable
                    columns={createMatchGroupsColumns({
                      onMerge: handleMerge,
                      onIgnore: handleIgnore,
                      onViewDetails: handleViewDetails,
                    })}
                    data={(recentMatches || []).map((group: any) => ({
                      ...group,
                      entityName: entities?.find(e => e.id === group.entityId)?.name || 'Unknown'
                    }))}
                    searchPlaceholder="Search match groups..."
                    enableSearch={true}
                    enableExport={true}
                    showRowNumbers={true}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="config" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Match Rule Configuration</CardTitle>
                <CardDescription>
                  Configure advanced matching algorithms and field weights
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8">
                  <p className="text-muted-foreground">
                    Advanced configuration options will be available here in the future.
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Create Match Rule Dialog */}
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogContent className="max-w-2xl" data-testid="dialog-create-match-rule">
            <DialogHeader>
              <DialogTitle>Create Match Rule</DialogTitle>
              <DialogDescription>
                Choose how to find duplicate records for your entity
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name">Rule Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Employee Duplicate Detection"
                    required
                    data-testid="input-match-rule-name"
                  />
                </div>
                
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe what this deduplication rule does"
                    rows={2}
                    data-testid="input-match-rule-description"
                  />
                </div>
                
                <div>
                  <Label htmlFor="entity">Entity</Label>
                  <Select 
                    value={formData.entityId} 
                    onValueChange={(value) => setFormData({ ...formData, entityId: value })}
                  >
                    <SelectTrigger data-testid="select-match-rule-entity">
                      <SelectValue placeholder="Select entity to check for duplicates" />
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
              </div>

              {/* Field Selection */}
              {formData.entityId && (
                <div className="space-y-3">
                  <Label className="text-base font-medium">Fields to Match</Label>
                  <p className="text-sm text-muted-foreground">
                    Select which fields to compare when looking for duplicates
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(() => {
                      const entity = entities?.find(e => e.id === formData.entityId);
                      if (!entity?.schema) return null;
                      const schema = typeof entity.schema === 'string' ? JSON.parse(entity.schema) : entity.schema;
                      const fields = Object.keys(schema.properties || {});
                      
                      return fields.map((field) => (
                        <div key={field} className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            id={`field-${field}`}
                            checked={formData.matchConfig.fields.includes(field)}
                            onChange={(e) => {
                              const fields = e.target.checked 
                                ? [...formData.matchConfig.fields, field]
                                : formData.matchConfig.fields.filter(f => f !== field);
                              setFormData({
                                ...formData,
                                matchConfig: { ...formData.matchConfig, fields }
                              });
                            }}
                            className="rounded border-gray-300"
                          />
                          <Label htmlFor={`field-${field}`} className="text-sm font-normal">
                            {field}
                          </Label>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {/* Matching Algorithm Selection */}
              <div className="space-y-4">
                <div>
                  <Label className="text-base font-medium">Matching Strategy</Label>
                  <p className="text-sm text-muted-foreground mb-3">
                    Choose how strictly to match records when looking for duplicates
                  </p>
                </div>
                
                <div className="space-y-3">
                  {/* Exact Matching */}
                  <div 
                    className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                      formData.matchConfig.algorithm === 'exact'
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20' 
                        : 'border-border hover:border-blue-300'
                    }`}
                    onClick={() => setFormData({ 
                      ...formData, 
                      matchConfig: { ...formData.matchConfig, algorithm: 'exact' }
                    })}
                    data-testid="algorithm-exact"
                  >
                    <div className="flex items-center space-x-3">
                      <Target className="h-5 w-5 text-blue-600" />
                      <div className="flex-1">
                        <p className="font-medium">Exact Matching</p>
                        <p className="text-sm text-muted-foreground">
                          🎯 Perfect matches only ("John Smith" = "John Smith")
                        </p>
                      </div>
                      {formData.matchConfig.algorithm === 'exact' && (
                        <Badge variant="default">Selected</Badge>
                      )}
                    </div>
                  </div>

                  {/* Fuzzy Matching */}
                  <div 
                    className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                      formData.matchConfig.algorithm === 'fuzzy'
                        ? 'border-green-500 bg-green-50 dark:bg-green-950/20' 
                        : 'border-border hover:border-green-300'
                    }`}
                    onClick={() => setFormData({ 
                      ...formData, 
                      matchConfig: { ...formData.matchConfig, algorithm: 'fuzzy' }
                    })}
                    data-testid="algorithm-fuzzy"
                  >
                    <div className="flex items-center space-x-3">
                      <Zap className="h-5 w-5 text-green-600" />
                      <div className="flex-1">
                        <p className="font-medium">Fuzzy Matching</p>
                        <p className="text-sm text-muted-foreground">
                          ⚡ Similar matches ("John Smith" ≈ "Jon Smith", "Smith, John")
                        </p>
                      </div>
                      {formData.matchConfig.algorithm === 'fuzzy' && (
                        <Badge variant="default">Selected</Badge>
                      )}
                    </div>
                  </div>

                  {/* Phonetic Matching */}
                  <div 
                    className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                      formData.matchConfig.algorithm === 'phonetic'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/20' 
                        : 'border-border hover:border-purple-300'
                    }`}
                    onClick={() => setFormData({ 
                      ...formData, 
                      matchConfig: { ...formData.matchConfig, algorithm: 'phonetic' }
                    })}
                    data-testid="algorithm-phonetic"
                  >
                    <div className="flex items-center space-x-3">
                      <BarChart3 className="h-5 w-5 text-purple-600" />
                      <div className="flex-1">
                        <p className="font-medium">Phonetic Matching</p>
                        <p className="text-sm text-muted-foreground">
                          🔊 Sound-alike matches ("Smith" ≈ "Smyth", "Catherine" ≈ "Katherine")
                        </p>
                      </div>
                      {formData.matchConfig.algorithm === 'phonetic' && (
                        <Badge variant="default">Selected</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Threshold-Based Actions */}
              <div className="bg-muted/20 p-4 rounded-lg space-y-4">
                <div>
                  <Label className="text-base font-medium">Threshold-Based Actions</Label>
                  <p className="text-sm text-muted-foreground">
                    Configure how matches are handled based on confidence score
                  </p>
                </div>
                
                {/* Auto-Match Threshold */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Auto-Match Threshold: {formData.autoMatchThreshold}%</Label>
                    <Badge className="bg-green-100 text-green-800">Auto Merge</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Matches ≥ {formData.autoMatchThreshold}% will be automatically merged without review
                  </p>
                  <Slider
                    value={[formData.autoMatchThreshold]}
                    onValueChange={(value) => setFormData({ ...formData, autoMatchThreshold: value[0] })}
                    max={100}
                    min={80}
                    step={1}
                    className="mt-2"
                    data-testid="slider-auto-match-threshold"
                  />
                </div>

                {/* Manual Review Threshold */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Manual Review Threshold: {formData.manualReviewThreshold}%</Label>
                    <Badge className="bg-yellow-100 text-yellow-800">Manual Review</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Matches {formData.manualReviewThreshold}% - {formData.autoMatchThreshold - 1}% require human review
                  </p>
                  <Slider
                    value={[formData.manualReviewThreshold]}
                    onValueChange={(value) => setFormData({ ...formData, manualReviewThreshold: value[0] })}
                    max={formData.autoMatchThreshold - 1}
                    min={50}
                    step={1}
                    className="mt-2"
                    data-testid="slider-manual-review-threshold"
                  />
                </div>

                {/* Auto-Reject Threshold */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Auto-Reject Threshold: {formData.autoRejectThreshold}%</Label>
                    <Badge className="bg-red-100 text-red-800">Auto Reject</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Matches &lt; {formData.autoRejectThreshold}% will be automatically rejected/ignored
                  </p>
                  <Slider
                    value={[formData.autoRejectThreshold]}
                    onValueChange={(value) => setFormData({ ...formData, autoRejectThreshold: value[0] })}
                    max={formData.manualReviewThreshold - 1}
                    min={0}
                    step={1}
                    className="mt-2"
                    data-testid="slider-auto-reject-threshold"
                  />
                </div>

                {/* Rule Ranking */}
                <div className="space-y-2 pt-2 border-t">
                  <Label className="text-sm">Rule Ranking (Priority)</Label>
                  <p className="text-xs text-muted-foreground">
                    Lower number = higher priority when multiple rules match
                  </p>
                  <Input
                    type="number"
                    min="1"
                    value={formData.ranking}
                    onChange={(e) => setFormData({ ...formData, ranking: parseInt(e.target.value) || 1 })}
                    className="w-24"
                    data-testid="input-rule-ranking"
                  />
                </div>
              </div>
              
              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateDialogOpen(false)}
                  data-testid="button-cancel-match-rule"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || !formData.entityId || formData.matchConfig.fields.length === 0}
                  data-testid="button-save-match-rule"
                >
                  {createMutation.isPending ? "Creating..." : "Create Match Rule"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit Match Rule Dialog */}
        <Dialog open={!!editingRule} onOpenChange={(open) => !open && setEditingRule(null)}>
          <DialogContent className="max-w-2xl" data-testid="dialog-edit-match-rule">
            <DialogHeader>
              <DialogTitle>Edit Match Rule: {editingRule?.name}</DialogTitle>
              <DialogDescription>
                Modify the configuration for this match rule
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6">
              {editingRule && (
                <>
                  {/* Basic Information */}
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="edit-name">Rule Name</Label>
                      <Input
                        id="edit-name"
                        value={editingRule.name}
                        onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                        placeholder="e.g., Employee Duplicate Detection"
                        data-testid="input-edit-match-rule-name"
                      />
                    </div>
                    
                    <div>
                      <Label htmlFor="edit-description">Description</Label>
                      <Textarea
                        id="edit-description"
                        value={editingRule.description || ""}
                        onChange={(e) => setEditingRule({ ...editingRule, description: e.target.value })}
                        placeholder="Describe what this deduplication rule does"
                        rows={2}
                        data-testid="input-edit-match-rule-description"
                      />
                    </div>
                  </div>

                  {/* Field Selection */}
                  <div className="space-y-3">
                    <Label className="text-base font-medium">Fields to Match</Label>
                    <p className="text-sm text-muted-foreground">
                      Select which fields to compare when looking for duplicates
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(() => {
                        const entity = entities?.find(e => e.id === editingRule.entityId);
                        if (!entity?.schema) return null;
                        const schema = typeof entity.schema === 'string' ? JSON.parse(entity.schema) : entity.schema;
                        const fields = Object.keys(schema.properties || {});
                        const currentFields = (editingRule.matchConfig as any)?.fields || [];
                        
                        return fields.map((field) => (
                          <div key={field} className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              id={`edit-field-${field}`}
                              checked={currentFields.includes(field)}
                              onChange={(e) => {
                                const updatedFields = e.target.checked 
                                  ? [...currentFields, field]
                                  : currentFields.filter((f: string) => f !== field);
                                setEditingRule({
                                  ...editingRule,
                                  matchConfig: { 
                                    ...(editingRule.matchConfig as any), 
                                    fields: updatedFields 
                                  }
                                });
                              }}
                              className="rounded border-gray-300"
                            />
                            <Label htmlFor={`edit-field-${field}`} className="text-sm font-normal">
                              {field}
                            </Label>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>

                  {/* Algorithm Selection */}
                  <div className="space-y-4">
                    <Label className="text-base font-medium">Matching Strategy</Label>
                    <div className="space-y-3">
                      {['exact', 'fuzzy', 'phonetic'].map((algo) => (
                        <div 
                          key={algo}
                          className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                            (editingRule.matchConfig as any)?.algorithm === algo
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20' 
                              : 'border-border hover:border-blue-300'
                          }`}
                          onClick={() => setEditingRule({
                            ...editingRule,
                            matchConfig: { ...(editingRule.matchConfig as any), algorithm: algo }
                          })}
                        >
                          <div className="flex items-center space-x-2">
                            <span className="font-medium capitalize">{algo} Matching</span>
                            {(editingRule.matchConfig as any)?.algorithm === algo && (
                              <Badge variant="default">Selected</Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Threshold */}
                  <div className="bg-muted/20 p-4 rounded-lg space-y-3">
                    <Label className="text-base font-medium">
                      Match Sensitivity: {editingRule.threshold}%
                    </Label>
                    <Slider
                      value={[parseInt(editingRule.threshold)]}
                      onValueChange={(value) => setEditingRule({ 
                        ...editingRule, 
                        threshold: value[0].toString(),
                        matchConfig: { 
                          ...(editingRule.matchConfig as any), 
                          threshold: value[0] 
                        }
                      })}
                      max={100}
                      min={60}
                      step={5}
                      className="mt-2"
                    />
                  </div>
                  
                  <div className="flex justify-end space-x-2 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditingRule(null)}
                      data-testid="button-cancel-edit-match-rule"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={() => {
                        updateMutation.mutate({
                          id: editingRule.id,
                          data: {
                            name: editingRule.name,
                            matchConfig: editingRule.matchConfig,
                            threshold: editingRule.threshold,
                          }
                        });
                      }}
                      disabled={updateMutation.isPending}
                      data-testid="button-save-edit-match-rule"
                    >
                      {updateMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Side-by-Side Comparison Dialog */}
        <Dialog open={comparisonDialogOpen} onOpenChange={setComparisonDialogOpen}>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Side-by-Side Record Comparison</DialogTitle>
              <DialogDescription>
                Compare duplicate records to decide whether to merge or ignore
              </DialogDescription>
            </DialogHeader>
            
            {isLoadingDetails ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-muted-foreground">Loading records...</p>
                </div>
              </div>
            ) : matchGroupDetails && matchGroupDetails.records && matchGroupDetails.records.length > 0 ? (
              <div className="space-y-4">
                {/* Match Info */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={`text-2xl font-bold ${getScoreColor(matchGroupDetails.confidence || 0)}`}>
                        {Math.round(matchGroupDetails.confidence || 0)}% Match
                      </span>
                      {getStatusBadge(matchGroupDetails.status)}
                    </div>
                  </div>
                  
                  {/* Duplicate Record IDs */}
                  <div className="bg-blue-50 dark:bg-blue-950/20 p-3 rounded border border-blue-200">
                    <div className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-2">
                      🔍 These {matchGroupDetails.records?.length || 0} records are potential duplicates:
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {matchGroupDetails.records?.map((record: any, idx: number) => (
                        <div key={record.id} className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-white text-xs">
                            Record {idx + 1}
                          </Badge>
                          <code className="text-xs font-mono bg-white px-2 py-1 rounded">
                            {record.id.substring(0, 8)}...
                          </code>
                        </div>
                      ))}
                    </div>
                  </div>

                  {matchGroupDetails.matchedFields && matchGroupDetails.matchedFields.length > 0 && (
                    <div>
                      <span className="text-sm text-muted-foreground">Matched Fields:</span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {matchGroupDetails.matchedFields.map((field: string, idx: number) => (
                          <Badge key={idx} variant="secondary" className="bg-yellow-100 text-yellow-800">
                            {field}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {/* After Merge Info */}
                  <div className="bg-green-50 dark:bg-green-950/20 p-2 rounded border border-green-200 text-sm">
                    <span className="text-green-900 dark:text-green-100">
                      ✓ After merge: Creates 1 Golden Record (visible in Golden Records page) and marks these {matchGroupDetails.records?.length || 0} records as merged
                    </span>
                  </div>
                </div>

                {/* Side-by-Side Records */}
                <div className="grid grid-cols-2 gap-4">
                  {matchGroupDetails.records.slice(0, 2).map((record: any, idx: number) => (
                    <Card key={record.id} className={idx === 0 ? "border-blue-200" : "border-orange-200"}>
                      <CardHeader className={idx === 0 ? "bg-blue-50" : "bg-orange-50"}>
                        <CardTitle className="text-sm">
                          Record {idx + 1}
                          <span className="ml-2 text-xs font-mono text-muted-foreground">{record.id}</span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="pt-4">
                        <div className="space-y-2">
                          {Object.entries(record.data || {}).map(([key, value]) => {
                            const isMatched = matchGroupDetails.matchedFields?.includes(key);
                            return (
                              <div key={key} className={`p-2 rounded ${isMatched ? 'bg-yellow-50 border border-yellow-200' : 'bg-muted/20'}`}>
                                <div className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                                  {key}
                                  {isMatched && (
                                    <Badge variant="secondary" className="text-xs bg-yellow-200 text-yellow-800">matched</Badge>
                                  )}
                                </div>
                                <div className="text-sm mt-1 break-words">
                                  {typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value || '-')}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* Show additional records if more than 2 */}
                {matchGroupDetails.records.length > 2 && (
                  <div className="bg-muted/20 p-4 rounded-lg">
                    <p className="text-sm text-muted-foreground">
                      + {matchGroupDetails.records.length - 2} more duplicate record{matchGroupDetails.records.length - 2 !== 1 ? 's' : ''} in this group
                    </p>
                  </div>
                )}

                {/* Golden Record Preview */}
                {goldenRecordPreview && goldenRecordPreview.goldenRecordPreview && (
                  <div className="border-t pt-4 mt-4">
                    <div className="mb-4">
                      <h3 className="text-lg font-semibold flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-green-600" />
                        Golden Record Preview
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        This is what the merged golden record will look like
                      </p>
                    </div>
                    <Card className="border-2 border-green-200 bg-green-50/50">
                      <CardHeader className="bg-green-100">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Badge className="bg-green-600">Golden Record</Badge>
                          Merged Result
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="pt-4">
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                          {Object.entries(goldenRecordPreview.goldenRecordPreview).map(([key, value]) => (
                            <div key={key} className="p-2 rounded bg-white">
                              <div className="text-xs font-medium text-muted-foreground">
                                {key}
                              </div>
                              <div className="text-sm mt-1 break-words font-medium">
                                {typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value || '-')}
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      setComparisonDialogOpen(false);
                      setSelectedMatchGroupId(null);
                    }}
                  >
                    Close
                  </Button>
                  {matchGroupDetails.status === 'pending' && (
                    <>
                      <Button 
                        variant="outline"
                        onClick={() => {
                          if (selectedMatchGroupId) {
                            handleIgnore(selectedMatchGroupId);
                            setComparisonDialogOpen(false);
                          }
                        }}
                        disabled={ignoreMutation.isPending}
                      >
                        Ignore
                      </Button>
                      <Button 
                        className="bg-green-600 hover:bg-green-700"
                        onClick={() => {
                          if (selectedMatchGroupId) {
                            handleMerge(selectedMatchGroupId);
                            setComparisonDialogOpen(false);
                          }
                        }}
                        disabled={mergeMutation.isPending}
                      >
                        <Merge className="mr-2 h-4 w-4" />
                        Merge Records
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-muted-foreground">No record data available</p>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

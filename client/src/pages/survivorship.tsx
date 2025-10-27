import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataRecord, EntityDefinition, SurvivorshipRule, MatchGroup } from "@shared/schema";
import { DataTable } from "@/components/data-table/data-table";
import { createSurvivorshipRulesColumns } from "@/components/survivorship/survivorship-rules-table";
import { createPendingReviewsColumns } from "@/components/survivorship/pending-reviews-table";
import { 
  GitMerge,
  Settings,
  History,
  Edit,
  Trash2,
  Plus,
  Eye,
  Merge,
  Target,
  Users,
  CheckCircle,
  AlertTriangle,
  Clock,
  Copy
} from "lucide-react";

export default function Survivorship() {
  const [location] = useLocation();
  // Use window.location.search directly for query params (wouter doesn't include them)
  const searchParams = new URLSearchParams(window.location.search);
  const matchGroupId = searchParams.get('matchGroupId');
  const entityIdFromUrl = searchParams.get('entityId');
  
  const [isCreateRuleDialogOpen, setIsCreateRuleDialogOpen] = useState(false);
  const [isMergePreviewDialogOpen, setIsMergePreviewDialogOpen] = useState(false);
  const [selectedRecordDetail, setSelectedRecordDetail] = useState<DataRecord | null>(null);
  const [editingRule, setEditingRule] = useState<SurvivorshipRule | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<string>(() => {
    // Read URL parameters directly in initialization
    const params = new URLSearchParams(window.location.search);
    const urlEntityId = params.get('entityId');
    console.log('🔍 SURVIVORSHIP INIT - URL entityId:', urlEntityId);
    console.log('🔍 SURVIVORSHIP INIT - matchGroupId:', params.get('matchGroupId'));
    // Prefer entityId from URL, then localStorage, then empty
    if (urlEntityId) {
      console.log('✅ Using URL entityId:', urlEntityId);
      return urlEntityId;
    }
    const savedEntity = localStorage.getItem('mdm-selected-entity-survivorship');
    console.log('📦 Using localStorage entity:', savedEntity);
    return savedEntity || "";
  });
  const [activeTab, setActiveTab] = useState(() => {
    // Read matchGroupId directly from URL to determine initial tab
    const params = new URLSearchParams(window.location.search);
    const hasMatchGroupId = params.get('matchGroupId');
    console.log('📋 Setting initial tab:', hasMatchGroupId ? 'review' : 'candidates');
    return hasMatchGroupId ? "review" : "candidates";
  });
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    entityId: "",
    fieldName: "",
    priority: 1,
    ruleExpression: "",
    ranking: 1,
    sourceSystemPriority: [] as string[] // Array of source system IDs in priority order
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  const { data: sourceSystems = [] } = useQuery<any[]>({
    queryKey: ["/api/source-systems"],
  });

  // Update entity from URL parameter when navigating from deduplication
  useEffect(() => {
    if (entityIdFromUrl && entityIdFromUrl !== selectedEntity) {
      setSelectedEntity(entityIdFromUrl);
      localStorage.setItem('mdm-selected-entity-survivorship', entityIdFromUrl);
    }
  }, [entityIdFromUrl]);

  // Auto-select first available entity ONLY if no entity is set and no URL param
  useEffect(() => {
    if (entities && entities.length > 0 && !selectedEntity && !entityIdFromUrl) {
      const firstEntity = entities[0].id;
      setSelectedEntity(firstEntity);
      localStorage.setItem('mdm-selected-entity-survivorship', firstEntity);
    }
  }, [entities, selectedEntity, entityIdFromUrl]);

  const { data: survivorshipRules, isLoading: isLoadingRules } = useQuery<SurvivorshipRule[]>({
    queryKey: ["/api/survivorship-rules", selectedEntity],
    queryFn: async () => {
      const url = selectedEntity ? `/api/survivorship-rules?entityId=${selectedEntity}` : "/api/survivorship-rules";
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch survivorship rules");
      return response.json();
    },
    enabled: !!selectedEntity,
  });

  const { data: matchGroups } = useQuery<MatchGroup[]>({
    queryKey: ["/api/match-groups", selectedEntity, "flagged"],
    queryFn: async () => {
      if (!selectedEntity) return [];
      const response = await fetch(`/api/match-groups?entityId=${selectedEntity}&status=flagged`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch match groups");
      return response.json();
    },
    enabled: !!selectedEntity,
  });

  // Fetch specific match group details when matchGroupId is provided
  const { data: specificMatchGroup } = useQuery({
    queryKey: ["/api/match-groups", matchGroupId, "details"],
    queryFn: async () => {
      if (!matchGroupId) return null;
      const response = await fetch(`/api/match-groups/${matchGroupId}/details`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch match group details");
      const data = await response.json();
      console.log('📦 Match Group Details received:', data);
      console.log('📦 Records in match group:', data?.records?.length || 0);
      return data;
    },
    enabled: !!matchGroupId,
  });

  // Extract records from specificMatchGroup (they come together in the details endpoint)
  const matchGroupRecords = specificMatchGroup?.records || [];
  console.log('📋 matchGroupRecords available:', matchGroupRecords.length);

  const deleteMutation = useMutation({
    mutationFn: async (ruleId: string) => {
      await apiRequest("DELETE", `/api/survivorship-rules/${ruleId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/survivorship-rules"] });
      toast({
        title: "Success",
        description: "Survivorship rule deleted successfully",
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
      await apiRequest("PUT", `/api/survivorship-rules/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/survivorship-rules"] });
      toast({
        title: "Success",
        description: "Survivorship rule status updated successfully",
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
      await apiRequest("PUT", `/api/survivorship-rules/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/survivorship-rules"] });
      setEditingRule(null); // Close edit dialog
      toast({
        title: "Success",
        description: "Survivorship rule updated successfully",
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

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await apiRequest("POST", "/api/survivorship-rules", { ...data, entityId: selectedEntity });
    },
    onSuccess: () => {
      // Invalidate both general and entity-specific survivorship rules queries
      queryClient.invalidateQueries({ queryKey: ["/api/survivorship-rules"] });
      if (selectedEntity) {
        queryClient.invalidateQueries({ queryKey: ["/api/survivorship-rules", selectedEntity] });
      }
      setIsCreateRuleDialogOpen(false);
      resetForm();
      toast({
        title: "Success",
        description: "Survivorship rule created successfully",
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

  const mergeMutation = useMutation({
    mutationFn: async (groupId: string) => {
      await apiRequest("POST", `/api/match-groups/${groupId}/merge`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/match-groups"] });
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      setIsMergePreviewDialogOpen(false);
      toast({
        title: "Success",
        description: "Records merged successfully. Golden record created.",
      });
      // Navigate back to merge candidates after successful merge
      window.location.href = '/survivorship';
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
      fieldName: "",
      priority: 1,
      ruleExpression: "",
      ranking: 1,
      sourceSystemPriority: []
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate required fields
    if (!selectedEntity) {
      toast({
        title: "Error",
        description: "Please select an entity first",
        variant: "destructive",
      });
      return;
    }
    
    if (!formData.name || !formData.fieldName) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }
    
    createMutation.mutate(formData);
  };

  // Statistics for merge candidates
  const totalGroups = matchGroups?.length || 0;
  const pendingGroups = matchGroups?.filter(g => g.status === 'pending').length || 0;
  const readyGroups = matchGroups?.filter(g => g.status === 'ready').length || 0;
  const mergedGroups = matchGroups?.filter(g => g.status === 'merged').length || 0;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="border-yellow-400 text-yellow-700"><AlertTriangle className="h-3 w-3 mr-1" />Pending Review</Badge>;
      case "ready":
        return <Badge variant="outline" className="border-blue-400 text-blue-700"><Target className="h-3 w-3 mr-1" />Ready to Merge</Badge>;
      case "merged":
        return <Badge variant="outline" className="border-green-400 text-green-700"><CheckCircle className="h-3 w-3 mr-1" />Merged</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 95) return "text-green-600";
    if (confidence >= 85) return "text-yellow-600";
    return "text-red-600";
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-survivorship-title">
              Survivorship & Merging
            </h2>
            <p className="text-muted-foreground">
              Review merge candidates, manage survivorship rules, and track merge decisions
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <Button 
              onClick={() => setIsCreateRuleDialogOpen(true)} 
              data-testid="button-create-survivorship-rule"
            >
              <Plus className="mr-2 h-4 w-4" />
              Create Survivorship Rule
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="flex items-center p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                  <Users className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Match Groups</p>
                  <p className="text-2xl font-bold text-foreground">{totalGroups}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-yellow-100 rounded-lg flex items-center justify-center mr-3">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Pending Review</p>
                  <p className="text-2xl font-bold text-foreground">{pendingGroups}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                  <Target className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Ready to Merge</p>
                  <p className="text-2xl font-bold text-foreground">{readyGroups}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Successfully Merged</p>
                  <p className="text-2xl font-bold text-foreground">{mergedGroups}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Entity Filter */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-4">
              <div className="flex-1">
                <Label htmlFor="entity-filter">Select Entity</Label>
                <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                  <SelectTrigger data-testid="select-entity-filter">
                    <SelectValue placeholder="Select an entity to manage survivorship" />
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
          <TabsList className={`grid w-full ${matchGroupId ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {matchGroupId && (
              <TabsTrigger value="review" data-testid="tab-match-review">
                🔍 Review Match Group
              </TabsTrigger>
            )}
            <TabsTrigger value="candidates" data-testid="tab-merge-candidates">Merge Candidates</TabsTrigger>
            <TabsTrigger value="rules" data-testid="tab-survivorship-rules">Survivorship Rules</TabsTrigger>
            <TabsTrigger value="history" data-testid="tab-merge-history">Merge History</TabsTrigger>
          </TabsList>

          {/* Review Match Group Tab */}
          {matchGroupId && (
            <TabsContent value="review" className="space-y-6">
              {specificMatchGroup && matchGroupRecords && (
                <div className="space-y-6">
                  {/* Match Group Header */}
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle className="text-xl">Match Group Review</CardTitle>
                          <CardDescription>
                            Group ID: {matchGroupId} • Confidence: {Math.round(parseFloat(specificMatchGroup.confidence || '0'))}%
                          </CardDescription>
                        </div>
                        <div className="flex space-x-2">
                          <Button 
                            variant="default" 
                            className="bg-green-600 hover:bg-green-700"
                            onClick={() => setIsMergePreviewDialogOpen(true)}
                            data-testid="button-approve-merge"
                          >
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Approve & Merge
                          </Button>
                          <Button 
                            variant="outline"
                            onClick={() => {
                              window.location.href = '/deduplication';
                            }}
                            data-testid="button-back-to-dedup"
                          >
                            Back to Deduplication
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                  </Card>

                  {/* Duplicate Records to Review */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Duplicate Records ({matchGroupRecords.length})</CardTitle>
                      <CardDescription>
                        Review these records and approve the merge to create a golden record
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {matchGroupRecords.map((record: any, index: number) => (
                          <div key={record.id} className="border rounded-lg p-4 bg-muted/30">
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center space-x-2">
                                <Badge variant="outline">Record {index + 1}</Badge>
                                <span className="text-sm text-muted-foreground">ID: {record.id?.slice(0, 8)}...</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                {record.isGolden && (
                                  <Badge className="bg-yellow-100 text-yellow-800">Golden Record</Badge>
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setSelectedRecordDetail(record)}
                                  data-testid={`button-view-record-detail-${record.id}`}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                            <div className="text-sm text-muted-foreground">
                              {record.data && Object.keys(record.data).length > 0 ? (
                                <span>{Object.keys(record.data).length} fields • Click the eye icon to view all details</span>
                              ) : (
                                <span>No data available</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </TabsContent>
          )}

          {/* Merge Candidates Tab */}
          <TabsContent value="candidates" className="space-y-6">
            {!selectedEntity ? (
              <Card className="text-center py-12">
                <CardContent>
                  <GitMerge className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">Select an Entity</h3>
                  <p className="text-muted-foreground mb-4">
                    Choose an entity from the dropdown above to view merge candidates.
                  </p>
                </CardContent>
              </Card>
            ) : matchGroups?.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <GitMerge className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Merge Candidates</h3>
                  <p className="text-muted-foreground mb-4">
                    No duplicate groups found for merging. Run deduplication first to identify potential duplicates.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Pending Reviews</CardTitle>
                  <CardDescription>
                    Review and merge duplicate records into golden records
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    columns={createPendingReviewsColumns({
                      onReview: (groupId) => {
                        window.location.href = `/survivorship?matchGroupId=${groupId}&entityId=${selectedEntity}`;
                      },
                      onViewDetails: (groupId) => {
                        window.location.href = `/survivorship?matchGroupId=${groupId}&entityId=${selectedEntity}`;
                      },
                    })}
                    data={(matchGroups || []).map((group: any) => ({
                      ...group,
                      entityName: entities?.find(e => e.id === group.entityId)?.name || 'Unknown'
                    }))}
                    searchPlaceholder="Search pending reviews..."
                    enableSearch={true}
                    enableExport={true}
                    showRowNumbers={true}
                  />
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Survivorship Rules Tab */}
          <TabsContent value="rules" className="space-y-6">
            {survivorshipRules?.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Settings className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Survivorship Rules</h3>
                  <p className="text-muted-foreground mb-4">
                    Create survivorship rules to define how duplicate records should be merged.
                  </p>
                  <Button onClick={() => setIsCreateRuleDialogOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create First Rule
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-6">
                  <DataTable
                    columns={createSurvivorshipRulesColumns({
                      onEdit: setEditingRule,
                      onDelete: (ruleId) => deleteMutation.mutate(ruleId),
                      onToggleActive: (ruleId, isActive) => {
                        toggleActiveMutation.mutate({ id: ruleId, isActive });
                      },
                      onCopyId: (ruleId) => {
                        navigator.clipboard.writeText(ruleId);
                        toast({
                          title: "Copied!",
                          description: "Survivorship Rule ID copied to clipboard",
                        });
                      },
                    })}
                    data={survivorshipRules || []}
                    searchPlaceholder="Search survivorship rules..."
                    enableSearch={true}
                    enableExport={true}
                    showRowNumbers={true}
                  />
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Merge History Tab */}
          <TabsContent value="history" className="space-y-6">
            <Card className="text-center py-12">
              <CardContent>
                <History className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">Merge History</h3>
                <p className="text-muted-foreground mb-4">
                  Track of all merge decisions and survivorship outcomes will appear here.
                </p>
                <Badge variant="outline">Coming Soon</Badge>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Create Rule Dialog */}
        <Dialog open={isCreateRuleDialogOpen} onOpenChange={setIsCreateRuleDialogOpen}>
          <DialogContent className="sm:max-w-[600px]">
            <DialogHeader>
              <DialogTitle>Create Survivorship Rule</DialogTitle>
              <DialogDescription>
                Define how duplicate records should be merged into golden records
              </DialogDescription>
            </DialogHeader>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Entity Selection */}
              <div>
                <Label htmlFor="entityId">Entity</Label>
                <Select 
                  value={formData.entityId} 
                  onValueChange={(value) => setFormData({ ...formData, entityId: value, fieldName: "" })}
                >
                  <SelectTrigger data-testid="select-entity">
                    <SelectValue placeholder="Select entity for this rule" />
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

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="name">Rule Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Best Value Rule"
                    required
                    data-testid="input-rule-name"
                  />
                </div>
                <div>
                  <Label htmlFor="fieldName">Field Name</Label>
                  <Select 
                    value={formData.fieldName} 
                    onValueChange={(value) => setFormData({ ...formData, fieldName: value })}
                  >
                    <SelectTrigger data-testid="select-field-name">
                      <SelectValue placeholder="Select field to apply rule" />
                    </SelectTrigger>
                    <SelectContent>
                      {formData.entityId && (() => {
                        const entity = entities?.find(e => e.id === formData.entityId);
                        if (!entity?.schema) return <SelectItem value="none" disabled>No fields available</SelectItem>;
                        const schema = typeof entity.schema === 'string' ? JSON.parse(entity.schema) : entity.schema;
                        const fields = Object.keys(schema.properties || {});
                        return fields.map((field) => (
                          <SelectItem key={field} value={field}>{field}</SelectItem>
                        ));
                      })()}
                      {!formData.entityId && (
                        <SelectItem value="none" disabled>Select an entity first</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe this survivorship rule"
                  data-testid="textarea-rule-description"
                />
              </div>

              <div>
                <Label htmlFor="ruleExpression">Rule Expression</Label>
                <Select 
                  value={formData.ruleExpression} 
                  onValueChange={(value) => setFormData({ ...formData, ruleExpression: value })}
                >
                  <SelectTrigger data-testid="select-rule-expression">
                    <SelectValue placeholder="Select survivorship strategy" />
                  </SelectTrigger>
                  <SelectContent>
                    {(() => {
                      // Get field type from entity schema if field is selected
                      if (!formData.entityId || !formData.fieldName) {
                        // Show all options if no field selected yet
                        return (
                          <>
                            <SelectItem value="most_complete">Most Complete - Choose value with fewest null/empty fields</SelectItem>
                            <SelectItem value="most_recent">Most Recent - Choose value from most recently imported record</SelectItem>
                            <SelectItem value="source_system_priority">Source System Priority - Choose based on source system trust order</SelectItem>
                            <SelectItem value="highest_value">Highest Value - Choose maximum numeric value</SelectItem>
                            <SelectItem value="lowest_value">Lowest Value - Choose minimum numeric value</SelectItem>
                            <SelectItem value="longest_string">Longest String - Choose longest text value</SelectItem>
                            <SelectItem value="custom">Custom Expression - Define custom logic</SelectItem>
                          </>
                        );
                      }

                      const entity = entities?.find(e => e.id === formData.entityId);
                      const schema = entity?.schema ? (typeof entity.schema === 'string' ? JSON.parse(entity.schema) : entity.schema) : null;
                      const fieldDef = schema?.properties?.[formData.fieldName] || {};
                      const fieldType = fieldDef.type || 'string';
                      const fieldFormat = fieldDef.format || '';
                      
                      // Determine which strategies are valid for this field type
                      const isDate = fieldType === 'date' || fieldFormat === 'date' || fieldFormat === 'date-time';
                      const isNumeric = fieldType === 'number' || fieldType === 'integer';
                      const isText = (fieldType === 'string' || fieldType === 'email' || fieldType === 'phone') && !isDate;
                      
                      return (
                        <>
                          <SelectItem value="most_complete">Most Complete - Choose value with fewest null/empty fields</SelectItem>
                          <SelectItem value="most_recent">Most Recent - Choose value from most recently imported record</SelectItem>
                          <SelectItem value="source_system_priority">Source System Priority - Choose based on source system trust order</SelectItem>
                          {isNumeric && <SelectItem value="highest_value">Highest Value - Choose maximum numeric value</SelectItem>}
                          {isNumeric && <SelectItem value="lowest_value">Lowest Value - Choose minimum numeric value</SelectItem>}
                          {isText && <SelectItem value="longest_string">Longest String - Choose longest text value</SelectItem>}
                          <SelectItem value="custom">Custom Expression - Define custom logic</SelectItem>
                        </>
                      );
                    })()}
                  </SelectContent>
                </Select>
                {formData.fieldName && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Only strategies relevant to the selected field type are shown
                  </p>
                )}
                {formData.ruleExpression === "most_recent" && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Note: Uses record import timestamp to determine most recent
                  </p>
                )}
                {formData.ruleExpression === "source_system_priority" && (
                  <div className="mt-4 p-4 border rounded-lg bg-muted/30">
                    <h4 className="text-sm font-medium mb-2">Source System Priority Order</h4>
                    <p className="text-xs text-muted-foreground mb-3">
                      Select source systems in order of trust (first = highest priority)
                    </p>
                    
                    {formData.sourceSystemPriority.length > 0 && (
                      <div className="space-y-2 mb-3">
                        {formData.sourceSystemPriority.map((sysId, index) => {
                          const system = sourceSystems.find((s: any) => s.id === sysId);
                          return (
                            <div key={sysId} className="flex items-center gap-2 p-2 bg-background rounded border">
                              <Badge variant="outline" className="shrink-0">#{index + 1}</Badge>
                              <span className="flex-1 text-sm">{system?.name || 'Unknown'}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  const newPriority = formData.sourceSystemPriority.filter((_, i) => i !== index);
                                  setFormData({ ...formData, sourceSystemPriority: newPriority });
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    
                    <Select 
                      value="" 
                      onValueChange={(value) => {
                        if (value && !formData.sourceSystemPriority.includes(value)) {
                          setFormData({ 
                            ...formData, 
                            sourceSystemPriority: [...formData.sourceSystemPriority, value] 
                          });
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Add source system..." />
                      </SelectTrigger>
                      <SelectContent>
                        {sourceSystems
                          .filter((s: any) => !formData.sourceSystemPriority.includes(s.id))
                          .map((system: any) => (
                            <SelectItem key={system.id} value={system.id}>
                              {system.name} {system.systemType && `(${system.systemType})`}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    
                    {sourceSystems.length === 0 && (
                      <p className="text-xs text-muted-foreground mt-2 text-amber-600">
                        No source systems configured. Go to Data Management → Source Systems to create one.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t">
                <Label htmlFor="ranking" className="text-sm">Rule Ranking</Label>
                <p className="text-xs text-muted-foreground">
                  Lower number = higher priority when multiple rules apply to the same field
                </p>
                <Input
                  id="ranking"
                  type="number"
                  min="1"
                  value={formData.ranking}
                  onChange={(e) => setFormData({ ...formData, ranking: parseInt(e.target.value) || 1 })}
                  className="w-24"
                  data-testid="input-survivorship-rule-ranking"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateRuleDialogOpen(false)}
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

        {/* Edit Survivorship Rule Dialog */}
        <Dialog open={!!editingRule} onOpenChange={(open) => !open && setEditingRule(null)}>
          <DialogContent data-testid="dialog-edit-survivorship-rule">
            <DialogHeader>
              <DialogTitle>Edit Survivorship Rule</DialogTitle>
              <DialogDescription>
                Update the survivorship rule configuration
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
                  <Label htmlFor="edit-fieldName">Field Name</Label>
                  <Input
                    id="edit-fieldName"
                    value={editingRule.fieldName}
                    disabled
                    className="bg-muted cursor-not-allowed"
                    data-testid="input-edit-field-name"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Field cannot be changed after creation</p>
                </div>

                {/* Rule Expression */}
                <div>
                  <Label htmlFor="edit-ruleExpression">Rule Expression</Label>
                  <Select 
                    value={editingRule.ruleExpression} 
                    onValueChange={(value) => setEditingRule({ ...editingRule, ruleExpression: value })}
                  >
                    <SelectTrigger data-testid="select-edit-rule-expression">
                      <SelectValue placeholder="Select strategy" />
                    </SelectTrigger>
                    <SelectContent>
                      {(() => {
                        // Get field type from entity schema
                        const entity = entities?.find(e => e.id === editingRule.entityId);
                        const schema = entity?.schema ? (typeof entity.schema === 'string' ? JSON.parse(entity.schema) : entity.schema) : null;
                        const fieldDef = schema?.properties?.[editingRule.fieldName] || {};
                        const fieldType = fieldDef.type || 'string';
                        const fieldFormat = fieldDef.format || '';
                        
                        // Determine which strategies are valid for this field type
                        const isDate = fieldType === 'date' || fieldFormat === 'date' || fieldFormat === 'date-time';
                        const isNumeric = fieldType === 'number' || fieldType === 'integer';
                        const isText = (fieldType === 'string' || fieldType === 'email' || fieldType === 'phone') && !isDate;
                        
                        return (
                          <>
                            <SelectItem value="most_complete">Most Complete</SelectItem>
                            <SelectItem value="most_recent">Most Recent</SelectItem>
                            {isNumeric && <SelectItem value="highest_value">Highest Value</SelectItem>}
                            {isNumeric && <SelectItem value="lowest_value">Lowest Value</SelectItem>}
                            {isText && <SelectItem value="longest_string">Longest String</SelectItem>}
                            <SelectItem value="custom">Custom</SelectItem>
                          </>
                        );
                      })()}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Only strategies relevant to this field type are shown
                  </p>
                </div>

                {/* Ranking */}
                <div>
                  <Label htmlFor="edit-ranking">Rule Ranking</Label>
                  <p className="text-xs text-muted-foreground mb-2">
                    Lower number = higher priority when multiple rules apply
                  </p>
                  <Input
                    id="edit-ranking"
                    type="number"
                    min="1"
                    value={editingRule.ranking || 1}
                    onChange={(e) => setEditingRule({ ...editingRule, ranking: parseInt(e.target.value) || 1 })}
                    className="w-24"
                    data-testid="input-edit-ranking"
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

        {/* Merge Preview Dialog */}
        <Dialog open={isMergePreviewDialogOpen} onOpenChange={setIsMergePreviewDialogOpen}>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto" data-testid="dialog-merge-preview">
            <DialogHeader>
              <DialogTitle>Confirm Merge</DialogTitle>
              <DialogDescription>
                Review the records below before merging. The system will create a golden record using survivorship rules.
              </DialogDescription>
            </DialogHeader>
            {matchGroupRecords && matchGroupRecords.length > 0 ? (
              <div className="space-y-6">
                {/* Summary */}
                <div className="bg-muted/30 p-4 rounded-lg">
                  <p className="text-sm font-medium">
                    Merging {matchGroupRecords.length} duplicate record{matchGroupRecords.length !== 1 ? 's' : ''} into 1 golden record
                  </p>
                  {specificMatchGroup && (
                    <p className="text-sm text-muted-foreground mt-1">
                      Match confidence: {Math.round(parseFloat(specificMatchGroup.confidence || '0'))}%
                    </p>
                  )}
                </div>

                {/* Records Preview */}
                <div className="space-y-4">
                  <Label className="text-base font-medium">Records to be merged:</Label>
                  <div className="grid gap-4">
                    {matchGroupRecords.map((record: any, index: number) => (
                      <Card key={record.id} className="border-2" data-testid={`preview-record-${index}`}>
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-medium">
                              Record {index + 1} {index === 0 && <Badge className="ml-2" variant="secondary">Primary</Badge>}
                            </CardTitle>
                            <Badge variant="outline" className="text-xs">
                              {record.sourceSystem || 'Unknown Source'}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent>
                          {record.data && Object.keys(record.data).length > 0 ? (
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                              {Object.entries(record.data).slice(0, 9).map(([key, value]) => (
                                <div key={key} className="space-y-1">
                                  <p className="text-xs text-muted-foreground capitalize">{key}</p>
                                  <p className="text-sm font-medium break-words">
                                    {typeof value === 'object' ? JSON.stringify(value) : String(value) || '-'}
                                  </p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">No data available</p>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end space-x-3 pt-4 border-t">
                  <Button
                    variant="outline"
                    onClick={() => setIsMergePreviewDialogOpen(false)}
                    disabled={mergeMutation.isPending}
                    data-testid="button-cancel-merge"
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="default"
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => matchGroupId && mergeMutation.mutate(matchGroupId)}
                    disabled={mergeMutation.isPending}
                    data-testid="button-confirm-merge"
                  >
                    {mergeMutation.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Merging...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Confirm Merge
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-8">No records available for preview</p>
            )}
          </DialogContent>
        </Dialog>

        {/* Record Detail Dialog */}
        <Dialog open={!!selectedRecordDetail} onOpenChange={() => setSelectedRecordDetail(null)}>
          <DialogContent className="max-w-4xl" data-testid="dialog-record-full-detail">
            <DialogHeader>
              <DialogTitle>Record Details</DialogTitle>
              <DialogDescription>
                Complete data for this record
              </DialogDescription>
            </DialogHeader>
            {selectedRecordDetail && (
              <div className="space-y-4">
                {/* Record Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium">Record ID</Label>
                    <code className="text-xs bg-muted px-2 py-1 rounded block mt-1">
                      {selectedRecordDetail.id}
                    </code>
                  </div>
                  <div>
                    <Label className="text-sm font-medium">Source System</Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {selectedRecordDetail.sourceSystem || 'Unknown'}
                    </p>
                  </div>
                </div>

                {/* Record Data Table */}
                {selectedRecordDetail.data && Object.keys(selectedRecordDetail.data).length > 0 ? (
                  <div>
                    <Label className="text-sm font-medium mb-2 block">Record Data</Label>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Field</TableHead>
                          <TableHead>Value</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {Object.entries(selectedRecordDetail.data).map(([key, value]) => (
                          <TableRow key={key}>
                            <TableCell className="font-medium capitalize">{key}</TableCell>
                            <TableCell>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">No data available</p>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
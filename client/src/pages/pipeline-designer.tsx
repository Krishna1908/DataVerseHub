import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataPipeline, PipelineRun } from "@shared/schema";
import { PipelineDesigner } from "@/components/pipeline/pipeline-designer";
import { PipelineWizard } from "@/components/pipeline/pipeline-wizard";
import { 
  Copy,
  Play,
  Clock,
  CheckCircle,
  XCircle,
  Lightbulb,
  Workflow,
  Calendar,
  Edit,
  Plus,
  History,
  Trash2,
  Power,
  PowerOff,
  Eye,
  RefreshCw
} from "lucide-react";
import { format } from "date-fns";

type EntityDefinition = typeof import("@shared/schema").entityDefinitions.$inferSelect;

export default function PipelineDesignerPage() {
  const [selectedPipeline, setSelectedPipeline] = useState<DataPipeline | null>(null);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentTab, setCurrentTab] = useState("library");
  const [viewLogsDialog, setViewLogsDialog] = useState<PipelineRun | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [runPipelineForm, setRunPipelineForm] = useState<{ pipelineId: string; pipelineName: string } | null>(null);
  const [loadMode, setLoadMode] = useState<"APPEND" | "REPLACE">("APPEND");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    businessObjective: "",
    schedule: "",
    owner: "",
    sourceType: "",
    targetDomain: "",
    selectedQualityRuleIds: [] as string[],
    selectedMatchRuleIds: [] as string[],
    selectedSurvivorshipRuleIds: [] as string[],
    config: {
      nodes: [],
      connections: [],
      settings: {}
    }
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: allPipelines, isLoading } = useQuery<DataPipeline[]>({
    queryKey: ["/api/pipelines"],
  });

  // Fetch entities for target entity lookup
  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Query runs scoped by selected pipeline for proper cache invalidation
  const { data: pipelineRuns } = useQuery<PipelineRun[]>({
    queryKey: ["/api/pipeline-runs", selectedPipeline?.id],
    queryFn: async () => {
      const allRuns = await fetch("/api/pipeline-runs").then(r => r.json());
      return selectedPipeline 
        ? allRuns.filter((run: PipelineRun) => run.pipelineId === selectedPipeline.id)
        : allRuns;
    },
    enabled: !!selectedPipeline,
    refetchInterval: 5000,
  });

  // Query ALL recent runs for Recent Runs tab
  const { data: allRecentRuns } = useQuery<PipelineRun[]>({
    queryKey: ["/api/pipeline-runs"],
    refetchInterval: 5000,
  });

  // Helper functions to extract config data
  const getSourceType = (pipeline: DataPipeline): string => {
    const config = pipeline.config as any;
    
    // Try new format first (wizard-created pipelines)
    if (config?.settings?.sourceType) {
      return config.settings.sourceType.toUpperCase();
    }
    
    // Try extracting from first source node (older pipelines)
    const sourceNode = config?.nodes?.find((n: any) => n.type === 'source' || n.id?.includes('source'));
    if (sourceNode?.config?.fileType) {
      return sourceNode.config.fileType.toUpperCase();
    }
    if (sourceNode?.data?.config?.sourceType) {
      return sourceNode.data.config.sourceType.toUpperCase();
    }
    
    return "N/A";
  };

  const getTargetEntityId = (pipeline: DataPipeline): string => {
    const config = pipeline.config as any;
    
    // Try new format first (wizard-created pipelines)
    if (config?.settings?.targetDomain) {
      return config.settings.targetDomain;
    }
    
    // Try extracting from destination node (older pipelines)
    const destNode = config?.nodes?.find((n: any) => n.type === 'destination' || n.id?.includes('destination'));
    if (destNode?.config?.entityId) {
      return destNode.config.entityId;
    }
    if (destNode?.data?.config?.entityId) {
      return destNode.data.config.entityId;
    }
    
    return "";
  };

  const getTargetEntityName = (pipeline: DataPipeline): string => {
    const entityId = getTargetEntityId(pipeline);
    if (!entityId) return "N/A";
    
    // First, try to find entity by ID directly
    let entity = entities?.find(e => e.id === entityId);
    if (entity) return entity.name;
    
    // If not found, entityId might actually be a domain ID (wizard-created pipelines)
    // Find all entities in that domain
    const entitiesInDomain = entities?.filter(e => e.domainId === entityId);
    
    if (!entitiesInDomain || entitiesInDomain.length === 0) {
      return "Unknown";
    }
    
    // If there's only one entity in the domain, return it
    if (entitiesInDomain.length === 1) {
      return entitiesInDomain[0].name;
    }
    
    // If multiple entities, show count
    return `${entitiesInDomain.length} entities`;
  };

  const getScheduleDisplay = (schedule: string | null | undefined): string => {
    if (!schedule) return "Manual";
    return schedule;
  };

  const getLastRunDisplay = (lastRun: Date | null | undefined): string => {
    if (!lastRun) return "Never";
    return format(new Date(lastRun), 'MMM d, h:mm a');
  };

  const getStatusBadge = (pipeline: DataPipeline) => {
    if (!pipeline.isActive) {
      return <Badge variant="secondary" data-testid={`status-${pipeline.id}`}>Inactive</Badge>;
    }
    if (pipeline.schedule) {
      return <Badge variant="default" className="bg-blue-600" data-testid={`status-${pipeline.id}`}>Scheduled</Badge>;
    }
    return <Badge variant="default" className="bg-green-600" data-testid={`status-${pipeline.id}`}>Active</Badge>;
  };

  // Separate blueprints from user pipelines and apply search filter
  const searchLower = searchQuery.toLowerCase();
  const blueprints = allPipelines?.filter(p => 
    p.isBlueprint && 
    (p.name.toLowerCase().includes(searchLower) || 
     (p.description?.toLowerCase() ?? "").includes(searchLower))
  ) || [];
  
  // Filter user pipelines with both global search and column filters
  // User-created templates (isBlueprint=true + createdBy != admin-user) appear in BOTH tabs
  const userPipelines = allPipelines?.filter(p => {
    // System templates (created by system during initialization) only show in Starter Templates
    // User-created templates show in BOTH Starter Templates AND My Pipelines
    const isSystemTemplate = p.isBlueprint && (p.createdBy === "admin-user" || p.createdBy === "system");
    if (isSystemTemplate) {
      return false;
    }
    
    // Global search filter
    if (searchQuery) {
      const matchesGlobalSearch = p.name.toLowerCase().includes(searchLower) ||
                         (p.description?.toLowerCase() ?? "").includes(searchLower);
      if (!matchesGlobalSearch) return false;
    }
    
    // Column-specific filters
    if (columnFilters.name && !p.name.toLowerCase().includes(columnFilters.name.toLowerCase())) {
      return false;
    }
    if (columnFilters.sourceType) {
      const sourceType = getSourceType(p);
      if (!sourceType.toLowerCase().includes(columnFilters.sourceType.toLowerCase())) {
        return false;
      }
    }
    if (columnFilters.targetEntity) {
      const targetEntity = getTargetEntityName(p);
      if (!targetEntity.toLowerCase().includes(columnFilters.targetEntity.toLowerCase())) {
        return false;
      }
    }
    if (columnFilters.schedule) {
      const schedule = getScheduleDisplay(p.schedule);
      if (!schedule.toLowerCase().includes(columnFilters.schedule.toLowerCase())) {
        return false;
      }
    }
    if (columnFilters.lastRun) {
      const lastRun = getLastRunDisplay(p.lastRun);
      if (!lastRun.toLowerCase().includes(columnFilters.lastRun.toLowerCase())) {
        return false;
      }
    }
    if (columnFilters.status) {
      const status = p.isActive ? (p.schedule ? "scheduled" : "active") : "inactive";
      if (!status.includes(columnFilters.status.toLowerCase())) {
        return false;
      }
    }
    
    return true;
  }) || [];

  // Get recent runs for selected pipeline (already filtered by queryFn)
  const selectedPipelineRuns = (pipelineRuns || [])
    .sort((a, b) => new Date(b.startTime!).getTime() - new Date(a.startTime!).getTime())
    .slice(0, 10);

  // Create pipeline mutation
  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/pipelines", {
        name: data.name,
        description: data.description,
        schedule: data.schedule,
        owner: data.owner,
        config: data.config,
        isBlueprint: data.isBlueprint || false,
        isActive: true
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pipelines"] });
      setIsCreateDialogOpen(false);
      setIsEditMode(false);
      resetForm();
      toast({
        title: "Success",
        description: "Pipeline created and activated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create pipeline",
        variant: "destructive",
      });
    },
  });

  // Update pipeline mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, config }: { id: string, config: any }) => {
      return await apiRequest("PUT", `/api/pipelines/${id}`, { config });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pipelines"] });
      setIsEditMode(false);
      toast({
        title: "Success",
        description: "Pipeline updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update pipeline",
        variant: "destructive",
      });
    },
  });

  // Run pipeline mutation with file upload
  const runPipelineMutation = useMutation({
    mutationFn: async ({ pipelineId, file, loadMode }: { pipelineId: string; file: File; loadMode?: "APPEND" | "REPLACE" }) => {
      const formData = new FormData();
      formData.append('csvFile', file);
      if (loadMode) {
        formData.append('loadMode', loadMode);
      }
      
      const response = await fetch(`/api/pipelines/${pipelineId}/execute`, {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const error = await response.json();
        // Preserve all error details for better user feedback
        const enhancedError = new Error(error.message || 'Failed to execute pipeline');
        (enhancedError as any).details = error.details || error.error;
        throw enhancedError;
      }
      
      return response.json();
    },
    onSuccess: (result) => {
      // Check if pipeline execution actually succeeded
      if (result.status === 'FAILED') {
        toast({
          title: "Pipeline Failed",
          description: result.errorMessage || "Pipeline execution failed. Check logs for details.",
          variant: "destructive",
        });
      } else if (result.status === 'SUCCESS') {
        const successMsg = result.recordsFailed > 0 
          ? `Pipeline completed with ${result.recordsSucceeded || result.recordsSuccess || 0} successful and ${result.recordsFailed} failed records`
          : `Pipeline executed successfully! Processed ${result.recordsProcessed} records`;
        
        toast({
          title: "Pipeline Executed",
          description: successMsg,
          variant: result.recordsFailed > 0 ? "default" : "default",
        });
      } else {
        toast({
          title: "Pipeline Started",
          description: "Pipeline execution started successfully",
        });
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/pipeline-runs", selectedPipeline?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/pipeline-runs"] });
    },
    onError: (error: any) => {
      // Display detailed error information from backend
      const errorMsg = error.details 
        ? `${error.message}: ${error.details}` 
        : error.message || "Failed to execute pipeline";
      
      toast({
        title: "Pipeline Execution Failed",
        description: errorMsg,
        variant: "destructive",
      });
    },
  });

  // Delete pipeline mutation
  const deleteMutation = useMutation({
    mutationFn: async (pipelineId: string) => {
      return await apiRequest("DELETE", `/api/pipelines/${pipelineId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pipelines"] });
      if (selectedPipeline && selectedPipeline.id === selectedPipeline.id) {
        setSelectedPipeline(null);
      }
      toast({
        title: "Success",
        description: "Pipeline deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete pipeline",
        variant: "destructive",
      });
    },
  });

  // Toggle pipeline active status mutation
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return await apiRequest("PUT", `/api/pipelines/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pipelines"] });
      toast({
        title: "Success",
        description: "Pipeline status updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update pipeline status",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      name: "",
      description: "",
      businessObjective: "",
      schedule: "",
      owner: "",
      sourceType: "",
      targetDomain: "",
      selectedQualityRuleIds: [],
      selectedMatchRuleIds: [],
      selectedSurvivorshipRuleIds: [],
      config: {
        nodes: [],
        connections: [],
        settings: {}
      }
    });
  };

  const handleCreateFromTemplate = (blueprint: DataPipeline) => {
    const config = blueprint.config as any;
    setFormData({
      name: `${blueprint.name} - Copy`,
      description: blueprint.description || "",
      businessObjective: blueprint.businessObjective || "",
      schedule: blueprint.schedule || "",
      owner: "",
      config: config,
      sourceType: config?.settings?.sourceType || "",
      targetDomain: config?.settings?.targetDomain || "",
      selectedQualityRuleIds: config?.settings?.qualityRuleIds || [],
      selectedMatchRuleIds: config?.settings?.matchRuleIds || [],
      selectedSurvivorshipRuleIds: config?.settings?.survivorshipRuleIds || []
    });
    setIsCreateDialogOpen(true);
  };

  const handleCreateNew = () => {
    resetForm();
    setIsCreateDialogOpen(true);
  };

  const handleEditPipeline = (pipeline: DataPipeline) => {
    const config = pipeline.config as any;
    setFormData({
      name: pipeline.name,
      description: pipeline.description || "",
      businessObjective: pipeline.businessObjective || "",
      schedule: pipeline.schedule || "",
      owner: pipeline.owner || "",
      config: config,
      sourceType: config?.settings?.sourceType || "",
      targetDomain: config?.settings?.targetDomain || "",
      selectedQualityRuleIds: config?.settings?.qualityRuleIds || [],
      selectedMatchRuleIds: config?.settings?.matchRuleIds || [],
      selectedSurvivorshipRuleIds: config?.settings?.survivorshipRuleIds || []
    });
    setSelectedPipeline(pipeline);
    setIsEditMode(true);
    setCurrentTab("builder"); // Switch to Flow Builder tab
  };

  const handleRunPipeline = (pipeline: DataPipeline) => {
    // Show the run form with file upload and mode selection
    setRunPipelineForm({ pipelineId: pipeline.id, pipelineName: pipeline.name });
    setLoadMode("APPEND"); // Reset to default
    setSelectedFile(null); // Reset file
  };
  
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    
    if (file) {
      // Validate file type
      if (!file.name.endsWith('.csv')) {
        toast({
          title: "Invalid File Type",
          description: "Please select a CSV file",
          variant: "destructive",
        });
        return;
      }
      
      setSelectedFile(file);
    }
  };
  
  const handleConfirmRun = () => {
    if (runPipelineForm && selectedFile) {
      runPipelineMutation.mutate({ 
        pipelineId: runPipelineForm.pipelineId, 
        file: selectedFile,
        loadMode 
      });
      setRunPipelineForm(null);
      setSelectedFile(null);
    }
  };
  
  const handleCancelRun = () => {
    setRunPipelineForm(null);
    setSelectedFile(null);
    setLoadMode("APPEND");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'SUCCESS': return 'text-green-600';
      case 'FAILED': return 'text-red-600';
      case 'RUNNING': return 'text-blue-600';
      default: return 'text-gray-600';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'SUCCESS': return <CheckCircle className="h-4 w-4" />;
      case 'FAILED': return <XCircle className="h-4 w-4" />;
      case 'RUNNING': return <Clock className="h-4 w-4 animate-spin" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  return (
    <MainLayout>
      <Tabs value={currentTab} onValueChange={setCurrentTab} className="h-full">
        <TabsList className="mb-4">
          <TabsTrigger value="library" data-testid="tab-library">
            <Workflow className="h-4 w-4 mr-2" />
            Pipeline Library
          </TabsTrigger>
          <TabsTrigger value="builder" data-testid="tab-builder">
            <Edit className="h-4 w-4 mr-2" />
            Flow Builder
          </TabsTrigger>
          <TabsTrigger value="runs" data-testid="tab-runs">
            <History className="h-4 w-4 mr-2" />
            Recent Runs
          </TabsTrigger>
        </TabsList>

        {/* TAB 1 - Pipeline Library */}
        <TabsContent value="library" className="mt-0">
          {/* Search Bar */}
          <div className="mb-4">
            <Input
              type="text"
              placeholder="Search pipelines by name or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="max-w-md"
              data-testid="input-pipeline-search"
            />
          </div>
          
          <div className="grid grid-cols-2 gap-6">
            {/* Starter Templates */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-blue-600" />
                  Starter Templates
                </CardTitle>
                <CardDescription>
                  Ready-to-use pipeline blueprints
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[600px]">
                  <div className="px-4 pb-4 space-y-2">
                    {isLoading ? (
                      <div className="text-sm text-gray-500">Loading templates...</div>
                    ) : blueprints.length === 0 ? (
                      <div className="text-sm text-gray-500">No templates available</div>
                    ) : (
                      blueprints.map((blueprint) => (
                        <button
                          key={blueprint.id}
                          data-testid={`blueprint-${blueprint.id}`}
                          onClick={() => {
                            setSelectedPipeline(blueprint);
                            setIsEditMode(true);
                            setCurrentTab("builder");
                          }}
                          className={`w-full text-left p-3 rounded-lg border transition-all ${
                            selectedPipeline?.id === blueprint.id && !isEditMode
                              ? 'border-blue-600 bg-blue-50'
                              : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                          }`}
                        >
                          <div className="font-medium text-sm">{blueprint.name}</div>
                          <div className="text-xs text-gray-600 mt-1 line-clamp-2">
                            {blueprint.businessObjective || blueprint.description}
                          </div>
                          <Badge variant="outline" className="mt-2 text-xs">
                            Template
                          </Badge>
                        </button>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            {/* My Pipelines - Table View */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Workflow className="h-5 w-5 text-green-600" />
                    My Pipelines
                  </CardTitle>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={handleCreateNew}
                    data-testid="button-create-pipeline"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    New
                  </Button>
                </div>
                <CardDescription>
                  Your active data pipelines
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[600px]">
                  <div className="min-w-full">
                    {userPipelines.length === 0 ? (
                      <div className="text-sm text-gray-500 text-center py-8 px-4">
                        No pipelines yet. Start by selecting a template.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-gray-50 dark:bg-gray-700">
                            <TableHead className="min-w-[180px]">
                              <div className="space-y-1">
                                <div className="font-semibold text-xs">Pipeline Name</div>
                                <Input
                                  placeholder="Filter..."
                                  value={columnFilters.name || ''}
                                  onChange={(e) => setColumnFilters(prev => ({ ...prev, name: e.target.value }))}
                                  className="h-7 text-xs"
                                  data-testid="filter-name"
                                />
                              </div>
                            </TableHead>
                            <TableHead className="min-w-[120px]">
                              <div className="space-y-1">
                                <div className="font-semibold text-xs">Source Type</div>
                                <Input
                                  placeholder="Filter..."
                                  value={columnFilters.sourceType || ''}
                                  onChange={(e) => setColumnFilters(prev => ({ ...prev, sourceType: e.target.value }))}
                                  className="h-7 text-xs"
                                  data-testid="filter-sourceType"
                                />
                              </div>
                            </TableHead>
                            <TableHead className="min-w-[140px]">
                              <div className="space-y-1">
                                <div className="font-semibold text-xs">Target Entity</div>
                                <Input
                                  placeholder="Filter..."
                                  value={columnFilters.targetEntity || ''}
                                  onChange={(e) => setColumnFilters(prev => ({ ...prev, targetEntity: e.target.value }))}
                                  className="h-7 text-xs"
                                  data-testid="filter-targetEntity"
                                />
                              </div>
                            </TableHead>
                            <TableHead className="min-w-[120px]">
                              <div className="space-y-1">
                                <div className="font-semibold text-xs">Schedule</div>
                                <Input
                                  placeholder="Filter..."
                                  value={columnFilters.schedule || ''}
                                  onChange={(e) => setColumnFilters(prev => ({ ...prev, schedule: e.target.value }))}
                                  className="h-7 text-xs"
                                  data-testid="filter-schedule"
                                />
                              </div>
                            </TableHead>
                            <TableHead className="min-w-[140px]">
                              <div className="space-y-1">
                                <div className="font-semibold text-xs">Last Run</div>
                                <Input
                                  placeholder="Filter..."
                                  value={columnFilters.lastRun || ''}
                                  onChange={(e) => setColumnFilters(prev => ({ ...prev, lastRun: e.target.value }))}
                                  className="h-7 text-xs"
                                  data-testid="filter-lastRun"
                                />
                              </div>
                            </TableHead>
                            <TableHead className="min-w-[100px]">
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
                            <TableHead className="w-32">
                              <div className="font-semibold">Actions</div>
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {userPipelines.map((pipeline) => (
                            <TableRow 
                              key={pipeline.id}
                              className={`hover:bg-gray-50 dark:hover:bg-gray-700 ${
                                selectedPipeline?.id === pipeline.id && !isEditMode
                                  ? 'bg-green-50 dark:bg-green-900'
                                  : ''
                              }`}
                              data-testid={`row-pipeline-${pipeline.id}`}
                            >
                              <TableCell className="font-medium">
                                <button
                                  data-testid={`pipeline-${pipeline.id}`}
                                  onClick={() => {
                                    setSelectedPipeline(pipeline);
                                    setIsEditMode(true);
                                    setCurrentTab("builder");
                                  }}
                                  className="text-left hover:underline"
                                >
                                  <div className="text-sm">{pipeline.name}</div>
                                  {pipeline.owner && (
                                    <div className="text-xs text-gray-500 mt-1">
                                      Owner: {pipeline.owner}
                                    </div>
                                  )}
                                </button>
                              </TableCell>
                              <TableCell>
                                <span className="text-sm" data-testid={`sourceType-${pipeline.id}`}>
                                  {getSourceType(pipeline)}
                                </span>
                              </TableCell>
                              <TableCell>
                                <span className="text-sm" data-testid={`targetEntity-${pipeline.id}`}>
                                  {getTargetEntityName(pipeline)}
                                </span>
                              </TableCell>
                              <TableCell>
                                <span className="text-sm" data-testid={`schedule-${pipeline.id}`}>
                                  {getScheduleDisplay(pipeline.schedule)}
                                </span>
                              </TableCell>
                              <TableCell>
                                <span className="text-sm" data-testid={`lastRun-${pipeline.id}`}>
                                  {getLastRunDisplay(pipeline.lastRun)}
                                </span>
                              </TableCell>
                              <TableCell>
                                {getStatusBadge(pipeline)}
                              </TableCell>
                              <TableCell>
                                <div className="flex gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedPipeline(pipeline);
                                      setIsEditMode(true);
                                      setCurrentTab("builder");
                                    }}
                                    data-testid={`button-view-${pipeline.id}`}
                                    title="View pipeline details"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEditPipeline(pipeline);
                                    }}
                                    data-testid={`button-edit-${pipeline.id}`}
                                    title="Edit pipeline"
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (confirm(`Are you sure you want to delete "${pipeline.name}"?`)) {
                                        deleteMutation.mutate(pipeline.id);
                                      }
                                    }}
                                    data-testid={`button-delete-${pipeline.id}`}
                                    title="Delete pipeline"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Selected Pipeline Details (in library tab) */}
          {selectedPipeline && (
            <Card className="mt-6">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-2xl">{selectedPipeline.name}</CardTitle>
                    <CardDescription className="mt-2 text-base">
                      {selectedPipeline.businessObjective || selectedPipeline.description}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedPipeline.isBlueprint ? (
                      <Badge variant="outline" className="text-blue-600 border-blue-600">
                        Template
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-green-600 border-green-600">
                        Active Pipeline
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <Separator />
              <CardContent className="pt-6 space-y-6">
                
                {/* What This Pipeline Does */}
                <div>
                  <h3 className="font-semibold text-lg mb-3">What This Pipeline Does</h3>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <p className="text-sm text-gray-700 leading-relaxed">
                      {selectedPipeline.businessObjective || selectedPipeline.description}
                    </p>
                  </div>
                </div>

                {/* Additional Information */}
                <div>
                  <h3 className="font-semibold text-lg mb-3">Additional Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-50 rounded-lg p-4">
                      <div className="text-sm text-gray-600 mb-1">Pipeline ID</div>
                      <div className="font-mono text-xs flex items-center gap-2">
                        <span className="truncate">{selectedPipeline.id}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0"
                          onClick={() => {
                            navigator.clipboard.writeText(selectedPipeline.id);
                            toast({
                              title: "Copied!",
                              description: "Pipeline ID copied to clipboard",
                            });
                          }}
                          data-testid="button-copy-pipeline-id"
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <div className="text-sm text-gray-600 mb-1">Schedule</div>
                      <div className="font-medium flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-gray-600" />
                        {selectedPipeline.schedule || "Manual trigger only"}
                      </div>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <div className="text-sm text-gray-600 mb-1">Status</div>
                      <div className="font-medium">
                        {selectedPipeline.isActive ? (
                          <Badge variant="default" className="bg-green-600">Active</Badge>
                        ) : (
                          <Badge variant="secondary">Inactive</Badge>
                        )}
                      </div>
                    </div>
                    {selectedPipeline.owner && (
                      <div className="bg-gray-50 rounded-lg p-4">
                        <div className="text-sm text-gray-600 mb-1">Owner</div>
                        <div className="font-medium">{selectedPipeline.owner}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                {selectedPipeline.isBlueprint ? (
                  <div className="bg-gradient-to-r from-blue-50 to-blue-100 border border-blue-200 rounded-lg p-6 text-center">
                    <h4 className="font-semibold text-lg mb-2">Ready to Use This Template?</h4>
                    <p className="text-sm text-gray-700 mb-4">
                      Create your own pipeline based on this proven template
                    </p>
                    <Button 
                      className="bg-blue-600 hover:bg-blue-700"
                      onClick={() => handleCreateFromTemplate(selectedPipeline)}
                      data-testid="button-use-template"
                    >
                      <Copy className="h-4 w-4 mr-2" />
                      Create Pipeline from Template
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <Button 
                      className="flex-1"
                      onClick={() => handleRunPipeline(selectedPipeline)}
                      disabled={runPipelineMutation.isPending}
                      data-testid="button-run-pipeline"
                    >
                      <Play className="h-4 w-4 mr-2" />
                      {runPipelineMutation.isPending ? "Starting..." : "Run Now"}
                    </Button>
                    <Button 
                      variant="outline"
                      className="flex-1"
                      onClick={() => handleEditPipeline(selectedPipeline)}
                      data-testid="button-edit-pipeline"
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Edit Pipeline
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 2 - Flow Builder */}
        <TabsContent value="builder" className="mt-0">
          {isEditMode && selectedPipeline ? (
            <Card className="h-[calc(100vh-200px)]">
              <CardHeader>
                <CardTitle>Edit Pipeline: {selectedPipeline.name}</CardTitle>
                <CardDescription>Modify the pipeline setup and flow</CardDescription>
              </CardHeader>
              <Separator />
              <CardContent className="pt-6">
                <PipelineDesigner
                  pipeline={selectedPipeline}
                  onSave={(config) => {
                    if (selectedPipeline) {
                      updateMutation.mutate({
                        id: selectedPipeline.id,
                        config: config
                      });
                    }
                  }}
                />
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full flex items-center justify-center">
              <CardContent className="text-center py-16">
                <Edit className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-600 mb-2">
                  No Pipeline in Edit Mode
                </h3>
                <p className="text-gray-500 max-w-md">
                  Select a pipeline from the library and click "Edit Pipeline" to modify its flow
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3 - Recent Runs */}
        <TabsContent value="runs" className="mt-0">
          <Card className="h-[calc(100vh-200px)]">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <History className="h-5 w-5 text-purple-600" />
                Recent Runs
              </CardTitle>
              <CardDescription>
                Recent pipeline executions
              </CardDescription>
            </CardHeader>
            <Separator />
            <CardContent className="p-0">
              <ScrollArea className="h-[calc(100vh-300px)]">
                <div className="px-4 py-4 space-y-3">
                  {!allRecentRuns || allRecentRuns.length === 0 ? (
                    <div className="text-sm text-gray-500 py-8 text-center">
                      No pipeline runs yet
                    </div>
                  ) : (
                    allRecentRuns
                      .sort((a, b) => new Date(b.startTime!).getTime() - new Date(a.startTime!).getTime())
                      .slice(0, 20)
                      .map((run) => {
                        const pipeline = allPipelines?.find(p => p.id === run.pipelineId);
                        return (
                          <div 
                            key={run.id} 
                            data-testid={`run-${run.id}`}
                            className="p-4 bg-gray-50 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-3">
                                <div className={`flex items-center gap-2 font-medium ${getStatusColor(run.status)}`}>
                                  {getStatusIcon(run.status)}
                                  {run.status}
                                </div>
                                <span className="text-sm font-medium text-gray-700">
                                  {pipeline?.name || 'Unknown Pipeline'}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="text-sm text-gray-500">
                                  {run.startTime && format(new Date(run.startTime), 'MMM d, h:mm a')}
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setViewLogsDialog(run)}
                                  data-testid={`button-view-logs-${run.id}`}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create Pipeline Wizard Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Pipeline</DialogTitle>
            <DialogDescription>
              Follow the guided steps to set up your data pipeline
            </DialogDescription>
          </DialogHeader>
          <PipelineWizard
            initialData={formData}
            onSubmit={(data) => createMutation.mutate(data)}
            onCancel={() => setIsCreateDialogOpen(false)}
            isLoading={createMutation.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* View Logs Dialog */}
      <Dialog open={!!viewLogsDialog} onOpenChange={() => setViewLogsDialog(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Pipeline Execution Logs</DialogTitle>
            <DialogDescription>
              {viewLogsDialog && (
                <>
                  {allPipelines?.find(p => p.id === viewLogsDialog.pipelineId)?.name || 'Unknown Pipeline'} - 
                  {viewLogsDialog.startTime && format(new Date(viewLogsDialog.startTime), 'MMM d, yyyy h:mm a')}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-[60vh] w-full rounded-md border p-4 bg-gray-50">
            <pre className="text-xs font-mono whitespace-pre-wrap">
              {viewLogsDialog?.logs || 'No logs available'}
            </pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Run Pipeline Form - File Upload and Mode Selection */}
      <Dialog open={!!runPipelineForm} onOpenChange={() => handleCancelRun()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Play className="h-5 w-5 text-primary" />
              Run Pipeline: {runPipelineForm?.pipelineName}
            </DialogTitle>
            <DialogDescription>
              Upload a CSV file and choose how to handle existing data
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* File Upload */}
            <div className="space-y-2">
              <Label htmlFor="csv-file-input">1. Select CSV File</Label>
              <Input
                id="csv-file-input"
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                data-testid="input-pipeline-csv-file"
              />
              {selectedFile && (
                <p className="text-sm text-green-600 dark:text-green-400">
                  ✓ Selected: {selectedFile.name}
                </p>
              )}
            </div>

            {/* Load Mode Selection */}
            <div className="space-y-3">
              <Label>2. Choose Load Mode</Label>
              <RadioGroup value={loadMode} onValueChange={(value: "APPEND" | "REPLACE") => setLoadMode(value)}>
                <div className="space-y-3">
                  <div 
                    className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/30 cursor-pointer transition-colors" 
                    onClick={() => setLoadMode("APPEND")}
                  >
                    <RadioGroupItem value="APPEND" id="append-mode" data-testid="radio-append-designer" />
                    <div className="flex-1">
                      <Label htmlFor="append-mode" className="cursor-pointer font-medium">
                        Append - Add to Existing Data (Default)
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        New records added to existing data. Safe for production.
                      </p>
                      <Badge variant="secondary" className="mt-2 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100">
                        Production Safe
                      </Badge>
                    </div>
                  </div>
                  
                  <div 
                    className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/30 cursor-pointer transition-colors" 
                    onClick={() => setLoadMode("REPLACE")}
                  >
                    <RadioGroupItem value="REPLACE" id="replace-mode" data-testid="radio-replace-designer" />
                    <div className="flex-1">
                      <Label htmlFor="replace-mode" className="cursor-pointer font-medium">
                        Replace - Delete Existing Data
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        All existing records deleted first. Cannot be undone.
                      </p>
                      <Badge variant="destructive" className="mt-2">
                        Destructive
                      </Badge>
                    </div>
                  </div>
                </div>
              </RadioGroup>
            </div>
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={handleCancelRun}
              data-testid="button-cancel-run"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleConfirmRun}
              disabled={!selectedFile || runPipelineMutation.isPending}
              data-testid="button-confirm-run"
            >
              {runPipelineMutation.isPending ? "Running..." : "Run Pipeline"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}

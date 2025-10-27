import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataDomain, QualityRule, SurvivorshipRule } from "@shared/schema";
import { PlayCircle, Database, CheckCircle2, Shield, Sparkles, Lightbulb, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function PipelineWizard() {
  const [selectedPipeline, setSelectedPipeline] = useState<string>("");
  const [selectedDomain, setSelectedDomain] = useState<string>("");
  const [selectedQualityRules, setSelectedQualityRules] = useState<string[]>([]);
  const [selectedSurvivorshipRules, setSelectedSurvivorshipRules] = useState<string[]>([]);
  const [loadMode, setLoadMode] = useState<"APPEND" | "REPLACE">("APPEND");
  const { toast } = useToast();

  const { data: pipelines = [], isLoading: isLoadingPipelines } = useQuery<any[]>({
    queryKey: ["/api/pipelines"],
  });

  const { data: domains = [], isLoading: isLoadingDomains } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  const { data: qualityRules = [], isLoading: isLoadingQuality } = useQuery<QualityRule[]>({
    queryKey: ["/api/quality-rules"],
  });

  const { data: survivorshipRules = [], isLoading: isLoadingSurvivorship } = useQuery<SurvivorshipRule[]>({
    queryKey: ["/api/survivorship-rules"],
  });

  // Get blueprint templates only
  const blueprintTemplates = pipelines.filter(p => p.isBlueprint);

  const runPipelineMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPipeline) {
        throw new Error("Please select a pipeline template");
      }
      if (!selectedDomain) {
        throw new Error("Please select a domain");
      }

      // Create pipeline configuration
      const pipelineConfig = {
        pipelineId: selectedPipeline,
        domainId: selectedDomain,
        qualityRuleIds: selectedQualityRules,
        survivorshipRuleIds: selectedSurvivorshipRules,
        loadMode: loadMode,
        name: `${selectedPipelineData?.name || 'Pipeline'} - ${domains.find(d => d.id === selectedDomain)?.name || 'Unknown'} - ${new Date().toLocaleDateString()}`,
        description: `Running ${selectedPipelineData?.name || 'pipeline'} for ${domains.find(d => d.id === selectedDomain)?.name || 'Unknown'} domain`,
      };

      // Execute pipeline
      return await apiRequest("POST", "/api/pipelines/execute", pipelineConfig);
    },
    onSuccess: () => {
      toast({
        title: "Pipeline Started",
        description: "Your pipeline is now running. Check Job Monitoring to see the progress.",
      });
      
      // Reset form
      setSelectedPipeline("");
      setSelectedDomain("");
      setSelectedQualityRules([]);
      setSelectedSurvivorshipRules([]);
      setLoadMode("APPEND");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleQualityRuleToggle = (ruleId: string) => {
    setSelectedQualityRules(prev =>
      prev.includes(ruleId)
        ? prev.filter(id => id !== ruleId)
        : [...prev, ruleId]
    );
  };

  const handleSurvivorshipRuleToggle = (ruleId: string) => {
    setSelectedSurvivorshipRules(prev =>
      prev.includes(ruleId)
        ? prev.filter(id => id !== ruleId)
        : [...prev, ruleId]
    );
  };

  const handleRunPipeline = () => {
    runPipelineMutation.mutate();
  };

  const isLoading = isLoadingPipelines || isLoadingDomains || isLoadingQuality || isLoadingSurvivorship;
  const canRun = selectedPipeline && selectedDomain && !runPipelineMutation.isPending;
  
  const selectedPipelineData = pipelines.find(p => p.id === selectedPipeline);
  
  // Filter rules by selected domain - only show rules for the selected entity
  const filteredQualityRules = selectedDomain 
    ? qualityRules.filter(rule => rule.entityId === selectedDomain)
    : [];
  
  const filteredSurvivorshipRules = selectedDomain
    ? survivorshipRules.filter(rule => rule.entityId === selectedDomain)
    : [];

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading wizard...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="text-3xl font-bold text-foreground flex items-center gap-2" data-testid="text-pipeline-wizard-title">
            <Sparkles className="h-8 w-8 text-primary" />
            Run Pipeline
          </h2>
          <p className="text-muted-foreground mt-1">
            Choose a pipeline template, select a domain, pick quality and survivorship rules, then run
          </p>
        </div>

        {/* Wizard Form */}
        <div className="grid gap-6 max-w-4xl">
          {/* Step 0: Select Pipeline Template */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lightbulb className="h-5 w-5 text-purple-600" />
                Step 1: Select Pipeline Template
              </CardTitle>
              <CardDescription>
                Choose what type of data processing you want to run
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label>Pipeline Template</Label>
                <Select value={selectedPipeline} onValueChange={setSelectedPipeline}>
                  <SelectTrigger data-testid="select-pipeline">
                    <SelectValue placeholder="Select a pipeline template..." />
                  </SelectTrigger>
                  <SelectContent>
                    {blueprintTemplates.length === 0 ? (
                      <SelectItem value="none" disabled>No templates available</SelectItem>
                    ) : (
                      blueprintTemplates.map((pipeline) => (
                        <SelectItem key={pipeline.id} value={pipeline.id}>
                          {pipeline.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {selectedPipelineData && (
                  <div className="mt-3 p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
                    <div className="flex items-start gap-2">
                      <Badge variant="outline" className="mt-0.5">Template</Badge>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-purple-900 dark:text-purple-100">
                          {selectedPipelineData.businessObjective || selectedPipelineData.description}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Select Domain */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-blue-600" />
                Step 2: Select Data Domain
              </CardTitle>
              <CardDescription>
                Choose the domain you want to process
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label>Domain</Label>
                <Select value={selectedDomain} onValueChange={(value) => {
                  setSelectedDomain(value);
                  // Clear selected rules when domain changes
                  setSelectedQualityRules([]);
                  setSelectedSurvivorshipRules([]);
                }}>
                  <SelectTrigger data-testid="select-domain">
                    <SelectValue placeholder="Select a domain..." />
                  </SelectTrigger>
                  <SelectContent>
                    {domains.map((domain) => (
                      <SelectItem key={domain.id} value={domain.id}>
                        {domain.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedDomain && (
                  <p className="text-sm text-muted-foreground mt-2">
                    {domains.find(d => d.id === selectedDomain)?.description}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Step 2.5: Select Load Mode */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5 text-orange-600" />
                Step 2.5: Choose Data Load Mode
              </CardTitle>
              <CardDescription>
                Select how to handle existing data when running this pipeline
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RadioGroup value={loadMode} onValueChange={(value: "APPEND" | "REPLACE") => setLoadMode(value)}>
                <div className="space-y-4">
                  <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/30 cursor-pointer" onClick={() => setLoadMode("APPEND")}>
                    <RadioGroupItem value="APPEND" id="append" data-testid="radio-append" />
                    <div className="flex-1">
                      <Label htmlFor="append" className="cursor-pointer font-medium text-base">
                        Append - Add to Existing Data (Recommended)
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        New records will be added to existing data. Deduplication will find duplicates across all records (old and new). 
                        This is the safest option for incremental data loading.
                      </p>
                      <Badge variant="secondary" className="mt-2">Production Safe</Badge>
                    </div>
                  </div>
                  
                  <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/30 cursor-pointer" onClick={() => setLoadMode("REPLACE")}>
                    <RadioGroupItem value="REPLACE" id="replace" data-testid="radio-replace" />
                    <div className="flex-1">
                      <Label htmlFor="replace" className="cursor-pointer font-medium text-base">
                        Replace - Delete Existing Data
                      </Label>
                      <p className="text-sm text-muted-foreground mt-1">
                        All existing records for this domain will be deleted before importing new data. 
                        Use with caution - this action cannot be undone.
                      </p>
                      <Badge variant="destructive" className="mt-2">Destructive</Badge>
                    </div>
                  </div>
                </div>
              </RadioGroup>
            </CardContent>
          </Card>

          {/* Step 3: Select Quality Rules */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Step 3: Select Quality Rules (Optional)
              </CardTitle>
              <CardDescription>
                Choose which data quality checks to apply
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!selectedDomain ? (
                <p className="text-sm text-muted-foreground">Select a domain first to see available quality rules.</p>
              ) : filteredQualityRules.length === 0 ? (
                <p className="text-sm text-muted-foreground">No quality rules available for this domain. Create some in the Data Quality Rules page.</p>
              ) : (
                <div className="space-y-3">
                  {filteredQualityRules.map((rule) => (
                    <div key={rule.id} className="flex items-start space-x-3 p-3 border rounded-lg hover:bg-muted/30">
                      <Checkbox
                        id={`quality-${rule.id}`}
                        checked={selectedQualityRules.includes(rule.id)}
                        onCheckedChange={() => handleQualityRuleToggle(rule.id)}
                        data-testid={`checkbox-quality-${rule.id}`}
                      />
                      <div className="flex-1">
                        <Label htmlFor={`quality-${rule.id}`} className="cursor-pointer font-medium">
                          {rule.name}
                        </Label>
                        {rule.description && (
                          <p className="text-sm text-muted-foreground mt-1">{rule.description}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {selectedQualityRules.length > 0 && (
                    <p className="text-sm text-primary font-medium">
                      {selectedQualityRules.length} rule{selectedQualityRules.length > 1 ? 's' : ''} selected
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Step 4: Select Survivorship Rules */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-purple-600" />
                Step 4: Select Survivorship Rules (Optional)
              </CardTitle>
              <CardDescription>
                Choose which merge rules to apply for duplicate records
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!selectedDomain ? (
                <p className="text-sm text-muted-foreground">Select a domain first to see available survivorship rules.</p>
              ) : filteredSurvivorshipRules.length === 0 ? (
                <p className="text-sm text-muted-foreground">No survivorship rules available for this domain. Create some in the Survivorship Rules page.</p>
              ) : (
                <div className="space-y-3">
                  {filteredSurvivorshipRules.map((rule) => (
                    <div key={rule.id} className="flex items-start space-x-3 p-3 border rounded-lg hover:bg-muted/30">
                      <Checkbox
                        id={`survivorship-${rule.id}`}
                        checked={selectedSurvivorshipRules.includes(rule.id)}
                        onCheckedChange={() => handleSurvivorshipRuleToggle(rule.id)}
                        data-testid={`checkbox-survivorship-${rule.id}`}
                      />
                      <div className="flex-1">
                        <Label htmlFor={`survivorship-${rule.id}`} className="cursor-pointer font-medium">
                          {rule.name}
                        </Label>
                        {rule.description && (
                          <p className="text-sm text-muted-foreground mt-1">{rule.description}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {selectedSurvivorshipRules.length > 0 && (
                    <p className="text-sm text-primary font-medium">
                      {selectedSurvivorshipRules.length} rule{selectedSurvivorshipRules.length > 1 ? 's' : ''} selected
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Run Button */}
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold">Ready to Run?</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    {selectedDomain 
                      ? `Pipeline will process ${domains.find(d => d.id === selectedDomain)?.name} domain`
                      : 'Select a domain to continue'
                    }
                  </p>
                </div>
                <Button
                  size="lg"
                  onClick={handleRunPipeline}
                  disabled={!canRun}
                  data-testid="button-run-pipeline"
                  className="gap-2"
                >
                  <PlayCircle className="h-5 w-5" />
                  {runPipelineMutation.isPending ? 'Running...' : 'Run Pipeline'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}

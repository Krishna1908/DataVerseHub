import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { Stepper } from "@/components/ui/stepper";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, ArrowRight, Check, AlertCircle } from "lucide-react";
import type { QualityRule, MatchRule, SurvivorshipRule } from "@shared/schema";

const steps = [
  { id: "define", label: "Define", description: "Basic information" },
  { id: "data", label: "Select Data", description: "Choose data source" },
  { id: "configure", label: "Configure", description: "Set up rules" },
  { id: "schedule", label: "Schedule", description: "Set timing" },
  { id: "review", label: "Review", description: "Activate pipeline" },
];

// Form schema for all steps with business-friendly validation
const wizardSchema = z.object({
  // Step 1: Define
  name: z.string()
    .min(3, "Please provide a meaningful pipeline name (at least 3 characters)")
    .max(100, "Pipeline name is too long (maximum 100 characters)")
    .regex(/^[a-zA-Z0-9\s\-_]+$/, "Pipeline name can only contain letters, numbers, spaces, hyphens, and underscores"),
  
  description: z.string()
    .min(10, "Please provide a clear description of what this pipeline does (at least 10 characters)")
    .max(500, "Description is too long (maximum 500 characters)"),
  
  isBlueprint: z.boolean()
    .optional()
    .default(false),
  
  // Step 2: Select Data
  sourceType: z.string()
    .min(1, "Please select where your data comes from"),
  
  targetDomain: z.string()
    .min(1, "Please select which domain will receive this data"),
  
  // Step 3: Configure
  selectedQualityRuleIds: z.array(z.string())
    .optional()
    .default([]),
  
  selectedMatchRuleIds: z.array(z.string())
    .min(1, "Please select at least one deduplication rule to apply"),
  
  selectedSurvivorshipRuleIds: z.array(z.string())
    .optional()
    .default([]),
  
  // Step 4: Schedule
  schedule: z.string()
    .max(200, "Schedule description is too long (maximum 200 characters)")
    .optional(),
  
  owner: z.string()
    .max(100, "Owner name is too long (maximum 100 characters)")
    .optional(),
  
  // Pipeline config
  config: z.any().optional(),
});

type WizardFormData = z.infer<typeof wizardSchema>;

interface PipelineWizardProps {
  initialData?: Partial<WizardFormData>;
  onSubmit: (data: WizardFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function PipelineWizard({ initialData, onSubmit, onCancel, isLoading }: PipelineWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const form = useForm<WizardFormData>({
    resolver: zodResolver(wizardSchema),
    defaultValues: {
      name: initialData?.name || "",
      description: initialData?.description || "",
      isBlueprint: initialData?.isBlueprint || false,
      sourceType: initialData?.sourceType || "",
      targetDomain: initialData?.targetDomain || "",
      selectedQualityRuleIds: initialData?.selectedQualityRuleIds || [],
      selectedMatchRuleIds: initialData?.selectedMatchRuleIds || [],
      selectedSurvivorshipRuleIds: initialData?.selectedSurvivorshipRuleIds || [],
      schedule: initialData?.schedule || "",
      owner: initialData?.owner || "",
      config: initialData?.config || {},
    },
  });

  // Fetch available quality rules
  const { data: qualityRules = [], isLoading: isLoadingQualityRules } = useQuery<QualityRule[]>({
    queryKey: ["/api/quality-rules"],
  });

  // Fetch available match rules for deduplication
  const { data: matchRules = [], isLoading: isLoadingMatchRules } = useQuery<MatchRule[]>({
    queryKey: ["/api/match-rules"],
  });

  // Fetch available survivorship rules
  const { data: survivorshipRules = [], isLoading: isLoadingSurvivorshipRules } = useQuery<SurvivorshipRule[]>({
    queryKey: ["/api/survivorship-rules"],
  });

  // Fetch available domains
  const { data: domains = [], isLoading: isLoadingDomains } = useQuery<any[]>({
    queryKey: ["/api/domains"],
  });

  // Fetch entities for filtering rules by domain
  const { data: entities = [] } = useQuery<any[]>({
    queryKey: ["/api/entities"],
  });

  // Get selected domain and filter rules accordingly
  const selectedDomainId = form.watch("targetDomain");
  
  // Get entity IDs for the selected domain
  const selectedDomainEntityIds = entities
    .filter(entity => entity.domainId === selectedDomainId)
    .map(entity => entity.id);

  // Filter rules to only show those for the selected domain's entities
  const filteredQualityRules = selectedDomainId 
    ? qualityRules.filter(rule => selectedDomainEntityIds.includes(rule.entityId))
    : [];
  
  const filteredMatchRules = selectedDomainId
    ? matchRules.filter(rule => selectedDomainEntityIds.includes(rule.entityId))
    : [];
  
  const filteredSurvivorshipRules = selectedDomainId
    ? survivorshipRules.filter(rule => selectedDomainEntityIds.includes(rule.entityId))
    : [];

  const handleNext = async () => {
    const fieldsToValidate = getFieldsForStep(currentStep);
    const isValid = await form.trigger(fieldsToValidate);
    
    if (isValid) {
      if (currentStep < steps.length - 1) {
        setCurrentStep(currentStep + 1);
      }
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleStepClick = (stepIndex: number) => {
    setCurrentStep(stepIndex);
  };

  const getFieldsForStep = (step: number): (keyof WizardFormData)[] => {
    switch (step) {
      case 0: return ["name", "description", "isBlueprint"];
      case 1: return ["sourceType", "targetDomain"];
      case 2: return ["selectedQualityRuleIds", "selectedMatchRuleIds", "selectedSurvivorshipRuleIds"];
      case 3: return ["schedule", "owner"];
      case 4: return [];
      default: return [];
    }
  };

  const onFormSubmit = (data: WizardFormData) => {
    // Resolve entity ID from target domain
    // targetDomain could be either a domain ID or entity ID
    let resolvedEntityId = data.targetDomain;
    
    // Check if it's a domain ID by finding entities in that domain
    const entitiesInDomain = entities.filter(e => e.domainId === data.targetDomain);
    if (entitiesInDomain.length > 0) {
      // It's a domain ID, use the first entity
      resolvedEntityId = entitiesInDomain[0].id;
    }
    
    // Build pipeline config in the format PipelineDesigner expects
    // Create nodes for extract, transform, and load stages with position structure
    const nodes = [
      {
        id: "extract",
        type: "extract",
        label: "Data Source",
        position: { x: 100, y: 150 },
        data: {
          label: `Extract from ${data.sourceType.toUpperCase()}`,
          config: {
            sourceType: data.sourceType
          }
        }
      },
      {
        id: "transform",
        type: "transform",
        label: "Data Quality",
        position: { x: 400, y: 150 },
        data: {
          label: "Quality & Deduplication",
          config: {
            qualityRuleIds: data.selectedQualityRuleIds || [],
            matchRuleIds: data.selectedMatchRuleIds || [],
            survivorshipRuleIds: data.selectedSurvivorshipRuleIds || []
          }
        }
      },
      {
        id: "destination",
        type: "destination",
        label: "Target Entity",
        position: { x: 700, y: 150 },
        data: {
          label: `Load to Entity`,
          config: {
            entityId: resolvedEntityId  // Use resolved entity ID, not domain ID
          }
        }
      }
    ];

    // Create connections between nodes
    const connections = [
      {
        id: "conn-1",
        from: "extract",
        to: "transform",
        label: ""
      },
      {
        id: "conn-2",
        from: "transform",
        to: "destination",
        label: ""
      }
    ];

    // Assemble final config compatible with PipelineDesigner
    const pipelineConfig = {
      nodes,
      connections,
      settings: {
        sourceType: data.sourceType,
        targetDomain: data.targetDomain,
        qualityRuleIds: data.selectedQualityRuleIds,
        matchRuleIds: data.selectedMatchRuleIds,
        survivorshipRuleIds: data.selectedSurvivorshipRuleIds
      }
    };

    onSubmit({
      ...data,
      config: pipelineConfig
    });
  };

  return (
    <div className="space-y-6">
      <Stepper 
        steps={steps} 
        currentStep={currentStep} 
        onStepClick={handleStepClick}
      />

      <Form {...form}>
        <form 
          onSubmit={form.handleSubmit(onFormSubmit)} 
          onKeyDown={(e) => {
            // Always prevent form submission on Enter key - user must click Activate Pipeline button
            if (e.key === 'Enter') {
              e.preventDefault();
            }
          }}
          className="space-y-6"
        >
          {currentStep === 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Define Your Pipeline</CardTitle>
                <CardDescription>Provide basic information about your data pipeline</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Pipeline Name</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="e.g., Customer Data Integration" 
                          {...field} 
                          data-testid="input-pipeline-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Describe what this pipeline does and its business purpose..." 
                          {...field}
                          data-testid="input-pipeline-description"
                          rows={4}
                        />
                      </FormControl>
                      <FormDescription>
                        Explain what this pipeline does and what business goal it supports
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isBlueprint"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="checkbox-save-as-template"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel className="font-medium">
                          Save as Starter Template
                        </FormLabel>
                        <FormDescription>
                          Make this pipeline available as a reusable template for business users. Templates appear in the "Run Pipeline" wizard and can be used to create new pipelines.
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          )}

          {currentStep === 1 && (
            <Card>
              <CardHeader>
                <CardTitle>Select Data Source</CardTitle>
                <CardDescription>Choose where your data comes from and where it goes</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="sourceType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Source Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-source-type">
                            <SelectValue placeholder="Select a data source" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="csv">CSV File</SelectItem>
                          <SelectItem value="json">JSON File</SelectItem>
                          <SelectItem value="api">REST API</SelectItem>
                          <SelectItem value="database">Database</SelectItem>
                          <SelectItem value="s3">Cloud Storage (S3)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="targetDomain"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Target Domain</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-target-domain">
                            <SelectValue placeholder="Select target domain" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {isLoadingDomains ? (
                            <SelectItem value="loading" disabled>Loading domains...</SelectItem>
                          ) : domains.length === 0 ? (
                            <SelectItem value="empty" disabled>No domains available</SelectItem>
                          ) : (
                            domains.map((domain) => (
                              <SelectItem key={domain.id} value={domain.id}>
                                {domain.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Which data domain will receive this data?
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          )}

          {currentStep === 2 && (
            <Card>
              <CardHeader>
                <CardTitle>Configure Data Quality</CardTitle>
                <CardDescription>Select existing rules to apply to this pipeline</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="selectedQualityRuleIds"
                  render={() => (
                    <FormItem>
                      <div className="mb-4">
                        <FormLabel className="text-base">Quality Validation Rules (Optional)</FormLabel>
                        <FormDescription>
                          Choose which quality rules to apply for data validation
                        </FormDescription>
                      </div>
                      {isLoadingQualityRules ? (
                        <div className="text-sm text-muted-foreground">Loading quality rules...</div>
                      ) : !selectedDomainId ? (
                        <div className="flex items-start gap-2 p-4 border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 rounded-lg">
                          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-500 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-100">Select a Target Domain First</p>
                            <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                              Go back to Step 2 and select a target domain to see available quality rules.
                            </p>
                          </div>
                        </div>
                      ) : filteredQualityRules.length === 0 ? (
                        <div className="flex items-start gap-2 p-4 border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 rounded-lg">
                          <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-500 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-amber-900 dark:text-amber-100">No Quality Rules for Selected Domain</p>
                            <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                              Create quality rules for this domain in the <strong>Data Quality</strong> tab first.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filteredQualityRules.map((rule) => (
                            <FormField
                              key={rule.id}
                              control={form.control}
                              name="selectedQualityRuleIds"
                              render={({ field }) => {
                                return (
                                  <FormItem
                                    key={rule.id}
                                    className="flex flex-row items-start space-x-3 space-y-0 p-3 border rounded-lg hover:bg-accent/50 transition-colors"
                                  >
                                    <FormControl>
                                      <Checkbox
                                        checked={field.value?.includes(rule.id)}
                                        onCheckedChange={(checked) => {
                                          return checked
                                            ? field.onChange([...(field.value || []), rule.id])
                                            : field.onChange(
                                                field.value?.filter(
                                                  (value) => value !== rule.id
                                                )
                                              );
                                        }}
                                        data-testid={`checkbox-quality-rule-${rule.id}`}
                                      />
                                    </FormControl>
                                    <div className="space-y-1 leading-none flex-1">
                                      <FormLabel className="font-medium cursor-pointer">
                                        {rule.name}
                                      </FormLabel>
                                      {rule.description && (
                                        <FormDescription className="text-xs">
                                          {rule.description}
                                        </FormDescription>
                                      )}
                                    </div>
                                  </FormItem>
                                );
                              }}
                            />
                          ))}
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="selectedMatchRuleIds"
                  render={() => (
                    <FormItem>
                      <div className="mb-4">
                        <FormLabel className="text-base">Deduplication Rules *</FormLabel>
                        <FormDescription>
                          Select which deduplication rules to apply for duplicate detection
                        </FormDescription>
                      </div>
                      {isLoadingMatchRules ? (
                        <div className="text-sm text-muted-foreground">Loading deduplication rules...</div>
                      ) : !selectedDomainId ? (
                        <div className="flex items-start gap-2 p-4 border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 rounded-lg">
                          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-500 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-100">Select a Target Domain First</p>
                            <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                              Go back to Step 2 and select a target domain to see available deduplication rules.
                            </p>
                          </div>
                        </div>
                      ) : filteredMatchRules.length === 0 ? (
                        <div className="flex items-start gap-2 p-4 border border-red-200 bg-red-50 dark:bg-red-950/20 dark:border-red-800 rounded-lg">
                          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-500 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-red-900 dark:text-red-100">No Deduplication Rules for Selected Domain</p>
                            <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                              Create deduplication rules for this domain in the <strong>Deduplication</strong> tab first.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filteredMatchRules.map((rule) => (
                            <FormField
                              key={rule.id}
                              control={form.control}
                              name="selectedMatchRuleIds"
                              render={({ field }) => {
                                return (
                                  <FormItem
                                    key={rule.id}
                                    className="flex flex-row items-start space-x-3 space-y-0 p-3 border rounded-lg hover:bg-accent/50 transition-colors"
                                  >
                                    <FormControl>
                                      <Checkbox
                                        checked={field.value?.includes(rule.id)}
                                        onCheckedChange={(checked) => {
                                          return checked
                                            ? field.onChange([...(field.value || []), rule.id])
                                            : field.onChange(
                                                field.value?.filter(
                                                  (value) => value !== rule.id
                                                )
                                              );
                                        }}
                                        data-testid={`checkbox-match-rule-${rule.id}`}
                                      />
                                    </FormControl>
                                    <div className="space-y-1 leading-none flex-1">
                                      <FormLabel className="font-medium cursor-pointer">
                                        {rule.name}
                                      </FormLabel>
                                      {rule.description && (
                                        <FormDescription className="text-xs">
                                          {rule.description}
                                        </FormDescription>
                                      )}
                                      <FormDescription className="text-xs">
                                        Threshold: {rule.threshold}%
                                      </FormDescription>
                                    </div>
                                  </FormItem>
                                );
                              }}
                            />
                          ))}
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="selectedSurvivorshipRuleIds"
                  render={() => (
                    <FormItem>
                      <div className="mb-4">
                        <FormLabel className="text-base">Survivorship Rules (Optional)</FormLabel>
                        <FormDescription>
                          Choose which survivorship rules to apply when merging duplicates
                        </FormDescription>
                      </div>
                      {isLoadingSurvivorshipRules ? (
                        <div className="text-sm text-muted-foreground">Loading survivorship rules...</div>
                      ) : !selectedDomainId ? (
                        <div className="flex items-start gap-2 p-4 border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 rounded-lg">
                          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-500 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-100">Select a Target Domain First</p>
                            <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                              Go back to Step 2 and select a target domain to see available survivorship rules.
                            </p>
                          </div>
                        </div>
                      ) : filteredSurvivorshipRules.length === 0 ? (
                        <div className="flex items-start gap-2 p-4 border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 rounded-lg">
                          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-500 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-100">No Survivorship Rules for Selected Domain</p>
                            <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                              Create survivorship rules for this domain in the <strong>Golden Records</strong> tab first.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filteredSurvivorshipRules.map((rule) => (
                            <FormField
                              key={rule.id}
                              control={form.control}
                              name="selectedSurvivorshipRuleIds"
                              render={({ field }) => {
                                return (
                                  <FormItem
                                    key={rule.id}
                                    className="flex flex-row items-start space-x-3 space-y-0 p-3 border rounded-lg hover:bg-accent/50 transition-colors"
                                  >
                                    <FormControl>
                                      <Checkbox
                                        checked={field.value?.includes(rule.id)}
                                        onCheckedChange={(checked) => {
                                          return checked
                                            ? field.onChange([...(field.value || []), rule.id])
                                            : field.onChange(
                                                field.value?.filter(
                                                  (value) => value !== rule.id
                                                )
                                              );
                                        }}
                                        data-testid={`checkbox-survivorship-rule-${rule.id}`}
                                      />
                                    </FormControl>
                                    <div className="space-y-1 leading-none flex-1">
                                      <FormLabel className="font-medium cursor-pointer">
                                        {rule.name}
                                      </FormLabel>
                                      {rule.description && (
                                        <FormDescription className="text-xs">
                                          {rule.description}
                                        </FormDescription>
                                      )}
                                      <FormDescription className="text-xs">
                                        Field: {rule.fieldName} | Priority: {rule.priority}
                                      </FormDescription>
                                    </div>
                                  </FormItem>
                                );
                              }}
                            />
                          ))}
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          )}

          {currentStep === 3 && (
            <Card>
              <CardHeader>
                <CardTitle>Schedule Pipeline</CardTitle>
                <CardDescription>Define when and how often this pipeline runs</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="schedule"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Schedule (Optional)</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="e.g., Daily at 2 AM, Every Monday" 
                          {...field}
                          data-testid="input-schedule"
                        />
                      </FormControl>
                      <FormDescription>
                        When should this pipeline run? (Leave empty for manual execution)
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="owner"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Owner (Optional)</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="e.g., Data Team, John Smith" 
                          {...field}
                          data-testid="input-owner"
                        />
                      </FormControl>
                      <FormDescription>
                        Who is responsible for this pipeline?
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          )}

          {currentStep === 4 && (
            <Card>
              <CardHeader>
                <CardTitle>Review & Activate</CardTitle>
                <CardDescription>Review your pipeline setup before activating</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-semibold text-sm mb-2">Basic Information</h4>
                    <dl className="space-y-1 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Name:</dt>
                        <dd className="font-medium" data-testid="review-name">{form.getValues("name")}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Description:</dt>
                        <dd className="font-medium" data-testid="review-description">{form.getValues("description")}</dd>
                      </div>
                    </dl>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm mb-2">Data Source</h4>
                    <dl className="space-y-1 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Source:</dt>
                        <dd className="font-medium" data-testid="review-source">{form.getValues("sourceType")}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Target Domain:</dt>
                        <dd className="font-medium" data-testid="review-domain">{form.getValues("targetDomain")}</dd>
                      </div>
                    </dl>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm mb-2">Quality Rules</h4>
                    <dl className="space-y-1 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Selected Rules:</dt>
                        <dd className="font-medium" data-testid="review-quality-rules">
                          {form.getValues("selectedQualityRuleIds")?.length > 0 
                            ? filteredQualityRules
                                .filter(r => form.getValues("selectedQualityRuleIds")?.includes(r.id))
                                .map(r => r.name)
                                .join(", ")
                            : "None"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm mb-2">Deduplication Rules</h4>
                    <dl className="space-y-1 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Selected Rules:</dt>
                        <dd className="font-medium" data-testid="review-match-rules">
                          {form.getValues("selectedMatchRuleIds")?.length > 0 
                            ? filteredMatchRules
                                .filter(r => form.getValues("selectedMatchRuleIds")?.includes(r.id))
                                .map(r => `${r.name} (${r.threshold}%)`)
                                .join(", ")
                            : "None"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm mb-2">Survivorship Rules</h4>
                    <dl className="space-y-1 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Selected Rules:</dt>
                        <dd className="font-medium" data-testid="review-survivorship-rules">
                          {form.getValues("selectedSurvivorshipRuleIds")?.length > 0 
                            ? filteredSurvivorshipRules
                                .filter(r => form.getValues("selectedSurvivorshipRuleIds")?.includes(r.id))
                                .map(r => `${r.name} (${r.fieldName})`)
                                .join(", ")
                            : "None"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm mb-2">Schedule</h4>
                    <dl className="space-y-1 text-sm">
                      <div>
                        <dt className="text-muted-foreground">Schedule:</dt>
                        <dd className="font-medium" data-testid="review-schedule">{form.getValues("schedule") || "Manual"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Owner:</dt>
                        <dd className="font-medium" data-testid="review-owner">{form.getValues("owner") || "Unassigned"}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={currentStep === 0 ? onCancel : handleBack}
              data-testid="button-back"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {currentStep === 0 ? "Cancel" : "Back"}
            </Button>

            {currentStep < steps.length - 1 ? (
              <Button
                type="button"
                onClick={handleNext}
                data-testid="button-next"
              >
                Next
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={isLoading}
                data-testid="button-activate"
              >
                <Check className="w-4 h-4 mr-2" />
                {isLoading ? "Creating..." : "Activate Pipeline"}
              </Button>
            )}
          </div>
        </form>
      </Form>
    </div>
  );
}

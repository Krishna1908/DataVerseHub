import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EntityDefinition } from "@shared/schema";
import { MatchRuleConfig as MatchRuleConfigType } from "@/types";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { 
  Plus, 
  Trash2, 
  Target, 
  Settings,
  Zap,
  Eye,
  Play,
  BarChart3
} from "lucide-react";

interface MatchRuleConfigProps {
  entities: EntityDefinition[];
  onSave: (config: MatchRuleConfigType) => void;
}

interface FieldWeight {
  field: string;
  weight: number;
  algorithm: string;
}

export function MatchRuleConfig({ entities, onSave }: MatchRuleConfigProps) {
  const [selectedEntity, setSelectedEntity] = useState<string>("");
  const [ruleName, setRuleName] = useState("");
  const [algorithm, setAlgorithm] = useState<"exact" | "fuzzy" | "phonetic">("exact");
  const [threshold, setThreshold] = useState(85);
  const [fieldWeights, setFieldWeights] = useState<FieldWeight[]>([]);
  const [advancedSettings, setAdvancedSettings] = useState({
    caseSensitive: false,
    ignoreWhitespace: true,
    allowPartialMatches: false,
    minMatchLength: 3
  });
  const [isTestingRule, setIsTestingRule] = useState(false);
  const [testResults, setTestResults] = useState<{
    totalRecordsAnalyzed: number;
    matchGroupsFound: number;
    duplicatesIdentified: number;
    previewGroups: any[];
    executionTime: number;
  } | null>(null);

  const { toast } = useToast();

  const algorithms = [
    {
      value: "exact",
      label: "Exact Matching",
      description: "Precise character-by-character comparison",
      icon: Target,
      color: "text-blue-600"
    },
    {
      value: "fuzzy",
      label: "Fuzzy Matching",
      description: "Levenshtein distance-based similarity",
      icon: Zap,
      color: "text-green-600"
    },
    {
      value: "phonetic",
      label: "Phonetic Matching",
      description: "Sound-based matching (Soundex, Metaphone)",
      icon: BarChart3,
      color: "text-purple-600"
    }
  ];

  const fieldTypes = [
    { value: "name", label: "Name Fields", weight: 40 },
    { value: "identifier", label: "Identifiers", weight: 35 },
    { value: "contact", label: "Contact Info", weight: 20 },
    { value: "address", label: "Address", weight: 15 },
    { value: "description", label: "Description", weight: 10 }
  ];

  const selectedEntityData = entities.find(e => e.id === selectedEntity);
  const entityFields = selectedEntityData?.schema ? 
    Object.keys(selectedEntityData.schema as any).map(key => ({ 
      value: key, 
      label: key.charAt(0).toUpperCase() + key.slice(1) 
    })) : [];

  const addFieldWeight = () => {
    const newField: FieldWeight = {
      field: "",
      weight: 20,
      algorithm: algorithm
    };
    setFieldWeights([...fieldWeights, newField]);
  };

  const updateFieldWeight = (index: number, updates: Partial<FieldWeight>) => {
    const updated = fieldWeights.map((fw, i) => i === index ? { ...fw, ...updates } : fw);
    setFieldWeights(updated);
  };

  const removeFieldWeight = (index: number) => {
    setFieldWeights(fieldWeights.filter((_, i) => i !== index));
  };

  // Match rule testing mutation
  const testMatchRuleMutation = useMutation({
    mutationFn: async (testData: { ruleConfig: any; entityId: string }) => {
      setIsTestingRule(true);
      const response = await apiRequest('POST', '/api/match-rules/test', {
        ruleConfig: testData.ruleConfig,
        entityId: testData.entityId,
        previewOnly: true,
        recordLimit: 50
      });
      const result = await response.json();
      return result as { 
        totalRecordsAnalyzed: number; 
        matchGroupsFound: number; 
        duplicatesIdentified: number; 
        previewGroups: any[];
        executionTime: number;
      };
    },
    onSuccess: (result) => {
      const groupsCount = result.matchGroupsFound || 0;
      const duplicatesCount = result.duplicatesIdentified || 0;
      const totalAnalyzed = result.totalRecordsAnalyzed || 0;
      
      // Store results for preview display
      setTestResults(result);
      
      toast({
        title: "Match Rule Test Complete",
        description: `Analyzed ${totalAnalyzed} records and found ${groupsCount} match groups with ${duplicatesCount} potential duplicates`,
        variant: groupsCount === 0 ? "destructive" : "default"
      });
      setIsTestingRule(false);
    },
    onError: (error) => {
      toast({
        title: "Test Failed",
        description: error.message,
        variant: "destructive"
      });
      setIsTestingRule(false);
      setTestResults(null);
    }
  });

  const handleTestRule = () => {
    if (!selectedEntity) {
      toast({
        title: "Entity Required",
        description: "Please select an entity before testing the match rule",
        variant: "destructive"
      });
      return;
    }

    if (fieldWeights.length === 0) {
      toast({
        title: "Fields Required",
        description: "Please add at least one field to test the match rule",
        variant: "destructive"
      });
      return;
    }

    // Check for empty field names
    const validFields = fieldWeights.filter(fw => fw.field && fw.field.trim() !== '');
    if (validFields.length === 0) {
      toast({
        title: "Valid Fields Required",
        description: "Please ensure all field weights have valid field names selected",
        variant: "destructive"
      });
      return;
    }

    const ruleConfig = {
      algorithm,
      fields: validFields.map(fw => fw.field),
      weights: validFields.reduce((acc, fw) => {
        acc[fw.field] = fw.weight;
        return acc;
      }, {} as Record<string, number>),
      threshold,
      // Include advanced settings
      caseSensitive: advancedSettings.caseSensitive,
      ignoreWhitespace: advancedSettings.ignoreWhitespace,
      allowPartialMatches: advancedSettings.allowPartialMatches,
      minMatchLength: advancedSettings.minMatchLength
    };

    testMatchRuleMutation.mutate({
      ruleConfig,
      entityId: selectedEntity
    });
  };

  const handleSave = () => {
    // Filter out empty field names to match testing validation
    const validFields = fieldWeights.filter(fw => fw.field && fw.field.trim() !== '');
    
    if (validFields.length === 0) {
      toast({
        title: "Valid Fields Required",
        description: "Please ensure all field weights have valid field names selected before saving",
        variant: "destructive"
      });
      return;
    }

    const config: MatchRuleConfigType = {
      algorithm,
      fields: validFields.map(fw => fw.field),
      weights: validFields.reduce((acc, fw) => {
        acc[fw.field] = fw.weight;
        return acc;
      }, {} as Record<string, number>),
      threshold,
      // Include advanced settings to match tested configuration
      caseSensitive: advancedSettings.caseSensitive,
      ignoreWhitespace: advancedSettings.ignoreWhitespace,
      allowPartialMatches: advancedSettings.allowPartialMatches,
      minMatchLength: advancedSettings.minMatchLength
    };
    
    onSave(config);
  };

  const calculateTotalWeight = () => {
    return fieldWeights.reduce((sum, fw) => sum + fw.weight, 0);
  };

  const getThresholdColor = (value: number) => {
    if (value >= 90) return "text-red-600";
    if (value >= 75) return "text-yellow-600";
    return "text-green-600";
  };

  const getThresholdLabel = (value: number) => {
    if (value >= 95) return "Very Strict";
    if (value >= 90) return "Strict";
    if (value >= 80) return "Moderate";
    if (value >= 70) return "Lenient";
    return "Very Lenient";
  };

  return (
    <div className="space-y-6" data-testid="match-rule-config">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Match Rule Configuration</h3>
          <p className="text-sm text-muted-foreground">
            Configure advanced matching algorithms and field weights
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handleTestRule}
            disabled={isTestingRule || !selectedEntity}
            data-testid="button-test-config"
          >
            <Play className="mr-2 h-4 w-4" />
            {isTestingRule ? "Testing..." : "Test Configuration"}
          </Button>
          <Button onClick={handleSave} data-testid="button-save-config">
            <Settings className="mr-2 h-4 w-4" />
            Save Configuration
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Configuration Panel */}
        <div className="lg:col-span-2 space-y-6">
          {/* Basic Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Basic Configuration</CardTitle>
              <CardDescription>
                Set up the fundamental matching parameters
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="rule-name">Rule Name</Label>
                  <Input
                    id="rule-name"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="e.g., Customer Name Match"
                    data-testid="input-match-rule-name"
                  />
                </div>
                
                <div>
                  <Label htmlFor="entity-select">Target Entity</Label>
                  <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                    <SelectTrigger data-testid="select-match-entity">
                      <SelectValue placeholder="Select entity" />
                    </SelectTrigger>
                    <SelectContent>
                      {entities.map((entity) => (
                        <SelectItem key={entity.id} value={entity.id}>
                          {entity.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="threshold">
                  Match Threshold: {threshold}%
                  <Badge variant="outline" className={`ml-2 ${getThresholdColor(threshold)}`}>
                    {getThresholdLabel(threshold)}
                  </Badge>
                </Label>
                <Slider
                  id="threshold"
                  value={[threshold]}
                  onValueChange={(value) => setThreshold(value[0])}
                  max={100}
                  min={50}
                  step={1}
                  className="mt-2"
                  data-testid="slider-match-threshold"
                />
                <div className="flex justify-between text-xs text-muted-foreground mt-1">
                  <span>50% (Lenient)</span>
                  <span>100% (Exact)</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Algorithm Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Matching Algorithm</CardTitle>
              <CardDescription>
                Choose the algorithm for comparing field values
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {algorithms.map((algo) => {
                  const IconComponent = algo.icon;
                  return (
                    <div
                      key={algo.value}
                      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                        algorithm === algo.value 
                          ? 'border-primary bg-primary/5' 
                          : 'border-border hover:border-primary/50'
                      }`}
                      onClick={() => setAlgorithm(algo.value as any)}
                      data-testid={`algorithm-${algo.value}`}
                    >
                      <div className="flex items-center space-x-3">
                        <IconComponent className={`h-5 w-5 ${algo.color}`} />
                        <div className="flex-1">
                          <p className="font-medium">{algo.label}</p>
                          <p className="text-sm text-muted-foreground">{algo.description}</p>
                        </div>
                        {algorithm === algo.value && (
                          <Badge variant="default">Selected</Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Field Weights */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg">Field Weights</CardTitle>
                  <CardDescription>
                    Configure the importance of each field in matching
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={addFieldWeight} data-testid="button-add-field-weight">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Field
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {fieldWeights.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Target className="h-12 w-12 mx-auto mb-4" />
                  <p>No field weights configured</p>
                  <p className="text-sm">Add fields to configure their matching importance</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {fieldWeights.map((fieldWeight, index) => (
                    <Card key={index} className="p-4" data-testid={`field-weight-${index}`}>
                      <div className="grid grid-cols-4 gap-4 items-center">
                        <div>
                          <Label className="text-xs">Field</Label>
                          <Select 
                            value={fieldWeight.field} 
                            onValueChange={(value) => updateFieldWeight(index, { field: value })}
                          >
                            <SelectTrigger className="h-8" data-testid={`select-field-${index}`}>
                              <SelectValue placeholder="Select field" />
                            </SelectTrigger>
                            <SelectContent>
                              {entityFields.map((field) => (
                                <SelectItem key={field.value} value={field.value}>
                                  {field.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        
                        <div>
                          <Label className="text-xs">Weight: {fieldWeight.weight}%</Label>
                          <Slider
                            value={[fieldWeight.weight]}
                            onValueChange={(value) => updateFieldWeight(index, { weight: value[0] })}
                            max={100}
                            min={0}
                            step={5}
                            className="mt-1"
                            data-testid={`slider-weight-${index}`}
                          />
                        </div>
                        
                        <div>
                          <Label className="text-xs">Algorithm</Label>
                          <Select 
                            value={fieldWeight.algorithm} 
                            onValueChange={(value) => updateFieldWeight(index, { algorithm: value })}
                          >
                            <SelectTrigger className="h-8" data-testid={`select-algorithm-${index}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="exact">Exact</SelectItem>
                              <SelectItem value="fuzzy">Fuzzy</SelectItem>
                              <SelectItem value="phonetic">Phonetic</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeFieldWeight(index)}
                            data-testid={`remove-field-${index}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                  
                  <div className="flex justify-between items-center pt-2 border-t">
                    <span className="text-sm font-medium">Total Weight:</span>
                    <Badge variant={calculateTotalWeight() === 100 ? "default" : "secondary"}>
                      {calculateTotalWeight()}%
                    </Badge>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Advanced Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Advanced Settings</CardTitle>
              <CardDescription>
                Fine-tune the matching behavior
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="case-sensitive"
                    checked={advancedSettings.caseSensitive}
                    onCheckedChange={(checked) => 
                      setAdvancedSettings({ ...advancedSettings, caseSensitive: checked })
                    }
                    data-testid="switch-case-sensitive"
                  />
                  <Label htmlFor="case-sensitive">Case Sensitive</Label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Switch
                    id="ignore-whitespace"
                    checked={advancedSettings.ignoreWhitespace}
                    onCheckedChange={(checked) => 
                      setAdvancedSettings({ ...advancedSettings, ignoreWhitespace: checked })
                    }
                    data-testid="switch-ignore-whitespace"
                  />
                  <Label htmlFor="ignore-whitespace">Ignore Whitespace</Label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Switch
                    id="partial-matches"
                    checked={advancedSettings.allowPartialMatches}
                    onCheckedChange={(checked) => 
                      setAdvancedSettings({ ...advancedSettings, allowPartialMatches: checked })
                    }
                    data-testid="switch-partial-matches"
                  />
                  <Label htmlFor="partial-matches">Allow Partial Matches</Label>
                </div>
                
                <div>
                  <Label htmlFor="min-length">Min Match Length</Label>
                  <Input
                    id="min-length"
                    type="number"
                    min="1"
                    value={advancedSettings.minMatchLength}
                    onChange={(e) => 
                      setAdvancedSettings({ 
                        ...advancedSettings, 
                        minMatchLength: parseInt(e.target.value) || 1 
                      })
                    }
                    className="h-8"
                    data-testid="input-min-length"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Preview Panel */}
        <div className="space-y-6">
          {/* Configuration Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center">
                <Eye className="mr-2 h-5 w-5" />
                Configuration Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label className="text-sm font-medium">Rule Name</Label>
                <p className="text-sm text-muted-foreground">{ruleName || "Unnamed Rule"}</p>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Entity</Label>
                <p className="text-sm text-muted-foreground">
                  {selectedEntityData?.name || "No entity selected"}
                </p>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Algorithm</Label>
                <Badge variant="outline">{algorithm}</Badge>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Threshold</Label>
                <div className="flex items-center space-x-2">
                  <Badge variant="outline">{threshold}%</Badge>
                  <Badge variant="outline" className={getThresholdColor(threshold)}>
                    {getThresholdLabel(threshold)}
                  </Badge>
                </div>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Fields</Label>
                <p className="text-sm text-muted-foreground">{fieldWeights.length} field(s)</p>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Total Weight</Label>
                <Badge variant={calculateTotalWeight() === 100 ? "default" : "destructive"}>
                  {calculateTotalWeight()}%
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Field Weight Distribution */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Weight Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {fieldWeights.map((fw, index) => (
                  <div key={index} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span>{fw.field || `Field ${index + 1}`}</span>
                      <span>{fw.weight}%</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div 
                        className="bg-primary h-2 rounded-full transition-all duration-300" 
                        style={{ width: `${fw.weight}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
                
                {fieldWeights.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No fields configured
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Quick Presets */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Quick Presets</CardTitle>
              <CardDescription>
                Common matching configurations
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="preset-strict-name-match"
              >
                Strict Name Matching
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="preset-fuzzy-customer"
              >
                Fuzzy Customer Match
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="preset-product-similarity"
              >
                Product Similarity
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="preset-contact-merge"
              >
                Contact Information Merge
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Test Results Preview */}
      {testResults && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Eye className="h-5 w-5" />
              <span>Match Rule Test Results</span>
            </CardTitle>
            <CardDescription>
              Preview of match groups found with current configuration
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Summary Stats */}
              <div className="grid grid-cols-4 gap-4 text-center">
                <div className="bg-muted/50 p-3 rounded-lg">
                  <div className="text-2xl font-bold text-foreground">{testResults.totalRecordsAnalyzed}</div>
                  <div className="text-sm text-muted-foreground">Records Analyzed</div>
                </div>
                <div className="bg-muted/50 p-3 rounded-lg">
                  <div className="text-2xl font-bold text-blue-600">{testResults.matchGroupsFound}</div>
                  <div className="text-sm text-muted-foreground">Match Groups</div>
                </div>
                <div className="bg-muted/50 p-3 rounded-lg">
                  <div className="text-2xl font-bold text-orange-600">{testResults.duplicatesIdentified}</div>
                  <div className="text-sm text-muted-foreground">Potential Duplicates</div>
                </div>
                <div className="bg-muted/50 p-3 rounded-lg">
                  <div className="text-2xl font-bold text-green-600">{testResults.executionTime}ms</div>
                  <div className="text-sm text-muted-foreground">Execution Time</div>
                </div>
              </div>

              {/* Match Groups Preview */}
              {testResults.previewGroups.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="font-semibold text-foreground">Match Groups Preview</h4>
                  {testResults.previewGroups.slice(0, 3).map((group, index) => (
                    <Card key={group.id || index} className="border-l-4 border-l-blue-500" data-testid={`preview-group-${index}`}>
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center space-x-2">
                            <Badge variant="secondary">Group {index + 1}</Badge>
                            <Badge variant="outline">{group.memberCount} records</Badge>
                            <Badge variant={group.confidence >= 90 ? "default" : "secondary"}>
                              {group.confidence}% confidence
                            </Badge>
                          </div>
                        </div>
                        <div className="grid gap-2">
                          {group.records.slice(0, 2).map((record: any, recordIndex: number) => (
                            <div key={record.id || recordIndex} className="p-2 bg-muted/30 rounded text-sm">
                              <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                  {Object.entries(record.data).slice(0, 3).map(([key, value]) => (
                                    <div key={key} className="flex">
                                      <span className="font-medium w-20 text-muted-foreground">{key}:</span>
                                      <span className="text-foreground">{String(value)}</span>
                                    </div>
                                  ))}
                                </div>
                                <Badge variant="outline" className="text-xs">
                                  {record.matchScore}% match
                                </Badge>
                              </div>
                            </div>
                          ))}
                          {group.records.length > 2 && (
                            <div className="text-xs text-muted-foreground text-center py-1">
                              ... and {group.records.length - 2} more records
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  {testResults.previewGroups.length > 3 && (
                    <div className="text-sm text-muted-foreground text-center py-2">
                      Showing first 3 of {testResults.previewGroups.length} match groups
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Target className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                  <h4 className="font-semibold text-foreground mb-2">No Match Groups Found</h4>
                  <p className="text-sm text-muted-foreground">
                    The current configuration didn't identify any potential duplicates. 
                    Try adjusting the threshold or field weights.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

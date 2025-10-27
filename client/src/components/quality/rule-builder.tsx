import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EntityDefinition } from "@shared/schema";
import { QualityRuleConfig } from "@/types";
import { 
  Plus, 
  Trash2, 
  Shield, 
  CheckCircle,
  AlertTriangle,
  Settings,
  Code,
  Eye,
  Play
} from "lucide-react";

interface RuleBuilderProps {
  entities: EntityDefinition[];
  onSave: (ruleConfig: QualityRuleConfig) => void;
}

interface RuleCondition {
  id: string;
  field: string;
  operator: string;
  value: string;
  type: string;
}

export function RuleBuilder({ entities, onSave }: RuleBuilderProps) {
  const [selectedEntity, setSelectedEntity] = useState<string>("");
  const [ruleName, setRuleName] = useState("");
  const [ruleDescription, setRuleDescription] = useState("");
  const [ruleType, setRuleType] = useState<"required" | "format" | "range" | "custom">("required");
  const [conditions, setConditions] = useState<RuleCondition[]>([]);
  const [isEnabled, setIsEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState("visual");

  const ruleTypes = [
    {
      value: "required",
      label: "Required Field",
      description: "Ensure field is not empty or null",
      icon: CheckCircle
    },
    {
      value: "format",
      label: "Format Validation",
      description: "Validate field format (email, phone, etc.)",
      icon: Shield
    },
    {
      value: "range",
      label: "Range Validation",
      description: "Check if value is within specified range",
      icon: AlertTriangle
    },
    {
      value: "custom",
      label: "Custom Rule",
      description: "Write custom validation logic",
      icon: Code
    }
  ];

  const operators = [
    { value: "equals", label: "Equals" },
    { value: "not_equals", label: "Not Equals" },
    { value: "contains", label: "Contains" },
    { value: "not_contains", label: "Does Not Contain" },
    { value: "starts_with", label: "Starts With" },
    { value: "ends_with", label: "Ends With" },
    { value: "greater_than", label: "Greater Than" },
    { value: "less_than", label: "Less Than" },
    { value: "greater_equal", label: "Greater Than or Equal" },
    { value: "less_equal", label: "Less Than or Equal" },
    { value: "regex", label: "Matches Regex" },
    { value: "is_null", label: "Is Null" },
    { value: "is_not_null", label: "Is Not Null" }
  ];

  const fieldTypes = [
    { value: "string", label: "Text" },
    { value: "number", label: "Number" },
    { value: "date", label: "Date" },
    { value: "email", label: "Email" },
    { value: "phone", label: "Phone" },
    { value: "url", label: "URL" },
    { value: "boolean", label: "Boolean" }
  ];

  const formatTemplates = {
    email: "^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$",
    phone: "^\\+?[1-9]\\d{1,14}$",
    url: "^https?:\\/\\/(www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b([-a-zA-Z0-9()@:%_\\+.~#?&//=]*)$",
    zipcode: "^\\d{5}(-\\d{4})?$",
    ssn: "^\\d{3}-\\d{2}-\\d{4}$"
  };

  const addCondition = () => {
    const newCondition: RuleCondition = {
      id: `condition-${Date.now()}`,
      field: "",
      operator: "equals",
      value: "",
      type: "string"
    };
    setConditions([...conditions, newCondition]);
  };

  const updateCondition = (id: string, updates: Partial<RuleCondition>) => {
    setConditions(conditions.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const removeCondition = (id: string) => {
    setConditions(conditions.filter(c => c.id !== id));
  };

  const handleSave = () => {
    const ruleConfig: QualityRuleConfig = {
      type: ruleType,
      field: conditions[0]?.field || "",
      parameters: {
        conditions,
        enabled: isEnabled,
        ...(ruleType === "format" && { 
          pattern: formatTemplates[conditions[0]?.value as keyof typeof formatTemplates] 
        })
      },
      errorMessage: `Validation failed for rule: ${ruleName}`
    };
    
    onSave(ruleConfig);
  };

  const generateSQLPreview = () => {
    if (conditions.length === 0) return "";
    
    const condition = conditions[0];
    switch (condition.operator) {
      case "equals":
        return `SELECT * FROM table WHERE ${condition.field} = '${condition.value}'`;
      case "not_equals":
        return `SELECT * FROM table WHERE ${condition.field} != '${condition.value}'`;
      case "contains":
        return `SELECT * FROM table WHERE ${condition.field} LIKE '%${condition.value}%'`;
      case "is_null":
        return `SELECT * FROM table WHERE ${condition.field} IS NULL`;
      case "is_not_null":
        return `SELECT * FROM table WHERE ${condition.field} IS NOT NULL`;
      case "regex":
        return `SELECT * FROM table WHERE ${condition.field} ~ '${condition.value}'`;
      default:
        return `SELECT * FROM table WHERE ${condition.field} ${condition.operator} '${condition.value}'`;
    }
  };

  const selectedEntityData = entities.find(e => e.id === selectedEntity);
  const entityFields = selectedEntityData?.schema ? 
    Object.keys(selectedEntityData.schema as any).map(key => ({ 
      value: key, 
      label: key.charAt(0).toUpperCase() + key.slice(1) 
    })) : [];

  return (
    <div className="space-y-6" data-testid="rule-builder">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Visual Rule Builder</h3>
          <p className="text-sm text-muted-foreground">
            Build data quality rules using drag-and-drop interface
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm" data-testid="button-test-rule">
            <Play className="mr-2 h-4 w-4" />
            Test Rule
          </Button>
          <Button onClick={handleSave} data-testid="button-save-rule">
            <Shield className="mr-2 h-4 w-4" />
            Save Rule
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Configuration Panel */}
        <div className="lg:col-span-2 space-y-6">
          {/* Basic Configuration */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Rule Configuration</CardTitle>
              <CardDescription>
                Set up the basic rule parameters and entity selection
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
                    placeholder="e.g., Email Format Validation"
                    data-testid="input-rule-name"
                  />
                </div>
                
                <div>
                  <Label htmlFor="entity-select">Target Entity</Label>
                  <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                    <SelectTrigger data-testid="select-rule-entity">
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
                <Label htmlFor="rule-description">Description</Label>
                <Textarea
                  id="rule-description"
                  value={ruleDescription}
                  onChange={(e) => setRuleDescription(e.target.value)}
                  placeholder="Describe what this rule validates"
                  rows={2}
                  data-testid="textarea-rule-description"
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  id="rule-enabled"
                  checked={isEnabled}
                  onCheckedChange={setIsEnabled}
                  data-testid="switch-rule-enabled"
                />
                <Label htmlFor="rule-enabled">Enable this rule</Label>
              </div>
            </CardContent>
          </Card>

          {/* Rule Type Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Rule Type</CardTitle>
              <CardDescription>
                Choose the type of validation to perform
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                {ruleTypes.map((type) => {
                  const IconComponent = type.icon;
                  return (
                    <div
                      key={type.value}
                      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                        ruleType === type.value 
                          ? 'border-primary bg-primary/5' 
                          : 'border-border hover:border-primary/50'
                      }`}
                      onClick={() => setRuleType(type.value as any)}
                      data-testid={`rule-type-${type.value}`}
                    >
                      <div className="flex items-center space-x-3">
                        <IconComponent className="h-5 w-5 text-primary" />
                        <div>
                          <p className="font-medium">{type.label}</p>
                          <p className="text-sm text-muted-foreground">{type.description}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Rule Builder */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Rule Conditions</CardTitle>
              <CardDescription>
                Define the validation conditions
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="visual" data-testid="tab-visual-builder">Visual Builder</TabsTrigger>
                  <TabsTrigger value="code" data-testid="tab-code-editor">Code Editor</TabsTrigger>
                </TabsList>
                
                <TabsContent value="visual" className="space-y-4 mt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium">Conditions</h4>
                    <Button variant="outline" size="sm" onClick={addCondition} data-testid="button-add-condition">
                      <Plus className="mr-2 h-4 w-4" />
                      Add Condition
                    </Button>
                  </div>

                  {conditions.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Settings className="h-12 w-12 mx-auto mb-4" />
                      <p>No conditions defined yet</p>
                      <p className="text-sm">Click "Add Condition" to start building your rule</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {conditions.map((condition, index) => (
                        <Card key={condition.id} className="p-4" data-testid={`condition-${condition.id}`}>
                          <div className="flex items-center space-x-4">
                            {index > 0 && (
                              <Badge variant="outline">AND</Badge>
                            )}
                            
                            <div className="flex-1 grid grid-cols-4 gap-4">
                              <div>
                                <Label className="text-xs">Field</Label>
                                <Select 
                                  value={condition.field} 
                                  onValueChange={(value) => updateCondition(condition.id, { field: value })}
                                >
                                  <SelectTrigger className="h-8" data-testid={`select-field-${condition.id}`}>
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
                                <Label className="text-xs">Operator</Label>
                                <Select 
                                  value={condition.operator} 
                                  onValueChange={(value) => updateCondition(condition.id, { operator: value })}
                                >
                                  <SelectTrigger className="h-8" data-testid={`select-operator-${condition.id}`}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {operators.map((op) => (
                                      <SelectItem key={op.value} value={op.value}>
                                        {op.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              
                              <div>
                                <Label className="text-xs">Value</Label>
                                {ruleType === "format" ? (
                                  <Select 
                                    value={condition.value} 
                                    onValueChange={(value) => updateCondition(condition.id, { value })}
                                  >
                                    <SelectTrigger className="h-8" data-testid={`select-format-${condition.id}`}>
                                      <SelectValue placeholder="Select format" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="email">Email</SelectItem>
                                      <SelectItem value="phone">Phone</SelectItem>
                                      <SelectItem value="url">URL</SelectItem>
                                      <SelectItem value="zipcode">Zip Code</SelectItem>
                                      <SelectItem value="ssn">SSN</SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Input
                                    className="h-8"
                                    value={condition.value}
                                    onChange={(e) => updateCondition(condition.id, { value: e.target.value })}
                                    placeholder="Enter value"
                                    data-testid={`input-value-${condition.id}`}
                                  />
                                )}
                              </div>
                              
                              <div>
                                <Label className="text-xs">Type</Label>
                                <Select 
                                  value={condition.type} 
                                  onValueChange={(value) => updateCondition(condition.id, { type: value })}
                                >
                                  <SelectTrigger className="h-8" data-testid={`select-type-${condition.id}`}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {fieldTypes.map((type) => (
                                      <SelectItem key={type.value} value={type.value}>
                                        {type.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                            
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeCondition(condition.id)}
                              data-testid={`remove-condition-${condition.id}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </TabsContent>
                
                <TabsContent value="code" className="space-y-4 mt-4">
                  <div>
                    <Label htmlFor="custom-sql">Custom SQL Expression</Label>
                    <Textarea
                      id="custom-sql"
                      placeholder="SELECT * FROM table WHERE condition"
                      rows={6}
                      className="font-mono text-sm"
                      data-testid="textarea-custom-sql"
                    />
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Button variant="outline" size="sm" data-testid="button-validate-sql">
                      <CheckCircle className="mr-2 h-4 w-4" />
                      Validate SQL
                    </Button>
                    <Button variant="outline" size="sm" data-testid="button-format-sql">
                      <Code className="mr-2 h-4 w-4" />
                      Format
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Preview Panel */}
        <div className="space-y-6">
          {/* SQL Preview */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center">
                <Eye className="mr-2 h-5 w-5" />
                SQL Preview
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="bg-muted p-4 rounded font-mono text-sm">
                <pre className="whitespace-pre-wrap" data-testid="sql-preview">
                  {generateSQLPreview() || "-- SQL will be generated based on conditions"}
                </pre>
              </div>
            </CardContent>
          </Card>

          {/* Rule Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Rule Summary</CardTitle>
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
                <Label className="text-sm font-medium">Type</Label>
                <Badge variant="outline">{ruleType}</Badge>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Conditions</Label>
                <p className="text-sm text-muted-foreground">{conditions.length} condition(s)</p>
              </div>
              
              <div>
                <Label className="text-sm font-medium">Status</Label>
                <Badge variant={isEnabled ? "default" : "secondary"}>
                  {isEnabled ? "Enabled" : "Disabled"}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Quick Templates */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Quick Templates</CardTitle>
              <CardDescription>
                Common validation patterns
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="template-email-validation"
              >
                Email Validation
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="template-phone-validation"
              >
                Phone Validation
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="template-required-fields"
              >
                Required Fields
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full justify-start"
                data-testid="template-date-range"
              >
                Date Range Check
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

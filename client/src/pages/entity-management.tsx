import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataDomain, LovDefinition } from "@shared/schema";

type EntityDefinition = typeof import("@shared/schema").entityDefinitions.$inferSelect;
import { Plus, Edit, Trash2, Database, Search, Filter, X, List, Eye } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type SupportedFieldType = 'string' | 'number' | 'boolean' | 'date' | 'email' | 'phone' | 'url' | 'integer' | 'enum';

interface SchemaField {
  name: string;
  type: SupportedFieldType;
  description: string;
  required: boolean;
  lovId?: string; // Reference to LOV definition for picklist values
  // Additional constraints for specific field types
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  enumValues?: string[];
  pattern?: string;
}

export default function EntityManagement() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<EntityDefinition | null>(null);
  const [viewingEntity, setViewingEntity] = useState<EntityDefinition | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    domainId: "",
    schemaFields: [] as SchemaField[]
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch entities
  const { data: entities, isLoading: entitiesLoading } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Fetch domains for filter dropdown
  const { data: domains } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  // Fetch LOVs for attribute configuration
  const { data: lovs = [] } = useQuery<LovDefinition[]>({
    queryKey: ["/api/lovs"],
  });

  // Filter entities
  const filteredEntities = entities?.filter((entity: EntityDefinition) => {
    const matchesDomain = selectedDomain === "all" || entity.domainId === selectedDomain;
    
    // Global search filter
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const matchesGlobalSearch = entity.name.toLowerCase().includes(searchLower) ||
                         entity.description?.toLowerCase().includes(searchLower);
      if (!matchesGlobalSearch) return false;
    }
    
    // Column-specific filters
    if (columnFilters.name && !entity.name.toLowerCase().includes(columnFilters.name.toLowerCase())) {
      return false;
    }
    if (columnFilters.domain) {
      const domainName = getDomainName(entity.domainId);
      if (!domainName.toLowerCase().includes(columnFilters.domain.toLowerCase())) {
        return false;
      }
    }
    if (columnFilters.description && !(entity.description || '').toLowerCase().includes(columnFilters.description.toLowerCase())) {
      return false;
    }
    
    return matchesDomain;
  }) || [];

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      // Validate required fields
      if (!data.name.trim() || !data.domainId) {
        throw new Error("Entity name and domain are required");
      }
      
      // Validate schema fields
      const fieldNames = data.schemaFields.map(f => f.name.trim()).filter(Boolean);
      if (fieldNames.length !== data.schemaFields.length || new Set(fieldNames).size !== fieldNames.length) {
        throw new Error("All fields must have unique, non-empty names");
      }
      
      // Convert schemaFields to JSON Schema format with enhanced validation
      const properties: Record<string, any> = {};
      const required: string[] = [];
      
      data.schemaFields.forEach(field => {
        if (field.name.trim()) {
          const fieldDef: any = {
            description: field.description
          };

          // Add LOV reference if specified (custom extension property)
          if (field.lovId) {
            fieldDef['x-lov-id'] = field.lovId;
          }

          // Map our types to JSON Schema types with constraints
          switch (field.type) {
            case 'string':
              fieldDef.type = 'string';
              if (field.minLength) fieldDef.minLength = field.minLength;
              if (field.maxLength) fieldDef.maxLength = field.maxLength;
              if (field.pattern) fieldDef.pattern = field.pattern;
              break;
            case 'number':
              fieldDef.type = 'number';
              if (field.min !== undefined) fieldDef.minimum = field.min;
              if (field.max !== undefined) fieldDef.maximum = field.max;
              break;
            case 'integer':
              fieldDef.type = 'integer';
              if (field.min !== undefined) fieldDef.minimum = field.min;
              if (field.max !== undefined) fieldDef.maximum = field.max;
              break;
            case 'boolean':
              fieldDef.type = 'boolean';
              break;
            case 'date':
              fieldDef.type = 'string';
              fieldDef.format = 'date';
              break;
            case 'email':
              fieldDef.type = 'string';
              fieldDef.format = 'email';
              break;
            case 'phone':
              fieldDef.type = 'string';
              fieldDef.pattern = '^[+]?[1-9]?[0-9]{7,15}$';
              break;
            case 'url':
              fieldDef.type = 'string';
              fieldDef.format = 'uri';
              break;
            case 'enum':
              fieldDef.type = 'string';
              if (field.enumValues && field.enumValues.length > 0) {
                fieldDef.enum = field.enumValues;
              } else {
                // Default enum values if none specified
                fieldDef.enum = ['Option 1', 'Option 2', 'Option 3'];
              }
              break;
            default:
              fieldDef.type = 'string';
          }

          properties[field.name] = fieldDef;
          
          if (field.required) {
            required.push(field.name);
          }
        }
      });
      
      const schema = {
        type: "object" as const,
        properties,
        ...(required.length > 0 && { required })
      };
      
      const { schemaFields, ...entityData } = data;
      await apiRequest("POST", "/api/entities", { ...entityData, schema });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/entities"] });
      setIsCreateDialogOpen(false);
      resetForm();
      toast({
        title: "Success",
        description: "Entity created successfully",
      });
    },
    onError: (error) => {
      console.error("Entity creation error:", error);
      toast({
        title: "Error", 
        description: error.message || "Failed to create entity",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      if (!editingEntity) return;
      
      // Validate required fields
      if (!data.name.trim() || !data.domainId) {
        throw new Error("Entity name and domain are required");
      }
      
      // Validate schema fields
      const fieldNames = data.schemaFields.map(f => f.name.trim()).filter(Boolean);
      if (fieldNames.length !== data.schemaFields.length || new Set(fieldNames).size !== fieldNames.length) {
        throw new Error("All fields must have unique, non-empty names");
      }
      
      // Convert schemaFields to JSON Schema format with enhanced validation
      const properties: Record<string, any> = {};
      const required: string[] = [];
      
      data.schemaFields.forEach(field => {
        if (field.name.trim()) {
          const fieldDef: any = {
            description: field.description
          };

          // Add LOV reference if specified (custom extension property)
          if (field.lovId) {
            fieldDef['x-lov-id'] = field.lovId;
          }

          // Map our types to JSON Schema types with constraints
          switch (field.type) {
            case 'string':
              fieldDef.type = 'string';
              if (field.minLength) fieldDef.minLength = field.minLength;
              if (field.maxLength) fieldDef.maxLength = field.maxLength;
              if (field.pattern) fieldDef.pattern = field.pattern;
              break;
            case 'number':
              fieldDef.type = 'number';
              if (field.min !== undefined) fieldDef.minimum = field.min;
              if (field.max !== undefined) fieldDef.maximum = field.max;
              break;
            case 'integer':
              fieldDef.type = 'integer';
              if (field.min !== undefined) fieldDef.minimum = field.min;
              if (field.max !== undefined) fieldDef.maximum = field.max;
              break;
            case 'boolean':
              fieldDef.type = 'boolean';
              break;
            case 'date':
              fieldDef.type = 'string';
              fieldDef.format = 'date';
              break;
            case 'email':
              fieldDef.type = 'string';
              fieldDef.format = 'email';
              break;
            case 'phone':
              fieldDef.type = 'string';
              fieldDef.pattern = '^[+]?[1-9]?[0-9]{7,15}$';
              break;
            case 'url':
              fieldDef.type = 'string';
              fieldDef.format = 'uri';
              break;
            case 'enum':
              fieldDef.type = 'string';
              if (field.enumValues && field.enumValues.length > 0) {
                fieldDef.enum = field.enumValues;
              } else {
                // Default enum values if none specified
                fieldDef.enum = ['Option 1', 'Option 2', 'Option 3'];
              }
              break;
            default:
              fieldDef.type = 'string';
          }

          properties[field.name] = fieldDef;
          
          if (field.required) {
            required.push(field.name);
          }
        }
      });
      
      const schema = {
        type: "object" as const,
        properties,
        ...(required.length > 0 && { required })
      };
      
      const { schemaFields, ...entityData } = data;
      await apiRequest("PUT", `/api/entities/${editingEntity.id}`, { ...entityData, schema });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/entities"] });
      setEditingEntity(null);
      resetForm();
      toast({
        title: "Success",
        description: "Entity updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update entity",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/entities/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/entities"] });
      toast({
        title: "Success",
        description: "Entity deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to delete entity",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      name: "",
      description: "",
      domainId: "",
      schemaFields: []
    });
  };

  const addSchemaField = () => {
    const newField: SchemaField = {
      name: "",
      type: "string",
      description: "",
      required: false
    };
    setFormData({
      ...formData,
      schemaFields: [...formData.schemaFields, newField]
    });
  };

  const updateSchemaField = (index: number, field: Partial<SchemaField>) => {
    const updatedFields = formData.schemaFields.map((f, i) => 
      i === index ? { ...f, ...field } : f
    );
    setFormData({ ...formData, schemaFields: updatedFields });
  };

  const removeSchemaField = (index: number) => {
    const updatedFields = formData.schemaFields.filter((_, i) => i !== index);
    setFormData({ ...formData, schemaFields: updatedFields });
  };

  const handleEdit = (entity: EntityDefinition) => {
    setEditingEntity(entity);
    // Convert existing schema back to schemaFields format for editing
    const existingSchema = entity.schema as any;
    const schemaFields: SchemaField[] = [];
    
    if (existingSchema?.properties) {
      Object.entries(existingSchema.properties).forEach(([name, prop]: [string, any]) => {
        // Determine field type based on JSON Schema properties
        let fieldType: SupportedFieldType = 'string';
        let enumValues: string[] | undefined = undefined;
        
        if (prop.enum && Array.isArray(prop.enum)) {
          fieldType = 'enum';
          enumValues = prop.enum;
        } else if (prop.format === 'email') {
          fieldType = 'email';
        } else if (prop.format === 'date') {
          fieldType = 'date';
        } else if (prop.format === 'uri') {
          fieldType = 'url';
        } else if (prop.type === 'integer') {
          fieldType = 'integer';
        } else if (prop.type === 'number') {
          fieldType = 'number';
        } else if (prop.type === 'boolean') {
          fieldType = 'boolean';
        } else if (prop.pattern === '^[+]?[1-9]?[0-9]{7,15}$') {
          fieldType = 'phone';
        }

        const schemaField: SchemaField = {
          name,
          type: fieldType,
          description: prop.description || '',
          required: existingSchema.required?.includes(name) || false
        };

        // Add enum values if present
        if (enumValues) {
          schemaField.enumValues = enumValues;
        }

        // Extract LOV reference if present
        if (prop['x-lov-id']) {
          schemaField.lovId = prop['x-lov-id'];
        }

        // Add constraints if present
        if (prop.minLength) schemaField.minLength = prop.minLength;
        if (prop.maxLength) schemaField.maxLength = prop.maxLength;
        if (prop.minimum !== undefined) schemaField.min = prop.minimum;
        if (prop.maximum !== undefined) schemaField.max = prop.maximum;
        if (prop.pattern && fieldType !== 'phone') schemaField.pattern = prop.pattern;

        schemaFields.push(schemaField);
      });
    }
    
    setFormData({
      name: entity.name,
      description: entity.description || "",
      domainId: entity.domainId,
      schemaFields
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingEntity) {
      updateMutation.mutate(formData);
    } else {
      createMutation.mutate(formData);
    }
  };

  const getDomainName = (domainId: string) => {
    return domains?.find(d => d.id === domainId)?.name || "Unknown Domain";
  };

  const getSchemaFields = (entity: EntityDefinition): SchemaField[] => {
    const existingSchema = entity.schema as any;
    const schemaFields: SchemaField[] = [];
    
    if (existingSchema?.properties) {
      Object.entries(existingSchema.properties).forEach(([name, prop]: [string, any]) => {
        let fieldType: SupportedFieldType = 'string';
        let enumValues: string[] | undefined = undefined;
        
        if (prop.enum && Array.isArray(prop.enum)) {
          fieldType = 'enum';
          enumValues = prop.enum;
        } else if (prop.format === 'email') {
          fieldType = 'email';
        } else if (prop.format === 'date') {
          fieldType = 'date';
        } else if (prop.format === 'uri') {
          fieldType = 'url';
        } else if (prop.type === 'integer') {
          fieldType = 'integer';
        } else if (prop.type === 'number') {
          fieldType = 'number';
        } else if (prop.type === 'boolean') {
          fieldType = 'boolean';
        } else if (prop.pattern === '^[+]?[1-9]?[0-9]{7,15}$') {
          fieldType = 'phone';
        }

        const schemaField: SchemaField = {
          name,
          type: fieldType,
          description: prop.description || '',
          required: existingSchema.required?.includes(name) || false,
          enumValues
        };

        if (prop['x-lov-id']) schemaField.lovId = prop['x-lov-id'];
        if (prop.minLength) schemaField.minLength = prop.minLength;
        if (prop.maxLength) schemaField.maxLength = prop.maxLength;
        if (prop.minimum !== undefined) schemaField.min = prop.minimum;
        if (prop.maximum !== undefined) schemaField.max = prop.maximum;
        if (prop.pattern && fieldType !== 'phone') schemaField.pattern = prop.pattern;

        schemaFields.push(schemaField);
      });
    }
    
    return schemaFields;
  };

  if (entitiesLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading entities...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-8">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Entity Management</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">
              Manage entities across all data domains with their attributes and relationships
            </p>
          </div>
          <Dialog 
            open={isCreateDialogOpen || !!editingEntity} 
            onOpenChange={(open) => {
              if (!open) {
                setIsCreateDialogOpen(false);
                setEditingEntity(null);
                resetForm();
              }
            }}
          >
            <DialogTrigger asChild>
              <Button 
                onClick={() => setIsCreateDialogOpen(true)}
                data-testid="button-create-entity"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Entity
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  {editingEntity ? "Edit Entity" : "Create New Entity"}
                </DialogTitle>
                <DialogDescription>
                  {editingEntity 
                    ? "Update entity information and attributes" 
                    : "Define a new entity with attributes for data management"
                  }
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="name">Entity Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Product SKU, Customer Profile"
                    required
                    disabled={!!editingEntity}
                    className={editingEntity ? "bg-muted cursor-not-allowed" : ""}
                    data-testid="input-entity-name"
                  />
                  {editingEntity && <p className="text-xs text-muted-foreground mt-1">Entity name cannot be changed after creation</p>}
                </div>

                <div>
                  <Label htmlFor="domainId">Data Domain</Label>
                  {editingEntity ? (
                    <>
                      <Input
                        id="domainId"
                        value={domains?.find(d => d.id === formData.domainId)?.name || ""}
                        disabled
                        className="bg-muted cursor-not-allowed"
                        data-testid="select-domain"
                      />
                      <p className="text-xs text-muted-foreground mt-1">Data domain cannot be changed after creation</p>
                    </>
                  ) : (
                    <Select
                      value={formData.domainId}
                      onValueChange={(value) => setFormData({ ...formData, domainId: value })}
                      required
                    >
                      <SelectTrigger data-testid="select-domain">
                        <SelectValue placeholder="Select a domain" />
                      </SelectTrigger>
                      <SelectContent>
                        {domains?.map((domain) => (
                          <SelectItem key={domain.id} value={domain.id!}>
                            {domain.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe this entity and its purpose"
                    rows={3}
                    data-testid="input-entity-description"
                  />
                </div>


                {/* Schema Fields Builder */}
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <Label>Schema Fields</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addSchemaField}
                      data-testid="button-add-field"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Field
                    </Button>
                  </div>
                  
                  {formData.schemaFields.length === 0 ? (
                    <div className="text-center py-6 border-2 border-dashed border-gray-200 rounded-lg">
                      <Database className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-sm text-gray-500">No fields defined yet</p>
                      <p className="text-xs text-gray-400">Click "Add Field" to start building your entity schema</p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-60 overflow-y-auto border rounded-lg p-3">
                      {formData.schemaFields.map((field, index) => (
                        <div key={index} className="p-3 border rounded-lg bg-gray-50 dark:bg-gray-800">
                          <div className="flex justify-between items-start mb-2">
                            <h4 className="font-medium text-sm">Field {index + 1}</h4>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeSchemaField(index)}
                              data-testid={`button-remove-field-${index}`}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Label className="text-xs">Field Name</Label>
                              <Input
                                value={field.name}
                                onChange={(e) => updateSchemaField(index, { name: e.target.value })}
                                placeholder="e.g., firstName"
                                className="h-8 text-sm"
                                data-testid={`input-field-name-${index}`}
                              />
                            </div>
                            
                            <div>
                              <Label className="text-xs">Type</Label>
                              <Select
                                value={field.type}
                                onValueChange={(value) => updateSchemaField(index, { type: value as SupportedFieldType })}
                              >
                                <SelectTrigger className="h-8 text-sm" data-testid={`select-field-type-${index}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="string">Text</SelectItem>
                                  <SelectItem value="number">Number</SelectItem>
                                  <SelectItem value="integer">Integer</SelectItem>
                                  <SelectItem value="boolean">Boolean</SelectItem>
                                  <SelectItem value="date">Date</SelectItem>
                                  <SelectItem value="email">Email</SelectItem>
                                  <SelectItem value="phone">Phone</SelectItem>
                                  <SelectItem value="url">URL</SelectItem>
                                  <SelectItem value="enum">Options (Enum)</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          
                          <div className="mt-2">
                            <Label className="text-xs">Description</Label>
                            <Input
                              value={field.description}
                              onChange={(e) => updateSchemaField(index, { description: e.target.value })}
                              placeholder="Describe this field"
                              className="h-8 text-sm"
                              data-testid={`input-field-description-${index}`}
                            />
                          </div>

                          {/* LOV Selector - Show for string and enum types */}
                          {(field.type === 'string' || field.type === 'enum') && lovs.length > 0 && (
                            <div className="mt-2">
                              <div className="flex items-center justify-between">
                                <Label className="text-xs flex items-center gap-1">
                                  <List className="h-3 w-3" />
                                  Reference Table (Optional)
                                </Label>
                                {field.lovId && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => updateSchemaField(index, { lovId: undefined })}
                                    className="h-5 px-2 text-xs"
                                  >
                                    Clear
                                  </Button>
                                )}
                              </div>
                              <Select
                                value={field.lovId || "none"}
                                onValueChange={(value) => updateSchemaField(index, { lovId: value === "none" ? undefined : value })}
                              >
                                <SelectTrigger className="h-8 text-sm" data-testid={`select-field-lov-${index}`}>
                                  <SelectValue placeholder="Select a reference table" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">No reference table</SelectItem>
                                  {lovs.map((lov) => (
                                    <SelectItem key={lov.id} value={lov.id}>
                                      {lov.name} {lov.category && `(${lov.category})`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              {field.lovId && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  Values will be populated from the selected reference table
                                </p>
                              )}
                            </div>
                          )}
                          
                          <div className="mt-2 flex items-center space-x-2">
                            <input
                              type="checkbox"
                              id={`required-${index}`}
                              checked={field.required}
                              onChange={(e) => updateSchemaField(index, { required: e.target.checked })}
                              className="rounded"
                              data-testid={`checkbox-field-required-${index}`}
                            />
                            <Label htmlFor={`required-${index}`} className="text-xs">Required field</Label>
                          </div>

                          {/* Enum Options Editor */}
                          {field.type === 'enum' && (
                            <div className="mt-3 p-2 border rounded bg-gray-50 dark:bg-gray-700">
                              <div className="flex items-center justify-between mb-2">
                                <Label className="text-xs font-medium">Enum Options</Label>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const currentOptions = field.enumValues || [];
                                    updateSchemaField(index, { 
                                      enumValues: [...currentOptions, `Option ${currentOptions.length + 1}`] 
                                    });
                                  }}
                                  className="h-6 px-2 text-xs"
                                  data-testid={`button-add-enum-option-${index}`}
                                >
                                  <Plus className="h-3 w-3 mr-1" />
                                  Add Option
                                </Button>
                              </div>
                              <div className="space-y-1">
                                {(field.enumValues || []).map((option, optionIndex) => (
                                  <div key={optionIndex} className="flex items-center space-x-2">
                                    <Input
                                      value={option}
                                      onChange={(e) => {
                                        const newOptions = [...(field.enumValues || [])];
                                        newOptions[optionIndex] = e.target.value;
                                        updateSchemaField(index, { enumValues: newOptions });
                                      }}
                                      placeholder={`Option ${optionIndex + 1}`}
                                      className="h-6 text-xs flex-1"
                                      data-testid={`input-enum-option-${index}-${optionIndex}`}
                                    />
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        const newOptions = [...(field.enumValues || [])];
                                        newOptions.splice(optionIndex, 1);
                                        updateSchemaField(index, { enumValues: newOptions });
                                      }}
                                      className="h-6 w-6 p-0"
                                      data-testid={`button-remove-enum-option-${index}-${optionIndex}`}
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  </div>
                                ))}
                                {(!field.enumValues || field.enumValues.length === 0) && (
                                  <p className="text-xs text-gray-500">No options added yet. Click "Add Option" to start.</p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Example Data Helper */}
                  {formData.schemaFields.length > 0 && (
                    <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                      <h4 className="text-sm font-medium mb-2">Example CSV Data Format:</h4>
                      <code className="text-xs block bg-white dark:bg-gray-800 p-2 rounded border">
                        {formData.schemaFields.map(f => f.name).join(",")}<br/>
                        {formData.schemaFields.map(field => {
                          switch(field.type) {
                            case 'number': return '123';
                            case 'boolean': return 'true';
                            default: return `"Sample ${field.name}"`;
                          }
                        }).join(",")}
                      </code>
                      <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                        Use this format when uploading CSV data for this entity
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsCreateDialogOpen(false);
                      setEditingEntity(null);
                      resetForm();
                    }}
                    data-testid="button-cancel-entity"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    data-testid="button-save-entity"
                  >
                    {createMutation.isPending || updateMutation.isPending ? "Saving..." : editingEntity ? "Update Entity" : "Create Entity"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Filters */}
        <div className="flex gap-4 items-center bg-white dark:bg-gray-800 p-4 rounded-lg border">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Search entities..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
                data-testid="input-search-entities"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-gray-600" />
            <Select value={selectedDomain} onValueChange={setSelectedDomain}>
              <SelectTrigger className="w-48" data-testid="select-filter-domain">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Domains</SelectItem>
                {domains?.map((domain) => (
                  <SelectItem key={domain.id} value={domain.id!}>
                    {domain.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Entities Table */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50 dark:bg-gray-700">
                <TableHead className="min-w-[200px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-xs">Entity Name</div>
                    <Input
                      placeholder="Filter..."
                      value={columnFilters.name || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, name: e.target.value }))}
                      className="h-7 text-xs"
                      data-testid="filter-name"
                    />
                  </div>
                </TableHead>
                <TableHead className="min-w-[180px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-xs">Domain</div>
                    <Input
                      placeholder="Filter..."
                      value={columnFilters.domain || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, domain: e.target.value }))}
                      className="h-7 text-xs"
                      data-testid="filter-domain"
                    />
                  </div>
                </TableHead>
                <TableHead className="min-w-[250px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-xs">Description</div>
                    <Input
                      placeholder="Filter..."
                      value={columnFilters.description || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, description: e.target.value }))}
                      className="h-7 text-xs"
                      data-testid="filter-description"
                    />
                  </div>
                </TableHead>
                <TableHead className="min-w-[100px]">
                  <div className="font-semibold">Fields</div>
                </TableHead>
                <TableHead className="min-w-[150px]">
                  <div className="font-semibold">Schema Status</div>
                </TableHead>
                <TableHead className="text-right min-w-[200px]">
                  <div className="font-semibold">Actions</div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEntities.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12">
                    <Database className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                      No entities found
                    </h3>
                    <p className="text-gray-600 dark:text-gray-400 mb-4">
                      {searchQuery || selectedDomain !== "all" || Object.values(columnFilters).some(v => v)
                        ? "Try adjusting your search or filters"
                        : "Create your first entity to get started with data management"
                      }
                    </p>
                    {!searchQuery && selectedDomain === "all" && !Object.values(columnFilters).some(v => v) && (
                      <Button onClick={() => setIsCreateDialogOpen(true)} data-testid="button-create-first-entity">
                        <Plus className="h-4 w-4 mr-2" />
                        Create Your First Entity
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                filteredEntities.map((entity) => (
                  <TableRow key={entity.id} data-testid={`row-entity-${entity.id}`}>
                    <TableCell className="font-medium" data-testid={`text-entity-name-${entity.id}`}>
                      <div className="flex items-center gap-2">
                        <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        {entity.name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {getDomainName(entity.domainId)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-gray-600 dark:text-gray-300 max-w-[250px] truncate">
                      {entity.description || '-'}
                    </TableCell>
                    <TableCell className="text-sm text-center">
                      <Badge variant="outline" className="text-xs">
                        {getSchemaFields(entity).length} fields
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={entity.schema ? "default" : "outline"}>
                        {entity.schema ? "Configured" : "Not configured"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setViewingEntity(entity)}
                          data-testid={`button-view-entity-${entity.id}`}
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEdit(entity)}
                          data-testid={`button-edit-entity-${entity.id}`}
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => deleteMutation.mutate(entity.id!)}
                          disabled={deleteMutation.isPending}
                          data-testid={`button-delete-entity-${entity.id}`}
                        >
                          <Trash2 className="h-4 w-4 mr-1" />
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* View Entity Dialog */}
        <Dialog open={!!viewingEntity} onOpenChange={(open) => !open && setViewingEntity(null)}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Entity Details</DialogTitle>
              <DialogDescription>
                View complete information about this entity
              </DialogDescription>
            </DialogHeader>
            {viewingEntity && (
              <div className="space-y-6">
                {/* Basic Information */}
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Basic Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium">Entity Name</Label>
                      <p className="text-sm mt-1">{viewingEntity.name}</p>
                    </div>
                    <div>
                      <Label className="text-sm font-medium">Domain</Label>
                      <p className="text-sm mt-1">
                        <Badge variant="secondary">{getDomainName(viewingEntity.domainId)}</Badge>
                      </p>
                    </div>
                    <div className="col-span-2">
                      <Label className="text-sm font-medium">Description</Label>
                      <p className="text-sm mt-1">{viewingEntity.description || "No description provided"}</p>
                    </div>
                  </div>
                </div>

                {/* Schema Fields */}
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Schema Fields</h3>
                  {getSchemaFields(viewingEntity).length > 0 ? (
                    <div className="border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Field Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Required</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>LOV</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {getSchemaFields(viewingEntity).map((field, index) => (
                            <TableRow key={index}>
                              <TableCell className="font-medium">{field.name}</TableCell>
                              <TableCell>
                                <Badge variant="outline">{field.type}</Badge>
                              </TableCell>
                              <TableCell>
                                {field.required ? (
                                  <Badge variant="destructive" className="text-xs">Required</Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-xs">Optional</Badge>
                                )}
                              </TableCell>
                              <TableCell className="max-w-xs">{field.description || "-"}</TableCell>
                              <TableCell>
                                {field.lovId ? (
                                  <Badge variant="secondary">
                                    {lovs?.find(l => l.id === field.lovId)?.name || "LOV"}
                                  </Badge>
                                ) : "-"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">No schema fields configured</p>
                  )}
                </div>

                {/* Example CSV Format */}
                {getSchemaFields(viewingEntity).length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold">Example CSV Format</h3>
                    <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                      <code className="text-xs block bg-white dark:bg-gray-800 p-2 rounded border">
                        {getSchemaFields(viewingEntity).map(f => f.name).join(",")}<br/>
                        {getSchemaFields(viewingEntity).map(field => {
                          switch(field.type) {
                            case 'number': return '123';
                            case 'boolean': return 'true';
                            case 'date': return '2024-01-01';
                            default: return `"Sample ${field.name}"`;
                          }
                        }).join(",")}
                      </code>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button onClick={() => setViewingEntity(null)} data-testid="button-close-view">
                    Close
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
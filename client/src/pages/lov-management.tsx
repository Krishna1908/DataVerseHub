import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, List, Settings, GitBranch, X, Eye } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { LovDefinition, LovValue, LovDependency } from "@shared/schema";
import { format } from "date-fns";

type EntityDefinition = typeof import("@shared/schema").entityDefinitions.$inferSelect;

export default function LovManagement() {
  const [selectedLov, setSelectedLov] = useState<LovDefinition | null>(null);
  const [showCreateLovDialog, setShowCreateLovDialog] = useState(false);
  const [showEditLovDialog, setShowEditLovDialog] = useState(false);
  const [showAddValueDialog, setShowAddValueDialog] = useState(false);
  const [showAddDependencyDialog, setShowAddDependencyDialog] = useState(false);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const { data: lovs = [] } = useQuery<LovDefinition[]>({
    queryKey: ["/api/lovs"],
  });

  const { data: allLovValues = [] } = useQuery<LovValue[]>({
    queryKey: ["/api/lov-values"],
  });

  const { data: lovValues = [] } = useQuery<LovValue[]>({
    queryKey: ["/api/lovs", selectedLov?.id, "values"],
    enabled: !!selectedLov,
  });

  const { data: entities = [] } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  const { data: dependencies = [] } = useQuery<LovDependency[]>({
    queryKey: ["/api/lov-dependencies"],
  });

  const createLovMutation = useMutation({
    mutationFn: async (data: any) => 
      await apiRequest("POST", "/api/lovs", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lovs"] });
      setShowCreateLovDialog(false);
      toast({ title: "LOV created successfully" });
    },
  });

  const updateLovMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) =>
      await apiRequest("PATCH", `/api/lovs/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lovs"] });
      setShowEditLovDialog(false);
      toast({ title: "LOV updated successfully" });
    },
  });

  const deleteLovMutation = useMutation({
    mutationFn: async (id: string) =>
      await apiRequest("DELETE", `/api/lovs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lovs"] });
      setSelectedLov(null);
      toast({ title: "LOV deleted successfully" });
    },
  });

  const createValueMutation = useMutation({
    mutationFn: async ({ lovId, data }: { lovId: string; data: any }) =>
      await apiRequest("POST", `/api/lovs/${lovId}/values`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lovs", selectedLov?.id, "values"] });
      setShowAddValueDialog(false);
      toast({ title: "Value added successfully" });
    },
  });

  const deleteValueMutation = useMutation({
    mutationFn: async (id: string) =>
      await apiRequest("DELETE", `/api/lov-values/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lovs", selectedLov?.id, "values"] });
      toast({ title: "Value deleted successfully" });
    },
  });

  const createDependencyMutation = useMutation({
    mutationFn: async (data: any) =>
      await apiRequest("POST", "/api/lov-dependencies", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lov-dependencies"] });
      setShowAddDependencyDialog(false);
      toast({ title: "Dependency created successfully" });
    },
  });

  const deleteDependencyMutation = useMutation({
    mutationFn: async (id: string) =>
      await apiRequest("DELETE", `/api/lov-dependencies/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/lov-dependencies"] });
      toast({ title: "Dependency deleted successfully" });
    },
  });

  const handleCreateLov = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    createLovMutation.mutate({
      name: formData.get("name"),
      description: formData.get("description"),
      category: formData.get("category"),
      isActive: true,
    });
  };

  const handleEditLov = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedLov) return;
    const formData = new FormData(e.currentTarget);
    updateLovMutation.mutate({
      id: selectedLov.id,
      data: {
        name: formData.get("name"),
        description: formData.get("description"),
        category: formData.get("category"),
      },
    });
  };

  const handleAddValue = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedLov) return;
    const formData = new FormData(e.currentTarget);
    createValueMutation.mutate({
      lovId: selectedLov.id,
      data: {
        value: formData.get("value"),
        displayLabel: formData.get("displayLabel"),
        description: formData.get("description"),
        sortOrder: parseInt(formData.get("sortOrder") as string) || 0,
        isActive: true,
      },
    });
  };

  const handleAddDependency = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    createDependencyMutation.mutate({
      parentLovId: formData.get("parentLovId"),
      childLovId: formData.get("childLovId"),
      description: formData.get("description"),
    });
  };

  // Helper functions for LOV table data
  const getValuesCount = (lovId: string) => {
    return allLovValues.filter(v => v.lovId === lovId).length;
  };

  const getUsedInEntities = (lovId: string) => {
    const usedIn: string[] = [];
    entities.forEach(entity => {
      if (entity.schema && typeof entity.schema === 'object' && 'properties' in entity.schema) {
        const properties = entity.schema.properties as Record<string, any>;
        Object.entries(properties).forEach(([fieldName, fieldDef]) => {
          if (fieldDef && typeof fieldDef === 'object' && fieldDef['x-lov-id'] === lovId) {
            usedIn.push(`${entity.name}.${fieldName}`);
          }
        });
      }
    });
    return usedIn;
  };

  // Filter LOVs based on column filters
  const filteredLovs = useMemo(() => {
    return lovs.filter((lov) => {
      if (columnFilters.name && !lov.name.toLowerCase().includes(columnFilters.name.toLowerCase())) {
        return false;
      }
      if (columnFilters.description && !(lov.description || '').toLowerCase().includes(columnFilters.description.toLowerCase())) {
        return false;
      }
      if (columnFilters.createdAt) {
        const createdDate = lov.createdAt ? format(new Date(lov.createdAt), 'yyyy-MM-dd') : '';
        if (!createdDate.includes(columnFilters.createdAt)) {
          return false;
        }
      }
      return true;
    });
  }, [lovs, columnFilters]);

  const handleDeleteLov = (lov: LovDefinition) => {
    if (confirm(`Are you sure you want to delete "${lov.name}"? This will also delete all its values.`)) {
      deleteLovMutation.mutate(lov.id);
    }
  };

  const handleDeleteValue = (value: LovValue) => {
    if (confirm(`Are you sure you want to delete "${value.displayLabel}"?`)) {
      deleteValueMutation.mutate(value.id);
    }
  };

  const handleDeleteDependency = (dep: LovDependency) => {
    if (confirm("Are you sure you want to delete this dependency?")) {
      deleteDependencyMutation.mutate(dep.id);
    }
  };

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">List of Values Management</h1>
            <p className="text-muted-foreground">
              Manage reusable reference tables and dependent picklists for your data models
            </p>
          </div>
          <Dialog open={showCreateLovDialog} onOpenChange={setShowCreateLovDialog}>
            <DialogTrigger asChild>
              <Button data-testid="button-create-lov">
                <Plus className="mr-2 h-4 w-4" />
                Create LOV
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New LOV</DialogTitle>
                <DialogDescription>
                  Create a new List of Values (reference table) for your data model
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateLov} className="space-y-4">
                <div>
                  <Label htmlFor="name">Name *</Label>
                  <Input id="name" name="name" required placeholder="e.g., Countries, Customer Types" data-testid="input-lov-name" />
                </div>
                <div>
                  <Label htmlFor="category">Category</Label>
                  <Input id="category" name="category" placeholder="e.g., Geography, Business" data-testid="input-lov-category" />
                </div>
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea id="description" name="description" placeholder="Describe the purpose of this LOV" data-testid="input-lov-description" />
                </div>
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateLovDialog(false)}>Cancel</Button>
                  <Button type="submit" data-testid="button-submit-lov">Create</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <Tabs defaultValue="lovs" className="w-full">
          <TabsList>
            <TabsTrigger value="lovs" data-testid="tab-lovs">
              <List className="mr-2 h-4 w-4" />
              LOV Definitions
            </TabsTrigger>
            <TabsTrigger value="values" data-testid="tab-values">
              <Settings className="mr-2 h-4 w-4" />
              Values
            </TabsTrigger>
            <TabsTrigger value="dependencies" data-testid="tab-dependencies">
              <GitBranch className="mr-2 h-4 w-4" />
              Dependencies
            </TabsTrigger>
          </TabsList>

          <TabsContent value="lovs" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>LOV Definitions</CardTitle>
                <CardDescription>
                  Reference tables that can be reused across multiple attributes
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="font-semibold">LOV Name</div>
                          <div className="relative">
                            <Input
                              placeholder="Filter by name..."
                              value={columnFilters.name || ""}
                              onChange={(e) => setColumnFilters({ ...columnFilters, name: e.target.value })}
                              className="h-8"
                              data-testid="filter-lov-name"
                            />
                            {columnFilters.name && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-8 w-8 p-0"
                                onClick={() => setColumnFilters({ ...columnFilters, name: "" })}
                                data-testid="clear-filter-name"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="font-semibold">Description</div>
                          <div className="relative">
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.description || ""}
                              onChange={(e) => setColumnFilters({ ...columnFilters, description: e.target.value })}
                              className="h-8"
                              data-testid="filter-lov-description"
                            />
                            {columnFilters.description && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-8 w-8 p-0"
                                onClick={() => setColumnFilters({ ...columnFilters, description: "" })}
                                data-testid="clear-filter-description"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="font-semibold">Values Count</div>
                      </TableHead>
                      <TableHead>
                        <div className="font-semibold">Used In</div>
                      </TableHead>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="font-semibold">Created Date</div>
                          <div className="relative">
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.createdAt || ""}
                              onChange={(e) => setColumnFilters({ ...columnFilters, createdAt: e.target.value })}
                              className="h-8"
                              data-testid="filter-lov-created-date"
                            />
                            {columnFilters.createdAt && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-8 w-8 p-0"
                                onClick={() => setColumnFilters({ ...columnFilters, createdAt: "" })}
                                data-testid="clear-filter-created-date"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="font-semibold">Status</div>
                      </TableHead>
                      <TableHead>
                        <div className="font-semibold">Actions</div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLovs.map((lov) => {
                      const valuesCount = getValuesCount(lov.id);
                      const usedIn = getUsedInEntities(lov.id);
                      
                      return (
                        <TableRow key={lov.id} data-testid={`row-lov-${lov.id}`}>
                          <TableCell className="font-medium" data-testid={`text-lov-name-${lov.id}`}>
                            {lov.name}
                          </TableCell>
                          <TableCell className="max-w-md">
                            <div className="truncate" title={lov.description || "-"} data-testid={`text-lov-description-${lov.id}`}>
                              {lov.description || "-"}
                            </div>
                          </TableCell>
                          <TableCell data-testid={`text-lov-values-count-${lov.id}`}>
                            <Badge variant="outline" className="font-mono">
                              {valuesCount}
                            </Badge>
                          </TableCell>
                          <TableCell data-testid={`text-lov-used-in-${lov.id}`}>
                            {usedIn.length > 0 ? (
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button variant="link" className="h-auto p-0" data-testid={`button-view-used-in-${lov.id}`}>
                                    {usedIn.length} {usedIn.length === 1 ? 'field' : 'fields'}
                                  </Button>
                                </DialogTrigger>
                                <DialogContent>
                                  <DialogHeader>
                                    <DialogTitle>Fields Using "{lov.name}"</DialogTitle>
                                    <DialogDescription>
                                      This LOV is referenced by the following entity fields
                                    </DialogDescription>
                                  </DialogHeader>
                                  <div className="space-y-2">
                                    {usedIn.map((field, idx) => (
                                      <div key={idx} className="p-2 bg-gray-50 dark:bg-gray-900 rounded font-mono text-sm">
                                        {field}
                                      </div>
                                    ))}
                                  </div>
                                </DialogContent>
                              </Dialog>
                            ) : (
                              <span className="text-muted-foreground text-sm">Not used</span>
                            )}
                          </TableCell>
                          <TableCell data-testid={`text-lov-created-date-${lov.id}`}>
                            {lov.createdAt ? format(new Date(lov.createdAt), 'MMM dd, yyyy') : '-'}
                          </TableCell>
                          <TableCell data-testid={`badge-lov-status-${lov.id}`}>
                            <Badge variant={lov.isActive ? "default" : "secondary"}>
                              {lov.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex space-x-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => { setSelectedLov(lov); setShowEditLovDialog(true); }}
                                data-testid={`button-edit-lov-${lov.id}`}
                                title="Edit LOV"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedLov(lov)}
                                data-testid={`button-view-values-${lov.id}`}
                                title="View values"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteLov(lov)}
                                data-testid={`button-delete-lov-${lov.id}`}
                                title="Delete LOV"
                              >
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredLovs.length === 0 && lovs.length > 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                          No LOVs match the current filters. Try adjusting your filters.
                        </TableCell>
                      </TableRow>
                    )}
                    {lovs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                          No LOVs defined yet. Click "Create LOV" to get started.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="values" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <CardTitle>LOV Values</CardTitle>
                    <CardDescription>
                      {selectedLov ? `Managing values for: ${selectedLov.name}` : "Select a LOV to manage its values"}
                    </CardDescription>
                  </div>
                  {selectedLov && (
                    <Button onClick={() => setShowAddValueDialog(true)} data-testid="button-add-value">
                      <Plus className="mr-2 h-4 w-4" />
                      Add Value
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* LOV Selector */}
                <div className="flex items-center gap-4 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
                  <Label htmlFor="selectLov" className="text-sm font-medium whitespace-nowrap">Select LOV:</Label>
                  <Select 
                    value={selectedLov?.id || ""} 
                    onValueChange={(value) => setSelectedLov(lovs.find(l => l.id === value) || null)}
                  >
                    <SelectTrigger className="w-full" id="selectLov" data-testid="select-lov-for-values">
                      <SelectValue placeholder="Choose a LOV to manage values" />
                    </SelectTrigger>
                    <SelectContent>
                      {lovs.map((lov) => (
                        <SelectItem key={lov.id} value={lov.id}>
                          {lov.name} {lov.category ? `(${lov.category})` : ''}
                        </SelectItem>
                      ))}
                      {lovs.length === 0 && (
                        <SelectItem value="none" disabled>No LOVs available - create one first</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {!selectedLov ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Use the dropdown above to select a LOV and manage its values
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Value</TableHead>
                        <TableHead>Display Label</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Sort Order</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lovValues.map((value) => (
                        <TableRow key={value.id} data-testid={`row-value-${value.id}`}>
                          <TableCell className="font-mono">{value.value}</TableCell>
                          <TableCell className="font-medium">{value.displayLabel}</TableCell>
                          <TableCell className="max-w-md truncate">{value.description || "-"}</TableCell>
                          <TableCell>{value.sortOrder}</TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteValue(value)}
                              data-testid={`button-delete-value-${value.id}`}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {lovValues.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                            No values defined yet. Click "Add Value" to add one.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dependencies" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>LOV Dependencies</CardTitle>
                    <CardDescription>
                      Define parent-child relationships for cascading dropdowns
                    </CardDescription>
                  </div>
                  <Button onClick={() => setShowAddDependencyDialog(true)} data-testid="button-add-dependency">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Dependency
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Parent LOV</TableHead>
                      <TableHead>Child LOV</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dependencies.map((dep) => {
                      const parentLov = lovs.find(l => l.id === dep.parentLovId);
                      const childLov = lovs.find(l => l.id === dep.childLovId);
                      return (
                        <TableRow key={dep.id} data-testid={`row-dependency-${dep.id}`}>
                          <TableCell className="font-medium">{parentLov?.name || "Unknown"}</TableCell>
                          <TableCell className="font-medium">{childLov?.name || "Unknown"}</TableCell>
                          <TableCell className="max-w-md truncate">{dep.description || "-"}</TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteDependency(dep)}
                              data-testid={`button-delete-dependency-${dep.id}`}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {dependencies.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                          No dependencies defined yet. Click "Add Dependency" to create one.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Edit LOV Dialog */}
        <Dialog open={showEditLovDialog} onOpenChange={setShowEditLovDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit LOV</DialogTitle>
              <DialogDescription>Update the LOV definition</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleEditLov} className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Name *</Label>
                <Input 
                  id="edit-name" 
                  name="name" 
                  required 
                  defaultValue={selectedLov?.name} 
                  disabled
                  className="bg-muted cursor-not-allowed"
                  data-testid="input-edit-lov-name" 
                />
                <p className="text-xs text-muted-foreground mt-1">LOV name cannot be changed as it may be referenced elsewhere</p>
              </div>
              <div>
                <Label htmlFor="edit-category">Category</Label>
                <Input id="edit-category" name="category" defaultValue={selectedLov?.category || ""} data-testid="input-edit-lov-category" />
              </div>
              <div>
                <Label htmlFor="edit-description">Description</Label>
                <Textarea id="edit-description" name="description" defaultValue={selectedLov?.description || ""} data-testid="input-edit-lov-description" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setShowEditLovDialog(false)}>Cancel</Button>
                <Button type="submit" data-testid="button-submit-edit-lov">Save</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Add Value Dialog */}
        <Dialog open={showAddValueDialog} onOpenChange={setShowAddValueDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Value to {selectedLov?.name}</DialogTitle>
              <DialogDescription>Add a new value to this LOV</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddValue} className="space-y-4">
              <div>
                <Label htmlFor="value">Value *</Label>
                <Input id="value" name="value" required placeholder="Unique identifier" data-testid="input-value" />
              </div>
              <div>
                <Label htmlFor="displayLabel">Display Label *</Label>
                <Input id="displayLabel" name="displayLabel" required placeholder="User-friendly name" data-testid="input-display-label" />
              </div>
              <div>
                <Label htmlFor="value-description">Description</Label>
                <Textarea id="value-description" name="description" placeholder="Optional description" data-testid="input-value-description" />
              </div>
              <div>
                <Label htmlFor="sortOrder">Sort Order</Label>
                <Input id="sortOrder" name="sortOrder" type="number" defaultValue={0} data-testid="input-sort-order" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setShowAddValueDialog(false)}>Cancel</Button>
                <Button type="submit" data-testid="button-submit-value">Add Value</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Add Dependency Dialog */}
        <Dialog open={showAddDependencyDialog} onOpenChange={setShowAddDependencyDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create LOV Dependency</DialogTitle>
              <DialogDescription>Define a parent-child relationship for cascading dropdowns</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddDependency} className="space-y-4">
              <div>
                <Label htmlFor="parentLovId">Parent LOV *</Label>
                <Select name="parentLovId" required>
                  <SelectTrigger data-testid="select-parent-lov">
                    <SelectValue placeholder="Select parent LOV" />
                  </SelectTrigger>
                  <SelectContent>
                    {lovs.map((lov) => (
                      <SelectItem key={lov.id} value={lov.id}>{lov.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="childLovId">Child LOV *</Label>
                <Select name="childLovId" required>
                  <SelectTrigger data-testid="select-child-lov">
                    <SelectValue placeholder="Select child LOV" />
                  </SelectTrigger>
                  <SelectContent>
                    {lovs.map((lov) => (
                      <SelectItem key={lov.id} value={lov.id}>{lov.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="dep-description">Description</Label>
                <Textarea id="dep-description" name="description" placeholder="e.g., Cities depend on selected Country" data-testid="input-dependency-description" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setShowAddDependencyDialog(false)}>Cancel</Button>
                <Button type="submit" data-testid="button-submit-dependency">Create Dependency</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataDomain } from "@shared/schema";
import { 
  Plus, 
  Edit, 
  Trash2, 
  Database, 
  Users, 
  Truck, 
  ShoppingCart, 
  Handshake,
  ArrowRight,
  CheckCircle,
  Info
} from "lucide-react";

type EntityDefinition = typeof import("@shared/schema").entityDefinitions.$inferSelect;

const domainIcons = {
  "fas fa-shopping-cart": ShoppingCart,
  "fas fa-user": Users,
  "fas fa-truck": Truck,
  "fas fa-handshake": Handshake,
  "fas fa-database": Database,
};

const domainColors = [
  { value: "blue", label: "Blue", class: "bg-blue-100 text-blue-600" },
  { value: "green", label: "Green", class: "bg-green-100 text-green-600" },
  { value: "purple", label: "Purple", class: "bg-purple-100 text-purple-600" },
  { value: "orange", label: "Orange", class: "bg-orange-100 text-orange-600" },
  { value: "red", label: "Red", class: "bg-red-100 text-red-600" },
];

export default function DomainModelSetup() {
  // Shared state
  const [activeTab, setActiveTab] = useState("domains");
  
  // Domain state
  const [isDomainDialogOpen, setIsDomainDialogOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<DataDomain | null>(null);
  const [domainFormData, setDomainFormData] = useState({
    name: "",
    description: "",
    icon: "fas fa-database",
    color: "blue"
  });

  // Entity state
  const [isEntityDialogOpen, setIsEntityDialogOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<EntityDefinition | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string>("all");
  const [entityFormData, setEntityFormData] = useState({
    name: "",
    description: "",
    domainId: "",
    schema: {} as any
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Data fetching
  const { data: domains, isLoading: domainsLoading } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  const { data: entities, isLoading: entitiesLoading } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Progress calculation
  const domainsCount = domains?.length || 0;
  const entitiesCount = entities?.length || 0;
  const setupProgress = Math.round(((domainsCount > 0 ? 50 : 0) + (entitiesCount > 0 ? 50 : 0)));

  // Filter entities
  const filteredEntities = entities?.filter((entity: EntityDefinition) => {
    const matchesDomain = selectedDomain === "all" || entity.domainId === selectedDomain;
    return matchesDomain;
  }) || [];

  // Domain mutations
  const createDomainMutation = useMutation({
    mutationFn: async (data: typeof domainFormData) => {
      await apiRequest("POST", "/api/domains", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      setIsDomainDialogOpen(false);
      resetDomainForm();
      toast({
        title: "Domain Created",
        description: "Your data domain has been created successfully. Now add entities to it!",
      });
      // Auto-switch to entities tab after creating first domain
      if (domainsCount === 0) {
        setTimeout(() => setActiveTab("entities"), 1000);
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateDomainMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<typeof domainFormData> }) => {
      await apiRequest("PUT", `/api/domains/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      setEditingDomain(null);
      resetDomainForm();
      toast({
        title: "Success",
        description: "Domain updated successfully",
      });
    },
  });

  const deleteDomainMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/domains/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      toast({
        title: "Success",
        description: "Domain deleted successfully",
      });
    },
  });

  // Entity mutations
  const createEntityMutation = useMutation({
    mutationFn: async (data: typeof entityFormData) => {
      await apiRequest("POST", "/api/entities", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/entities"] });
      setIsEntityDialogOpen(false);
      resetEntityForm();
      toast({
        title: "Entity Created",
        description: "Your entity has been created successfully!",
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

  const updateEntityMutation = useMutation({
    mutationFn: async (data: typeof entityFormData) => {
      await apiRequest("PUT", `/api/entities/${editingEntity?.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/entities"] });
      setEditingEntity(null);
      resetEntityForm();
      toast({
        title: "Success",
        description: "Entity updated successfully",
      });
    },
  });

  const deleteEntityMutation = useMutation({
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
  });

  // Helper functions
  const resetDomainForm = () => {
    setDomainFormData({
      name: "",
      description: "",
      icon: "fas fa-database",
      color: "blue"
    });
  };

  const resetEntityForm = () => {
    setEntityFormData({
      name: "",
      description: "",
      domainId: "",
      schema: {}
    });
  };

  const handleCreateDomain = () => {
    resetDomainForm();
    setIsDomainDialogOpen(true);
  };

  const handleEditDomain = (domain: DataDomain) => {
    setEditingDomain(domain);
    setDomainFormData({
      name: domain.name,
      description: domain.description || "",
      icon: domain.icon || "fas fa-database",
      color: domain.color || "blue"
    });
  };

  const handleSubmitDomain = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDomain) {
      updateDomainMutation.mutate({ id: editingDomain.id, data: domainFormData });
    } else {
      createDomainMutation.mutate(domainFormData);
    }
  };

  const handleDeleteDomain = (domain: DataDomain) => {
    if (confirm(`Are you sure you want to delete the "${domain.name}" domain?`)) {
      deleteDomainMutation.mutate(domain.id);
    }
  };

  const handleCreateEntity = () => {
    resetEntityForm();
    setIsEntityDialogOpen(true);
  };

  const handleEditEntity = (entity: EntityDefinition) => {
    setEditingEntity(entity);
    setEntityFormData({
      name: entity.name,
      description: entity.description || "",
      domainId: entity.domainId,
      schema: entity.schema || {}
    });
  };

  const handleSubmitEntity = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingEntity) {
      updateEntityMutation.mutate(entityFormData);
    } else {
      createEntityMutation.mutate(entityFormData);
    }
  };

  const handleDeleteEntity = (entity: EntityDefinition) => {
    if (confirm(`Are you sure you want to delete the "${entity.name}" entity?`)) {
      deleteEntityMutation.mutate(entity.id);
    }
  };

  const getIconComponent = (iconName: string) => {
    return domainIcons[iconName as keyof typeof domainIcons] || Database;
  };

  const getColorClass = (colorName: string) => {
    const color = domainColors.find(c => c.value === colorName);
    return color?.class || "bg-blue-100 text-blue-600";
  };

  const getDomainName = (domainId: string) => {
    return domains?.find(d => d.id === domainId)?.name || "Unknown Domain";
  };

  if (domainsLoading || entitiesLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading your data model...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header with Progress */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-3xl font-bold text-foreground" data-testid="text-setup-title">
                Domain & Data Model Setup
              </h2>
              <p className="text-muted-foreground">
                Define your business domains and the data entities within them
              </p>
            </div>
            {setupProgress > 0 && (
              <div className="text-right">
                <p className="text-sm font-medium text-foreground mb-1">Setup Progress</p>
                <div className="flex items-center space-x-2">
                  <Progress value={setupProgress} className="w-32" />
                  <span className="text-sm text-muted-foreground">{setupProgress}%</span>
                </div>
              </div>
            )}
          </div>

          {/* Progress Guide */}
          {setupProgress < 100 && (
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="p-4">
                <div className="flex items-start space-x-3">
                  <Info className="w-5 h-5 text-primary mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {domainsCount === 0 
                        ? "Get started by creating your first data domain"
                        : entitiesCount === 0 
                        ? "Great! Now define entities within your domains" 
                        : "Your data model is taking shape"
                      }
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {domainsCount === 0 
                        ? "Domains organize your data by business area (e.g., Customer, Product, Order)"
                        : entitiesCount === 0 
                        ? "Entities are the specific data types within each domain (e.g., Customer Profile, Product SKU)"
                        : "Continue adding more domains and entities as needed"
                      }
                    </p>
                  </div>
                  {domainsCount > 0 && entitiesCount === 0 && (
                    <Button 
                      size="sm" 
                      onClick={() => setActiveTab("entities")}
                      data-testid="button-continue-to-entities"
                    >
                      Continue
                      <ArrowRight className="w-3 h-3 ml-1" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Tabs for Domains and Entities */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="domains" className="flex items-center" data-testid="tab-domains">
              <Database className="w-4 h-4 mr-2" />
              Data Domains ({domainsCount})
              {domainsCount > 0 && <CheckCircle className="w-3 h-3 ml-2 text-green-500" />}
            </TabsTrigger>
            <TabsTrigger 
              value="entities" 
              className="flex items-center" 
              data-testid="tab-entities"
              disabled={domainsCount === 0}
            >
              <Edit className="w-4 h-4 mr-2" />
              Entities ({entitiesCount})
              {entitiesCount > 0 && <CheckCircle className="w-3 h-3 ml-2 text-green-500" />}
            </TabsTrigger>
          </TabsList>

          {/* Domains Tab */}
          <TabsContent value="domains" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold text-foreground">Data Domains</h3>
                <p className="text-sm text-muted-foreground">
                  Business areas that organize your master data
                </p>
              </div>
              <Button onClick={handleCreateDomain} data-testid="button-create-domain">
                <Plus className="mr-2 h-4 w-4" />
                Create Domain
              </Button>
            </div>

            {/* Domains Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {domains?.map((domain) => {
                const IconComponent = getIconComponent(domain.icon || "fas fa-database");
                const colorClass = getColorClass(domain.color || "blue");
                
                return (
                  <Card key={domain.id} className="hover:shadow-md transition-shadow" data-testid={`card-domain-${domain.id}`}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${colorClass}`}>
                            <IconComponent className="h-6 w-6" />
                          </div>
                          <div>
                            <CardTitle className="text-lg">{domain.name}</CardTitle>
                            {domain.isActive ? (
                              <Badge variant="default">Active</Badge>
                            ) : (
                              <Badge variant="secondary">Inactive</Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditDomain(domain)}
                            data-testid={`button-edit-domain-${domain.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteDomain(domain)}
                            data-testid={`button-delete-domain-${domain.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <CardDescription className="text-sm text-muted-foreground mb-4">
                        {domain.description || "No description provided"}
                      </CardDescription>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Created: {new Date(domain.createdAt!).toLocaleDateString()}</span>
                        <span>{entities?.filter(e => e.domainId === domain.id).length || 0} entities</span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Empty State for Domains */}
            {domains?.length === 0 && (
              <Card className="text-center py-12">
                <CardContent>
                  <Database className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Data Domains Yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Create your first data domain to start organizing your master data by business area.
                  </p>
                  <Button onClick={handleCreateDomain}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create First Domain
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Entities Tab */}
          <TabsContent value="entities" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold text-foreground">Data Entities</h3>
                <p className="text-sm text-muted-foreground">
                  Specific data structures within your domains
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <Select value={selectedDomain} onValueChange={setSelectedDomain}>
                  <SelectTrigger className="w-48" data-testid="select-domain-filter">
                    <SelectValue placeholder="Filter by domain" />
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
                <Button 
                  onClick={handleCreateEntity} 
                  disabled={domainsCount === 0}
                  data-testid="button-create-entity"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Create Entity
                </Button>
              </div>
            </div>

            {/* Entities List */}
            {filteredEntities.length > 0 ? (
              <div className="grid gap-4">
                {filteredEntities.map((entity) => (
                  <Card key={entity.id} className="hover:shadow-sm transition-shadow" data-testid={`card-entity-${entity.id}`}>
                    <CardContent className="p-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-4">
                          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                            <Edit className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <h4 className="text-lg font-semibold text-foreground">{entity.name}</h4>
                            <p className="text-sm text-muted-foreground mb-1">
                              {entity.description || "No description provided"}
                            </p>
                            <Badge variant="outline">{getDomainName(entity.domainId)}</Badge>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditEntity(entity)}
                            data-testid={`button-edit-entity-${entity.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteEntity(entity)}
                            data-testid={`button-delete-entity-${entity.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : domainsCount === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Database className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">Create Domains First</h3>
                  <p className="text-muted-foreground mb-4">
                    You need to create at least one data domain before you can add entities.
                  </p>
                  <Button onClick={() => setActiveTab("domains")}>
                    <ArrowRight className="mr-2 h-4 w-4" />
                    Go to Domains
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <Card className="text-center py-12">
                <CardContent>
                  <Edit className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Entities Yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Add your first entity to start defining the data structures in your domains.
                  </p>
                  <Button onClick={handleCreateEntity}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create First Entity
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>

        {/* Domain Create/Edit Dialog */}
        <Dialog open={isDomainDialogOpen || !!editingDomain} onOpenChange={(open) => {
          if (!open) {
            setIsDomainDialogOpen(false);
            setEditingDomain(null);
            resetDomainForm();
          }
        }}>
          <DialogContent data-testid="dialog-domain-form">
            <DialogHeader>
              <DialogTitle>
                {editingDomain ? "Edit Domain" : "Create Data Domain"}
              </DialogTitle>
              <DialogDescription>
                {editingDomain 
                  ? "Update domain information and settings"
                  : "Define a new business domain to organize your data"
                }
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmitDomain} className="space-y-4">
              <div>
                <Label htmlFor="domain-name">Domain Name</Label>
                <Input
                  id="domain-name"
                  value={domainFormData.name}
                  onChange={(e) => setDomainFormData({ ...domainFormData, name: e.target.value })}
                  placeholder="e.g., Customer, Product, Order"
                  required
                  data-testid="input-domain-name"
                />
              </div>

              <div>
                <Label htmlFor="domain-description">Description</Label>
                <Textarea
                  id="domain-description"
                  value={domainFormData.description}
                  onChange={(e) => setDomainFormData({ ...domainFormData, description: e.target.value })}
                  placeholder="Describe this domain and what data it contains"
                  rows={3}
                  data-testid="input-domain-description"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="domain-icon">Icon</Label>
                  <Select
                    value={domainFormData.icon}
                    onValueChange={(value) => setDomainFormData({ ...domainFormData, icon: value })}
                  >
                    <SelectTrigger data-testid="select-domain-icon">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fas fa-shopping-cart">Shopping Cart</SelectItem>
                      <SelectItem value="fas fa-user">User</SelectItem>
                      <SelectItem value="fas fa-truck">Truck</SelectItem>
                      <SelectItem value="fas fa-handshake">Handshake</SelectItem>
                      <SelectItem value="fas fa-database">Database</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="domain-color">Color</Label>
                  <Select
                    value={domainFormData.color}
                    onValueChange={(value) => setDomainFormData({ ...domainFormData, color: value })}
                  >
                    <SelectTrigger data-testid="select-domain-color">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {domainColors.map((color) => (
                        <SelectItem key={color.value} value={color.value}>
                          {color.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsDomainDialogOpen(false);
                    setEditingDomain(null);
                    resetDomainForm();
                  }}
                  data-testid="button-cancel-domain"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createDomainMutation.isPending || updateDomainMutation.isPending}
                  data-testid="button-save-domain"
                >
                  {createDomainMutation.isPending || updateDomainMutation.isPending 
                    ? "Saving..." 
                    : editingDomain 
                    ? "Update Domain" 
                    : "Create Domain"
                  }
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Entity Create/Edit Dialog */}
        <Dialog open={isEntityDialogOpen || !!editingEntity} onOpenChange={(open) => {
          if (!open) {
            setIsEntityDialogOpen(false);
            setEditingEntity(null);
            resetEntityForm();
          }
        }}>
          <DialogContent className="max-w-2xl" data-testid="dialog-entity-form">
            <DialogHeader>
              <DialogTitle>
                {editingEntity ? "Edit Entity" : "Create Entity"}
              </DialogTitle>
              <DialogDescription>
                {editingEntity 
                  ? "Update entity information and attributes" 
                  : "Define a new data entity within a domain"
                }
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmitEntity} className="space-y-4">
              <div>
                <Label htmlFor="entity-name">Entity Name</Label>
                <Input
                  id="entity-name"
                  value={entityFormData.name}
                  onChange={(e) => setEntityFormData({ ...entityFormData, name: e.target.value })}
                  placeholder="e.g., Customer Profile, Product SKU"
                  required
                  data-testid="input-entity-name"
                />
              </div>

              <div>
                <Label htmlFor="entity-domain">Domain</Label>
                <Select
                  value={entityFormData.domainId}
                  onValueChange={(value) => setEntityFormData({ ...entityFormData, domainId: value })}
                  required
                >
                  <SelectTrigger data-testid="select-entity-domain">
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
              </div>

              <div>
                <Label htmlFor="entity-description">Description</Label>
                <Textarea
                  id="entity-description"
                  value={entityFormData.description}
                  onChange={(e) => setEntityFormData({ ...entityFormData, description: e.target.value })}
                  placeholder="Describe this entity and its purpose"
                  rows={3}
                  data-testid="input-entity-description"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsEntityDialogOpen(false);
                    setEditingEntity(null);
                    resetEntityForm();
                  }}
                  data-testid="button-cancel-entity"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createEntityMutation.isPending || updateEntityMutation.isPending}
                  data-testid="button-save-entity"
                >
                  {createEntityMutation.isPending || updateEntityMutation.isPending 
                    ? "Saving..." 
                    : editingEntity 
                    ? "Update Entity" 
                    : "Create Entity"
                  }
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
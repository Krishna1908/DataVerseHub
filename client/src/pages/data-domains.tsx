import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataDomain } from "@shared/schema";
import { Plus, Edit, Trash2, Database, Users, Truck, ShoppingCart, Handshake, Eye } from "lucide-react";
import { Link, useLocation } from "wouter";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

export default function DataDomains() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<DataDomain | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    icon: "fas fa-database",
    color: "blue"
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const { data: domains, isLoading } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  const { data: entities } = useQuery<any[]>({
    queryKey: ["/api/entities"],
  });

  const { data: records } = useQuery<any[]>({
    queryKey: ["/api/records"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await apiRequest("POST", "/api/domains", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      setIsCreateDialogOpen(false);
      resetForm();
      toast({
        title: "Success",
        description: "Data domain created successfully",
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
    mutationFn: async ({ id, data }: { id: string; data: Partial<typeof formData> }) => {
      await apiRequest("PUT", `/api/domains/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      setEditingDomain(null);
      resetForm();
      toast({
        title: "Success",
        description: "Data domain updated successfully",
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

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/domains/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/domains"] });
      toast({
        title: "Success",
        description: "Data domain deleted successfully",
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
      icon: "fas fa-database",
      color: "blue"
    });
  };

  const handleCreate = () => {
    setIsCreateDialogOpen(true);
    resetForm();
  };

  const handleEdit = (domain: DataDomain) => {
    setEditingDomain(domain);
    setFormData({
      name: domain.name,
      description: domain.description || "",
      icon: domain.icon || "fas fa-database",
      color: domain.color || "blue"
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDomain) {
      updateMutation.mutate({ id: editingDomain.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleDelete = (domain: DataDomain) => {
    if (confirm(`Are you sure you want to delete the "${domain.name}" domain?`)) {
      deleteMutation.mutate(domain.id);
    }
  };

  const getIconComponent = (iconName: string) => {
    return domainIcons[iconName as keyof typeof domainIcons] || Database;
  };

  const getColorClass = (colorName: string) => {
    const color = domainColors.find(c => c.value === colorName);
    return color?.class || "bg-blue-100 text-blue-600";
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading data domains...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Clean Professional Header */}
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-4">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900 dark:text-white">Data Domains</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              Manage business domains and their data structures
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <Input
              type="text"
              placeholder="Search domains..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-64"
              data-testid="input-search-domains"
            />
            <Button onClick={handleCreate} data-testid="button-create-domain">
              <Plus className="mr-2 h-4 w-4" />
              New Domain
            </Button>
          </div>
        </div>

        {/* Business Data Table */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50 dark:bg-gray-700">
                <TableHead className="w-16">
                  <div className="font-semibold">Icon</div>
                </TableHead>
                <TableHead className="min-w-[180px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-xs">Domain Name</div>
                    <Input
                      placeholder="Filter..."
                      value={columnFilters.name || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, name: e.target.value }))}
                      className="h-7 text-xs"
                      data-testid="filter-name"
                    />
                  </div>
                </TableHead>
                <TableHead className="min-w-[200px]">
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
                  <div className="font-semibold">Entities</div>
                </TableHead>
                <TableHead className="min-w-[100px]">
                  <div className="font-semibold">Records</div>
                </TableHead>
                <TableHead className="min-w-[100px]">
                  <div className="font-semibold">Status</div>
                </TableHead>
                <TableHead className="min-w-[150px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-xs">Created Date</div>
                    <Input
                      placeholder="Filter..."
                      value={columnFilters.createdAt || ''}
                      onChange={(e) => setColumnFilters(prev => ({ ...prev, createdAt: e.target.value }))}
                      className="h-7 text-xs"
                      data-testid="filter-createdAt"
                    />
                  </div>
                </TableHead>
                <TableHead className="w-32">
                  <div className="font-semibold">Actions</div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {domains?.filter((domain) => {
                // Global search filter
                if (searchQuery) {
                  const searchLower = searchQuery.toLowerCase();
                  const description = domain.description?.toLowerCase() ?? "";
                  const matchesGlobalSearch = domain.name.toLowerCase().includes(searchLower) || 
                         description.includes(searchLower);
                  if (!matchesGlobalSearch) return false;
                }
                
                // Column-specific filters
                if (columnFilters.name && !domain.name.toLowerCase().includes(columnFilters.name.toLowerCase())) {
                  return false;
                }
                if (columnFilters.description && !(domain.description || '').toLowerCase().includes(columnFilters.description.toLowerCase())) {
                  return false;
                }
                if (columnFilters.createdAt && !String(domain.createdAt || '').toLowerCase().includes(columnFilters.createdAt.toLowerCase())) {
                  return false;
                }
                
                return true;
              }).map((domain) => {
                const domainEntities = entities?.filter((entity: any) => entity.domainId === domain.id) || [];
                const domainRecords = records?.filter((record: any) => 
                  domainEntities.some((entity: any) => entity.id === record.entityId)
                ) || [];
                
                return (
                  <TableRow 
                    key={domain.id} 
                    className="hover:bg-gray-50 dark:hover:bg-gray-700"
                    data-testid={`row-domain-${domain.id}`}
                  >
                    <TableCell>
                      <div 
                        className={`w-10 h-10 rounded-md flex items-center justify-center ${getColorClass(domain.color || "blue")}`}
                        data-testid={`icon-domain-${domain.id}`}
                      >
                        {React.createElement(getIconComponent(domain.icon || "fas fa-database"), { className: "h-5 w-5" })}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      <span className="text-gray-900 dark:text-white">{domain.name}</span>
                    </TableCell>
                    <TableCell className="text-gray-600 dark:text-gray-300 max-w-md truncate">
                      {domain.description || "No description provided"}
                    </TableCell>
                    <TableCell className="text-gray-900 dark:text-white font-medium">
                      {domainEntities.length.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-gray-900 dark:text-white font-medium">
                      {domainRecords.length.toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {domain.isActive ? (
                        <Badge variant="default" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
                          Inactive
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-gray-600 dark:text-gray-300">
                      {domain.createdAt ? new Date(domain.createdAt).toLocaleDateString() : "N/A"}
                    </TableCell>
                    <TableCell>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLocation(`/domains/${domain.id}`);
                        }}
                        data-testid={`button-view-domain-${domain.id}`}
                        className="h-8 w-8 p-0"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleEdit(domain);
                        }}
                        data-testid={`button-edit-domain-${domain.id}`}
                        className="h-8 w-8 p-0"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDelete(domain);
                        }}
                        data-testid={`button-delete-domain-${domain.id}`}
                        className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:text-red-300 dark:hover:bg-red-900/20"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Empty State */}
        {(!domains || domains.length === 0) && (
          <div className="text-center py-16">
            <Database className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">No Active Data Domains</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              No domains with data found. Create domains and add entities to get started.
            </p>
            <Button onClick={handleCreate}>
              <Plus className="mr-2 h-4 w-4" />
              New Domain
            </Button>
          </div>
        )}

        {/* Create/Edit Dialog */}
        <Dialog open={isCreateDialogOpen || !!editingDomain} onOpenChange={(open) => {
          if (!open) {
            setIsCreateDialogOpen(false);
            setEditingDomain(null);
            resetForm();
          }
        }}>
          <DialogContent data-testid="dialog-domain-form">
            <DialogHeader>
              <DialogTitle>
                {editingDomain ? "Edit Data Domain" : "Create Data Domain"}
              </DialogTitle>
              <DialogDescription>
                {editingDomain 
                  ? "Update the data domain configuration"
                  : "Define a new data domain for organizing your master data entities"
                }
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">Domain Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Customer, Product, Supplier"
                  required
                  data-testid="input-domain-name"
                />
              </div>
              
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe the purpose and scope of this domain"
                  rows={3}
                  data-testid="textarea-domain-description"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="icon">Icon</Label>
                  <Select value={formData.icon} onValueChange={(value) => setFormData({ ...formData, icon: value })}>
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
                  <Label htmlFor="color">Color</Label>
                  <Select value={formData.color} onValueChange={(value) => setFormData({ ...formData, color: value })}>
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
              
              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsCreateDialogOpen(false);
                    setEditingDomain(null);
                    resetForm();
                  }}
                  data-testid="button-cancel-domain"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-save-domain"
                >
                  {createMutation.isPending || updateMutation.isPending ? "Saving..." : "Save Domain"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

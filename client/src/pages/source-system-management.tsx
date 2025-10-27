import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { MainLayout } from "@/components/layout/main-layout";
import { Plus, Edit, Trash2, Database, AlertCircle } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { z } from "zod";
import type { SourceSystem } from "@shared/schema";

const sourceSystemSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  description: z.string().optional(),
  systemType: z.string().optional(),
  isActive: z.boolean().default(true),
});

type SourceSystemForm = z.infer<typeof sourceSystemSchema>;

export default function SourceSystemManagement() {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [selectedSystem, setSelectedSystem] = useState<SourceSystem | null>(null);
  const { toast } = useToast();

  const { data: sourceSystems = [], isLoading } = useQuery<SourceSystem[]>({
    queryKey: ["/api/source-systems"],
  });

  const createForm = useForm<SourceSystemForm>({
    resolver: zodResolver(sourceSystemSchema),
    defaultValues: {
      name: "",
      description: "",
      systemType: "",
      isActive: true,
    },
  });

  const editForm = useForm<SourceSystemForm>({
    resolver: zodResolver(sourceSystemSchema),
  });

  const createMutation = useMutation({
    mutationFn: async (data: SourceSystemForm) => 
      await apiRequest("POST", "/api/source-systems", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/source-systems"] });
      setShowCreateDialog(false);
      createForm.reset();
      toast({ title: "Source system created successfully" });
    },
    onError: () => {
      toast({ 
        title: "Error", 
        description: "Failed to create source system", 
        variant: "destructive" 
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: SourceSystemForm }) =>
      await apiRequest("PATCH", `/api/source-systems/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/source-systems"] });
      setShowEditDialog(false);
      setSelectedSystem(null);
      toast({ title: "Source system updated successfully" });
    },
    onError: () => {
      toast({ 
        title: "Error", 
        description: "Failed to update source system", 
        variant: "destructive" 
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) =>
      await apiRequest("DELETE", `/api/source-systems/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/source-systems"] });
      toast({ title: "Source system deleted successfully" });
    },
    onError: () => {
      toast({ 
        title: "Error", 
        description: "Failed to delete source system", 
        variant: "destructive" 
      });
    },
  });

  const handleEdit = (system: SourceSystem) => {
    setSelectedSystem(system);
    editForm.reset({
      name: system.name,
      description: system.description || "",
      systemType: system.systemType || "",
      isActive: system.isActive,
    });
    setShowEditDialog(true);
  };

  const handleDelete = (system: SourceSystem) => {
    if (confirm(`Are you sure you want to delete "${system.name}"?`)) {
      deleteMutation.mutate(system.id);
    }
  };

  const onCreateSubmit = (data: SourceSystemForm) => {
    createMutation.mutate(data);
  };

  const onEditSubmit = (data: SourceSystemForm) => {
    if (selectedSystem) {
      updateMutation.mutate({ id: selectedSystem.id, data });
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Source System Management</h1>
            <p className="text-muted-foreground mt-2">
              Manage source systems for data lineage tracking
            </p>
          </div>
          <Button onClick={() => setShowCreateDialog(true)} data-testid="button-create-source-system">
            <Plus className="mr-2 h-4 w-4" />
            New Source System
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Database className="h-5 w-5" />
              <span>Source Systems</span>
            </CardTitle>
            <CardDescription>
              Define source systems to track data lineage
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">Loading...</div>
            ) : sourceSystems.length === 0 ? (
              <div className="text-center py-12">
                <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No source systems defined</h3>
                <p className="text-muted-foreground mb-4">
                  Create your first source system to enable data lineage tracking
                </p>
                <Button onClick={() => setShowCreateDialog(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Create Source System
                </Button>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>System Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sourceSystems.map((system) => (
                    <TableRow key={system.id} data-testid={`row-source-system-${system.id}`}>
                      <TableCell className="font-medium" data-testid={`text-system-name-${system.id}`}>
                        {system.name}
                      </TableCell>
                      <TableCell data-testid={`text-system-type-${system.id}`}>
                        {system.systemType || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="max-w-md truncate" data-testid={`text-system-description-${system.id}`}>
                        {system.description || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant={system.isActive ? "default" : "secondary"}
                          data-testid={`badge-status-${system.id}`}
                        >
                          {system.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end space-x-2">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleEdit(system)}
                            data-testid={`button-edit-${system.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleDelete(system)}
                            data-testid={`button-delete-${system.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Create Dialog */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent data-testid="dialog-create-source-system">
            <DialogHeader>
              <DialogTitle>Create Source System</DialogTitle>
              <DialogDescription>
                Define a new source system for data lineage tracking
              </DialogDescription>
            </DialogHeader>
            <Form {...createForm}>
              <form onSubmit={createForm.handleSubmit(onCreateSubmit)} className="space-y-4">
                <FormField
                  control={createForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name *</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., Salesforce CRM, SAP ERP" data-testid="input-create-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="systemType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>System Type</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., CRM, ERP, HR System" data-testid="input-create-type" />
                      </FormControl>
                      <FormDescription>Category of the source system</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea {...field} placeholder="Optional description" data-testid="input-create-description" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)} data-testid="button-cancel-create">
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-create">
                    {createMutation.isPending ? "Creating..." : "Create"}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent data-testid="dialog-edit-source-system">
            <DialogHeader>
              <DialogTitle>Edit Source System</DialogTitle>
              <DialogDescription>
                Update source system configuration
              </DialogDescription>
            </DialogHeader>
            <Form {...editForm}>
              <form onSubmit={editForm.handleSubmit(onEditSubmit)} className="space-y-4">
                <FormField
                  control={editForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name *</FormLabel>
                      <FormControl>
                        <Input {...field} data-testid="input-edit-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editForm.control}
                  name="systemType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>System Type</FormLabel>
                      <FormControl>
                        <Input {...field} data-testid="input-edit-type" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editForm.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea {...field} data-testid="input-edit-description" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)} data-testid="button-cancel-edit">
                    Cancel
                  </Button>
                  <Button type="submit" disabled={updateMutation.isPending} data-testid="button-submit-edit">
                    {updateMutation.isPending ? "Updating..." : "Update"}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

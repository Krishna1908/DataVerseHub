import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DynamicForm } from "@/components/dynamic-form";
import { DataDomain } from "@shared/schema";
import { exportToCSV, flattenObject } from "@/lib/exportUtils";
import { Plus, Edit, Trash2, Database, Filter, Star, Eye, CheckCircle2, XCircle, Copy, Download, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { format } from "date-fns";

type EntityDefinition = typeof import("@shared/schema").entityDefinitions.$inferSelect;
type DataRecord = typeof import("@shared/schema").dataRecords.$inferSelect;

export default function DataRecords() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DataRecord | null>(null);
  const [previewRecord, setPreviewRecord] = useState<DataRecord | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<string>("all");
  const [selectedEntity, setSelectedEntity] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [formData, setFormData] = useState({
    entityId: "",
    data: {} as any,
    sourceSystem: "",
    sourceId: "",
    isGolden: false
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch domains
  const { data: domains } = useQuery<DataDomain[]>({
    queryKey: ["/api/domains"],
  });

  // Fetch entities
  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Fetch records for selected entity or domain
  const { data: recordsData, isLoading: recordsLoading } = useQuery<{records: DataRecord[], total: number}>({
    queryKey: ["/api/records", selectedEntity, selectedDomain, { page: 1, limit: 50 }],
    queryFn: async ({ queryKey }) => {
      const [, entityId, domainId, params] = queryKey as [string, string, string, { page: number; limit: number }];
      let url: string;
      
      if (entityId === "all" && domainId !== "all") {
        // Fetch all records from domain
        url = `/api/records/domain/${domainId}?page=${params.page}&limit=${params.limit}`;
      } else if (entityId !== "all") {
        // Fetch records for specific entity
        url = `/api/records/${entityId}?page=${params.page}&limit=${params.limit}`;
      } else {
        // Show empty state for "all domains, all entities"
        return { records: [], total: 0 };
      }
      
      const response = await fetch(url, {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch records');
      return response.json();
    },
    enabled: selectedEntity !== "all" || selectedDomain !== "all"
  });

  // Filter entities by domain
  const filteredEntities = entities?.filter((entity: EntityDefinition) => {
    return selectedDomain === "all" || entity.domainId === selectedDomain;
  }) || [];

  // Filter records by global search AND column filters
  const allFilteredRecords = recordsData?.records?.filter((record: DataRecord) => {
    // Global search filter
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const matchesGlobalSearch = (
        JSON.stringify(record.data).toLowerCase().includes(searchLower) ||
        record.sourceSystem?.toLowerCase().includes(searchLower) ||
        record.sourceId?.toLowerCase().includes(searchLower)
      );
      if (!matchesGlobalSearch) return false;
    }
    
    // Column-specific filters
    const data = record.data as any;
    for (const [column, filterValue] of Object.entries(columnFilters)) {
      if (filterValue) {
        const cellValue = String(data[column] || '').toLowerCase();
        if (!cellValue.includes(filterValue.toLowerCase())) {
          return false;
        }
      }
    }
    
    return true;
  }) || [];

  // Pagination calculation
  const totalRecords = allFilteredRecords.length;
  const totalPages = Math.ceil(totalRecords / rowsPerPage);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = startIndex + rowsPerPage;
  const filteredRecords = allFilteredRecords.slice(startIndex, endIndex);

  // Reset to first page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, columnFilters, selectedEntity, selectedDomain]);

  // Get dynamic columns from entity schema OR from actual record data
  const getTableColumns = () => {
    const columnsSet = new Set<string>();
    
    // Strategy 1: Try to get columns from entity schema (if specific entity selected)
    if (selectedEntity !== "all" && entities) {
      const selectedEntityDef = entities.find(e => e.id === selectedEntity);
      if (selectedEntityDef?.schema) {
        const schema = selectedEntityDef.schema as any;
        const properties = schema.properties || {};
        Object.keys(properties).forEach(col => columnsSet.add(col));
      }
    }
    
    // Strategy 2: Get columns from actual record data (works for domain views and missing schemas)
    // Use UNFILTERED data so columns persist even when filters yield zero rows
    if (recordsData?.records && recordsData.records.length > 0) {
      recordsData.records.forEach(record => {
        const data = record.data as any;
        if (data && typeof data === 'object') {
          Object.keys(data).forEach(key => columnsSet.add(key));
        }
      });
    }
    
    // Convert to array and return all columns (no limit)
    const columns = Array.from(columnsSet);
    
    // Sort to put common fields first
    const priorityFields = ['id', 'employeeId', 'customerId', 'productId', 'firstName', 'lastName', 'name', 'email', 'phone', 'department', 'status'];
    const sortedColumns = columns.sort((a, b) => {
      const aIndex = priorityFields.indexOf(a);
      const bIndex = priorityFields.indexOf(b);
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      return a.localeCompare(b);
    });
    
    return sortedColumns;
  };

  const tableColumns = getTableColumns();

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      await apiRequest("POST", "/api/records", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      setIsCreateDialogOpen(false);
      resetForm();
      toast({
        title: "Success",
        description: "Data record created successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to create record",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      if (!editingRecord) return;
      await apiRequest("PUT", `/api/records/${editingRecord.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      setEditingRecord(null);
      resetForm();
      toast({
        title: "Success",
        description: "Data record updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to update record",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/records/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
      toast({
        title: "Success",
        description: "Data record deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to delete record",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      entityId: "",
      data: {},
      sourceSystem: "",
      sourceId: "",
      isGolden: false
    });
  };

  const handleEdit = (record: DataRecord) => {
    setEditingRecord(record);
    setFormData({
      entityId: record.entityId,
      data: record.data,
      sourceSystem: record.sourceSystem || "",
      sourceId: record.sourceId || "",
      isGolden: record.isGolden || false
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRecord) {
      updateMutation.mutate(formData);
    } else {
      createMutation.mutate(formData);
    }
  };

  const getEntityName = (entityId: string) => {
    return entities?.find(e => e.id === entityId)?.name || "Unknown Entity";
  };

  const getDomainName = (domainId: string) => {
    return domains?.find(d => d.id === domainId)?.name || "Unknown Domain";
  };

  const handleExportRecords = () => {
    if (!filteredRecords || filteredRecords.length === 0) {
      toast({
        title: "No data to export",
        description: "There are no records available to export",
        variant: "destructive",
      });
      return;
    }

    const exportData = filteredRecords.map(record => {
      const flattened = flattenObject(record.data);
      return {
        id: record.id,
        entityId: record.entityId,
        entity: getEntityName(record.entityId),
        isGolden: record.isGolden ? 'Yes' : 'No',
        qualityScore: record.qualityScore || 0,
        sourceSystem: record.sourceSystem || '',
        sourceId: record.sourceId || '',
        createdAt: record.createdAt ? format(new Date(record.createdAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A',
        updatedAt: record.updatedAt ? format(new Date(record.updatedAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A',
        ...flattened
      };
    });

    const entityName = selectedEntity !== "all" ? getEntityName(selectedEntity) : "all-entities";
    const filename = `data-records-${entityName}-${new Date().toISOString().split('T')[0]}`;
    exportToCSV(exportData, filename);

    toast({
      title: "Export successful",
      description: `Exported ${filteredRecords.length} records to ${filename}.csv`,
    });
  };

  const isImportedRecord = (record: DataRecord) => {
    return !!(record.sourceSystem || record.sourceId);
  };

  const getQualityColor = (score: number) => {
    if (score >= 80) return "text-green-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  const getQualityBadge = (score: number) => {
    if (score >= 80) return <Badge className="bg-green-100 text-green-800">Good</Badge>;
    if (score >= 60) return <Badge className="bg-yellow-100 text-yellow-800">Fair</Badge>;
    return <Badge className="bg-red-100 text-red-800">Poor</Badge>;
  };

  if (recordsLoading && (selectedEntity !== "all" || selectedDomain !== "all")) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading records...</p>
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
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Data Records</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">
              Manage master data records across all domains and entities
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              onClick={handleExportRecords}
              disabled={!filteredRecords || filteredRecords.length === 0}
              data-testid="button-export-records"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
            <Dialog 
              open={isCreateDialogOpen || !!editingRecord} 
              onOpenChange={(open) => {
                if (!open) {
                  setIsCreateDialogOpen(false);
                  setEditingRecord(null);
                  resetForm();
                }
              }}
            >
              <DialogTrigger asChild>
                <Button 
                  onClick={() => setIsCreateDialogOpen(true)}
                  disabled={selectedEntity === "all"}
                  data-testid="button-create-record"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create Record
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  {editingRecord ? "Edit Data Record" : "Create New Data Record"}
                </DialogTitle>
                <DialogDescription>
                  {editingRecord 
                    ? "Update the data record information" 
                    : "Create a new master data record"
                  }
                </DialogDescription>
              </DialogHeader>
              {!editingRecord && (
                <div className="space-y-4 mb-4">
                  <Label htmlFor="entityId">Entity</Label>
                  <Select
                    value={formData.entityId}
                    onValueChange={(value) => setFormData({ ...formData, entityId: value, data: {} })}
                    required
                  >
                    <SelectTrigger data-testid="select-entity">
                      <SelectValue placeholder="Select an entity" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredEntities.map((entity) => (
                        <SelectItem key={entity.id} value={entity.id!}>
                          {entity.name} ({getDomainName(entity.domainId)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(formData.entityId || editingRecord) && (() => {
                const entityId = formData.entityId || editingRecord?.entityId;
                const selectedEntity = entities?.find(e => e.id === entityId);
                if (!selectedEntity || !selectedEntity.schema) {
                  return (
                    <div className="p-4 border rounded-lg bg-yellow-50 dark:bg-yellow-900/20">
                      <p className="text-sm text-yellow-800 dark:text-yellow-200">
                        No schema found for this entity. Please contact your administrator.
                      </p>
                    </div>
                  );
                }
                
                return (
                  <DynamicForm
                    schema={selectedEntity.schema as any}
                    initialData={formData.data}
                    onSubmit={(data) => {
                      if (editingRecord) {
                        updateMutation.mutate({ ...formData, data });
                      } else {
                        createMutation.mutate({ ...formData, data });
                      }
                    }}
                    submitLabel={editingRecord ? "Update Record" : "Create Record"}
                    isLoading={createMutation.isPending || updateMutation.isPending}
                  />
                );
              })()}
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {/* Domain and Entity Filters */}
        <div className="flex gap-4 items-center bg-white dark:bg-gray-800 p-4 rounded-lg border">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-gray-600 dark:text-gray-400" />
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Filters:</span>
          </div>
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
          <Select value={selectedEntity} onValueChange={setSelectedEntity}>
            <SelectTrigger className="w-48" data-testid="select-filter-entity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Entities</SelectItem>
              {filteredEntities.map((entity) => (
                <SelectItem key={entity.id} value={entity.id!}>
                  {entity.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Records Table */}
        {(selectedEntity === "all" && selectedDomain === "all") ? (
          <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-lg border">
            <Database className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
              Select a Domain or Entity to View Records
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              Choose a domain to see all records, or select a specific entity to view its records
            </p>
          </div>
        ) : (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px] text-center">
                        <div className="font-semibold">#</div>
                      </TableHead>
                      <TableHead className="w-[70px]">
                        <div className="font-semibold">Status</div>
                      </TableHead>
                      <TableHead className="min-w-[150px]">
                        <div className="font-semibold text-xs">Source System</div>
                      </TableHead>
                      {tableColumns.map((col) => (
                        <TableHead key={col} className="min-w-[150px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">
                              {col.charAt(0).toUpperCase() + col.slice(1).replace(/([A-Z])/g, ' $1')}
                            </div>
                            <Input
                              placeholder={`Filter...`}
                              value={columnFilters[col] || ''}
                              onChange={(e) => setColumnFilters(prev => ({
                                ...prev,
                                [col]: e.target.value
                              }))}
                              className="h-7 text-xs"
                              data-testid={`filter-${col}`}
                            />
                          </div>
                        </TableHead>
                      ))}
                      <TableHead className="w-[100px] text-right">
                        <div className="font-semibold">Actions</div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRecords.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={tableColumns.length + 3} className="text-center py-8">
                          <div className="text-gray-500 dark:text-gray-400">
                            {searchQuery || Object.values(columnFilters).some(v => v) ? (
                              <>
                                <p className="font-medium mb-2">No records match your filters</p>
                                <p className="text-sm">Try adjusting your search or column filters</p>
                              </>
                            ) : (
                              <>
                                <p className="font-medium mb-2">No records found</p>
                                <p className="text-sm">Create your first data record for this entity</p>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredRecords.map((record, index) => {
                        const data = record.data as any;
                        const rowNumber = startIndex + index + 1;
                        return (
                          <TableRow key={record.id} data-testid={`row-record-${record.id}`} className="hover:bg-muted/50">
                            <TableCell className="text-center text-sm text-muted-foreground">
                              {rowNumber}
                            </TableCell>
                            <TableCell>
                              {record.isGolden ? (
                                <Badge variant="outline" className="border-yellow-400 text-yellow-700 px-2">
                                  <Star className="h-3 w-3" />
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="px-2 text-xs">Raw</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-sm max-w-[200px] truncate" data-testid={`text-source-system-${record.id}`}>
                              {record.sourceSystem || '-'}
                            </TableCell>
                            {tableColumns.map((col) => (
                              <TableCell key={col} className="text-sm max-w-[200px] truncate">
                                {data[col] !== undefined && data[col] !== null ? String(data[col]) : '-'}
                              </TableCell>
                            ))}
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setPreviewRecord(record)}
                                data-testid={`button-preview-record-${record.id}`}
                                className="h-8 w-8 p-0"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
              {/* Pagination Controls */}
              {totalRecords > 0 && (
                <div className="flex items-center justify-between px-4 py-4 border-t">
                  <div className="flex items-center space-x-2">
                    <p className="text-sm text-muted-foreground">
                      Showing {startIndex + 1} to {Math.min(endIndex, totalRecords)} of {totalRecords} records
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="flex items-center space-x-2">
                      <p className="text-sm text-muted-foreground">Rows per page:</p>
                      <Select value={rowsPerPage.toString()} onValueChange={(value) => {
                        setRowsPerPage(Number(value));
                        setCurrentPage(1);
                      }}>
                        <SelectTrigger className="h-8 w-16">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="5">5</SelectItem>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="20">20</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                          <SelectItem value="100">100</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(1)}
                        disabled={currentPage === 1}
                      >
                        <ChevronsLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <div className="flex items-center gap-1">
                        <span className="text-sm text-muted-foreground">
                          Page {currentPage} of {totalPages}
                        </span>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(totalPages)}
                        disabled={currentPage === totalPages}
                      >
                        <ChevronsRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}
        {/* Preview Dialog */}
        <Dialog open={!!previewRecord} onOpenChange={(open) => !open && setPreviewRecord(null)}>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto" data-testid="dialog-record-preview">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl">
                {previewRecord?.isGolden && <Star className="h-6 w-6 text-yellow-500" />}
                Record Details
                {previewRecord?.isGolden && (
                  <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                    <Star className="h-3 w-3 mr-1" />
                    Golden Record
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="text-base">
                {previewRecord ? getEntityName(previewRecord.entityId) : ''} • Complete record information
              </DialogDescription>
            </DialogHeader>
            
            {previewRecord && (
              <div className="space-y-8">
                {/* Quick Overview Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                    <div className="flex items-center gap-2 mb-2">
                      <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <Label className="font-medium text-blue-800 dark:text-blue-200">Record ID</Label>
                    </div>
                    <p className="text-sm text-blue-700 dark:text-blue-300 font-mono">{previewRecord.id?.substring(0, 12)}...</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-2 h-6 text-xs"
                      onClick={() => {
                        navigator.clipboard.writeText(previewRecord.id!);
                        toast({
                          title: "Copied!",
                          description: "Record ID copied to clipboard",
                        });
                      }}
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Copy ID
                    </Button>
                  </div>
                  
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center gap-2 mb-2">
                      {previewRecord.qualityScore ? (
                        parseInt(previewRecord.qualityScore) >= 80 ? (
                          <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                        )
                      ) : (
                        <Database className="h-4 w-4 text-gray-600 dark:text-gray-400" />
                      )}
                      <Label className="font-medium text-green-800 dark:text-green-200">Data Quality</Label>
                    </div>
                    <p className="text-xl text-green-700 dark:text-green-300 font-bold">
                      {previewRecord.qualityScore ? `${previewRecord.qualityScore}%` : 'N/A'}
                    </p>
                    {previewRecord.qualityScore && (
                      <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                        {parseInt(previewRecord.qualityScore) >= 80 ? '✓ High quality' : '⚠ Needs improvement'}
                      </p>
                    )}
                  </div>
                  
                  <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
                    <div className="flex items-center gap-2 mb-2">
                      <Database className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      <Label className="font-medium text-purple-800 dark:text-purple-200">Source</Label>
                    </div>
                    <p className="text-sm text-purple-700 dark:text-purple-300 font-semibold">{previewRecord.sourceSystem || 'Unknown'}</p>
                    <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">
                      {previewRecord.sourceId ? `${previewRecord.sourceId?.substring(0, 15)}...` : 'No source ID'}
                    </p>
                  </div>

                  <div className="p-4 bg-orange-50 dark:bg-orange-900/20 rounded-lg border border-orange-200 dark:border-orange-800">
                    <div className="flex items-center gap-2 mb-2">
                      <Database className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                      <Label className="font-medium text-orange-800 dark:text-orange-200">Last Updated</Label>
                    </div>
                    <p className="text-sm text-orange-700 dark:text-orange-300 font-semibold">
                      {new Date(previewRecord.updatedAt!).toLocaleDateString()}
                    </p>
                    <p className="text-xs text-orange-600 dark:text-orange-400 mt-1">
                      {new Date(previewRecord.updatedAt!).toLocaleTimeString()}
                    </p>
                  </div>
                </div>

                {/* Data Fields - Enhanced Display */}
                <div>
                  <Label className="text-lg font-semibold mb-4 block">Complete Data Fields</Label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Object.entries(previewRecord.data as Record<string, any>).map(([key, value]) => (
                      <div key={key} className="p-4 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <Label className="text-sm font-semibold text-gray-700 dark:text-gray-300 capitalize block mb-2">
                          {key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                        </Label>
                        <div className="bg-gray-100 dark:bg-gray-700 p-3 rounded-md">
                          <p className="break-words text-sm">
                            {typeof value === 'object' ? (
                              <pre className="text-xs">{JSON.stringify(value, null, 2)}</pre>
                            ) : (
                              <span className="font-medium">{String(value)}</span>
                            )}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex justify-between pt-6 border-t">
                  <Button
                    variant="destructive"
                    onClick={() => {
                      if (confirm('Are you sure you want to delete this record? This action cannot be undone.')) {
                        deleteMutation.mutate(previewRecord.id!);
                        setPreviewRecord(null);
                      }
                    }}
                    disabled={deleteMutation.isPending}
                    data-testid="button-delete-from-preview"
                    className="flex items-center gap-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Record
                  </Button>
                  <div className="flex gap-3">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>
                            <Button
                              variant="outline"
                              onClick={() => {
                                setPreviewRecord(null);
                                handleEdit(previewRecord);
                              }}
                              disabled={!!(previewRecord.sourceSystem && previewRecord.sourceId)}
                              data-testid="button-edit-from-preview"
                              className="flex items-center gap-2"
                            >
                              <Edit className="h-4 w-4" />
                              Edit Record
                            </Button>
                          </span>
                        </TooltipTrigger>
                        {previewRecord.sourceSystem && previewRecord.sourceId && (
                          <TooltipContent>
                            <p>Imported CSV records cannot be edited</p>
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                    <Button
                      onClick={() => setPreviewRecord(null)}
                      data-testid="button-close-preview"
                    >
                      Close
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

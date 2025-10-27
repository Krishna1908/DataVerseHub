import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataRecord, EntityDefinition } from "@shared/schema";
import { exportToCSV, flattenObject } from "@/lib/exportUtils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { 
  Star, 
  Trophy, 
  Target,
  Eye,
  Gauge,
  Calendar,
  Download,
  Search,
  Filter,
  X,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight
} from "lucide-react";
import { format } from "date-fns";

interface EnhancedGoldenRecord extends DataRecord {
  entityName?: string;
  sourceRecordsCount?: number;
  confidenceScore?: string | null;
}

export default function GoldenRecords() {
  const [selectedEntity, setSelectedEntity] = useState<string>(() => {
    const savedEntity = localStorage.getItem('mdm-selected-entity-golden-records');
    return savedEntity || "all";
  });
  const [selectedRecord, setSelectedRecord] = useState<EnhancedGoldenRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Auto-select first available entity
  useEffect(() => {
    if (entities && entities.length > 0 && !selectedEntity) {
      const firstEntity = entities[0].id;
      setSelectedEntity(firstEntity);
      localStorage.setItem('mdm-selected-entity-golden-records', firstEntity);
    }
  }, [entities, selectedEntity]);

  // Helper to normalize quality score to number
  const normalizeQualityScore = (score: string | number | null | undefined): number => {
    if (typeof score === 'number') return score;
    if (typeof score === 'string') return parseFloat(score) || 0;
    return 0;
  };

  // Helper to normalize confidence score to number
  const normalizeConfidenceScore = (score: string | number | null | undefined): number => {
    if (typeof score === 'number') return score;
    if (typeof score === 'string') return parseFloat(score) || 0;
    return 0;
  };

  const { data: goldenRecords, isLoading } = useQuery<EnhancedGoldenRecord[]>({
    queryKey: ["/api/golden-records", selectedEntity, entities?.length],
    queryFn: async () => {
      if (!selectedEntity || selectedEntity === "all") {
        // Fetch golden records for all entities
        const allRecords: EnhancedGoldenRecord[] = [];
        if (entities) {
          for (const entity of entities) {
            const response = await fetch(`/api/golden-records/${entity.id}`, { credentials: "include" });
            if (response.ok) {
              const records = await response.json();
              allRecords.push(...records);
            }
          }
        }
        return allRecords;
      } else {
        const response = await fetch(`/api/golden-records/${selectedEntity}`, { credentials: "include" });
        if (!response.ok) throw new Error("Failed to fetch golden records");
        return response.json();
      }
    },
    enabled: !!selectedEntity && (selectedEntity !== "all" || (!!entities && entities.length > 0)),
  });

  // Get all unique data field names from records
  const dataFieldNames = Array.from(
    new Set(
      goldenRecords?.flatMap(record => 
        record.data ? Object.keys(record.data) : []
      ) || []
    )
  ).sort();

  // Filter golden records
  const allFilteredRecords = goldenRecords?.filter((record) => {
    // Global search filter
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const matchesGlobalSearch = 
        record.id.toLowerCase().includes(searchLower) ||
        (record.entityName || '').toLowerCase().includes(searchLower) ||
        (record.sourceSystem || '').toLowerCase().includes(searchLower) ||
        (record.data && Object.values(record.data).some(val => 
          String(val).toLowerCase().includes(searchLower)
        ));
      if (!matchesGlobalSearch) return false;
    }
    
    // Column-specific filters
    if (columnFilters.entity && !(record.entityName || '').toLowerCase().includes(columnFilters.entity.toLowerCase())) {
      return false;
    }
    if (columnFilters.qualityScore && !normalizeQualityScore(record.qualityScore).toString().includes(columnFilters.qualityScore)) {
      return false;
    }
    if (columnFilters.sourceRecords && !(record.sourceRecordsCount?.toString() || '0').includes(columnFilters.sourceRecords)) {
      return false;
    }
    if (columnFilters.confidenceScore && !normalizeConfidenceScore(record.confidenceScore).toString().includes(columnFilters.confidenceScore)) {
      return false;
    }
    
    // Dynamic data field filters
    for (const fieldName of dataFieldNames) {
      if (columnFilters[fieldName]) {
        const fieldValue = record.data?.[fieldName as keyof typeof record.data];
        if (!fieldValue || !String(fieldValue).toLowerCase().includes(columnFilters[fieldName].toLowerCase())) {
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
  }, [searchQuery, columnFilters, selectedEntity]);

  // Calculate quality metrics from ALL filtered golden records (before pagination)
  const qualityMetrics = {
    totalRecords: allFilteredRecords.length,
    averageQuality: (allFilteredRecords.length > 0) ? 
      Math.round(allFilteredRecords.reduce((acc, record) => acc + normalizeQualityScore(record.qualityScore), 0) / allFilteredRecords.length) : 0,
    highQualityRecords: allFilteredRecords.filter(r => normalizeQualityScore(r.qualityScore) >= 95).length,
    mediumQualityRecords: allFilteredRecords.filter(r => normalizeQualityScore(r.qualityScore) >= 85 && normalizeQualityScore(r.qualityScore) < 95).length,
    lowQualityRecords: allFilteredRecords.filter(r => normalizeQualityScore(r.qualityScore) < 85).length
  };

  const getQualityColor = (score: number) => {
    if (score >= 95) return "text-green-600";
    if (score >= 85) return "text-yellow-600";
    return "text-red-600";
  };

  const getQualityBadge = (score: number) => {
    if (score >= 95) return <Badge className="bg-green-100 text-green-800">Excellent</Badge>;
    if (score >= 85) return <Badge className="bg-yellow-100 text-yellow-800">Good</Badge>;
    return <Badge className="bg-red-100 text-red-800">Needs Review</Badge>;
  };

  const handleExportGoldenRecords = () => {
    if (!filteredRecords || filteredRecords.length === 0) {
      toast({
        title: "No data to export",
        description: "There are no golden records available to export",
        variant: "destructive",
      });
      return;
    }

    const exportData = filteredRecords.map(record => {
      const flattened = flattenObject(record.data);
      return {
        id: record.id,
        entity: record.entityName || 'Unknown',
        sourceRecordsCount: record.sourceRecordsCount || 0,
        confidenceScore: record.confidenceScore || 'N/A',
        qualityScore: record.qualityScore || 0,
        createdAt: record.createdAt ? format(new Date(record.createdAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A',
        updatedAt: record.updatedAt ? format(new Date(record.updatedAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A',
        sourceSystem: record.sourceSystem || '',
        sourceId: record.sourceId || '',
        ...flattened
      };
    });

    const filename = `golden-records-${new Date().toISOString().split('T')[0]}`;
    exportToCSV(exportData, filename);

    toast({
      title: "Export successful",
      description: `Exported ${filteredRecords.length} golden records to ${filename}.csv`,
    });
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/records/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/golden-records"] });
      toast({
        title: "Success",
        description: "Golden record deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Failed to delete golden record",
        variant: "destructive",
      });
    },
  });

  const handleClearFilters = () => {
    setColumnFilters({});
    setSearchQuery("");
  };

  const hasActiveFilters = searchQuery || Object.keys(columnFilters).length > 0;

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading golden records...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-golden-records-title">
              Golden Records Repository
            </h2>
            <p className="text-muted-foreground">
              Your master data with confidence scores and quality metrics
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <Button variant="outline" onClick={handleExportGoldenRecords} data-testid="button-export-golden">
              <Download className="mr-2 h-4 w-4" />
              Export Golden Records
            </Button>
          </div>
        </div>

        {/* Quality Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card data-testid="card-total-golden-records">
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-yellow-100 rounded-lg flex items-center justify-center mr-3">
                  <Star className="h-5 w-5 text-yellow-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Golden Records</p>
                  <p className="text-2xl font-bold text-foreground">{qualityMetrics.totalRecords}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-average-quality">
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                  <Gauge className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Average Quality</p>
                  <p className={`text-2xl font-bold ${getQualityColor(qualityMetrics.averageQuality)}`}>
                    {qualityMetrics.averageQuality}%
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-high-quality-records">
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                  <Trophy className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">High Quality (95%+)</p>
                  <p className="text-2xl font-bold text-green-600">{qualityMetrics.highQualityRecords}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-needs-review">
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center mr-3">
                  <Target className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Needs Review (&lt;85%)</p>
                  <p className="text-2xl font-bold text-red-600">{qualityMetrics.lowQualityRecords}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Search */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search golden records..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                  data-testid="input-search-golden-records"
                />
              </div>
              <div className="w-64">
                <Select value={selectedEntity} onValueChange={(value) => {
                  setSelectedEntity(value);
                  localStorage.setItem('mdm-selected-entity-golden-records', value);
                }}>
                  <SelectTrigger data-testid="select-entity-filter">
                    <SelectValue placeholder="Filter by entity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Entities</SelectItem>
                    {entities?.map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {hasActiveFilters && (
                <Button variant="outline" onClick={handleClearFilters} data-testid="button-clear-filters">
                  <X className="mr-2 h-4 w-4" />
                  Clear Filters
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Golden Records Table */}
        <Card>
          <CardContent className="p-0">
            {!selectedEntity || selectedEntity === "all" ? (
              filteredRecords.length === 0 ? (
                <div className="text-center py-12">
                  <Star className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Golden Records</h3>
                  <p className="text-muted-foreground mb-4">
                    No golden records found. Golden records are created through the survivorship process.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px] text-center">
                          <div className="font-semibold">#</div>
                        </TableHead>
                        <TableHead className="w-[100px]">
                          <Star className="h-4 w-4 inline mr-2 text-yellow-600" />
                          Status
                        </TableHead>
                        <TableHead className="min-w-[150px]">
                          <div className="font-semibold text-xs">Source System</div>
                        </TableHead>
                        <TableHead>
                          <div className="space-y-1">
                            <div>Entity</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.entity || ''}
                              onChange={(e) => setColumnFilters({ ...columnFilters, entity: e.target.value })}
                              className="h-7 text-xs"
                              data-testid="input-filter-entity"
                            />
                          </div>
                        </TableHead>
                        {/* Dynamic data field columns */}
                        {dataFieldNames.map(fieldName => (
                          <TableHead key={fieldName}>
                            <div className="space-y-1">
                              <div>{fieldName}</div>
                              <Input
                                placeholder="Filter..."
                                value={columnFilters[fieldName] || ''}
                                onChange={(e) => setColumnFilters({ ...columnFilters, [fieldName]: e.target.value })}
                                className="h-7 text-xs"
                                data-testid={`input-filter-${fieldName}`}
                              />
                            </div>
                          </TableHead>
                        ))}
                        <TableHead>
                          <div className="space-y-1">
                            <div>Source Records</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.sourceRecords || ''}
                              onChange={(e) => setColumnFilters({ ...columnFilters, sourceRecords: e.target.value })}
                              className="h-7 text-xs"
                              data-testid="input-filter-source-records"
                            />
                          </div>
                        </TableHead>
                        <TableHead>
                          <div className="space-y-1">
                            <div>Confidence</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.confidenceScore || ''}
                              onChange={(e) => setColumnFilters({ ...columnFilters, confidenceScore: e.target.value })}
                              className="h-7 text-xs"
                              data-testid="input-filter-confidence"
                            />
                          </div>
                        </TableHead>
                        <TableHead>
                          <div className="space-y-1">
                            <div>Quality</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.qualityScore || ''}
                              onChange={(e) => setColumnFilters({ ...columnFilters, qualityScore: e.target.value })}
                              className="h-7 text-xs"
                              data-testid="input-filter-quality"
                            />
                          </div>
                        </TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRecords.map((record, index) => {
                        const rowNumber = startIndex + index + 1;
                        return (
                        <TableRow key={record.id} data-testid={`row-golden-record-${record.id}`} className="hover:bg-muted/50">
                          <TableCell className="text-center text-sm text-muted-foreground">
                            {rowNumber}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-yellow-400 text-yellow-700">
                              <Star className="h-3 w-3 mr-1" />
                              Golden
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm max-w-[200px] truncate" data-testid={`text-source-system-${record.id}`}>
                            {record.sourceSystem || '-'}
                          </TableCell>
                          <TableCell className="font-medium" data-testid={`text-entity-${record.id}`}>
                            {record.entityName || 'Unknown'}
                          </TableCell>
                          {/* Dynamic data field values */}
                          {dataFieldNames.map(fieldName => (
                            <TableCell key={fieldName} data-testid={`text-${fieldName}-${record.id}`}>
                              {record.data?.[fieldName as keyof typeof record.data] ? String(record.data[fieldName as keyof typeof record.data]) : '-'}
                            </TableCell>
                          ))}
                          <TableCell data-testid={`text-source-records-${record.id}`}>
                          <Badge variant="secondary">
                            {record.sourceRecordsCount || 0} records
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-confidence-score-${record.id}`}>
                          {record.confidenceScore ? (
                            <span className={`font-medium ${getQualityColor(normalizeConfidenceScore(record.confidenceScore))}`}>
                              {normalizeConfidenceScore(record.confidenceScore).toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-muted-foreground">N/A</span>
                          )}
                        </TableCell>
                        <TableCell data-testid={`text-quality-score-${record.id}`}>
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold ${getQualityColor(normalizeQualityScore(record.qualityScore))}`}>
                              {normalizeQualityScore(record.qualityScore).toFixed(0)}%
                            </span>
                            {getQualityBadge(normalizeQualityScore(record.qualityScore))}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground" data-testid={`text-created-date-${record.id}`}>
                          {record.createdAt ? format(new Date(record.createdAt), 'MMM dd, yyyy') : 'N/A'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground" data-testid={`text-updated-date-${record.id}`}>
                          {record.updatedAt ? format(new Date(record.updatedAt), 'MMM dd, yyyy') : 'N/A'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedRecord(record)}
                              data-testid={`button-view-${record.id}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (window.confirm('Are you sure you want to delete this golden record?')) {
                                  deleteMutation.mutate(record.id);
                                }
                              }}
                              data-testid={`button-delete-${record.id}`}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  </TableBody>
                </Table>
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
                </div>
              )
            ) : (
              filteredRecords.length === 0 ? (
                <div className="text-center py-12">
                  <Star className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Golden Records</h3>
                  <p className="text-muted-foreground mb-4">
                    No golden records found for the selected entity. Golden records are created through the survivorship process.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[100px]">
                        <Star className="h-4 w-4 inline mr-2 text-yellow-600" />
                        Status
                      </TableHead>
                      <TableHead className="min-w-[150px]">
                        <div className="font-semibold text-xs">Source System</div>
                      </TableHead>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="flex items-center">
                            <span>Entity</span>
                            <Filter className="h-3 w-3 ml-1 text-muted-foreground" />
                          </div>
                          <Input
                            placeholder="Filter..."
                            value={columnFilters.entity || ""}
                            onChange={(e) => setColumnFilters({ ...columnFilters, entity: e.target.value })}
                            className="h-8 text-xs"
                            data-testid="input-filter-entity"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="flex items-center">
                            <span>Source Records</span>
                            <Filter className="h-3 w-3 ml-1 text-muted-foreground" />
                          </div>
                          <Input
                            placeholder="Filter..."
                            value={columnFilters.sourceRecords || ""}
                            onChange={(e) => setColumnFilters({ ...columnFilters, sourceRecords: e.target.value })}
                            className="h-8 text-xs"
                            data-testid="input-filter-source-records"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="flex items-center">
                            <span>Confidence Score</span>
                            <Filter className="h-3 w-3 ml-1 text-muted-foreground" />
                          </div>
                          <Input
                            placeholder="Filter..."
                            value={columnFilters.confidenceScore || ""}
                            onChange={(e) => setColumnFilters({ ...columnFilters, confidenceScore: e.target.value })}
                            className="h-8 text-xs"
                            data-testid="input-filter-confidence-score"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="space-y-2">
                          <div className="flex items-center">
                            <span>Quality Score</span>
                            <Filter className="h-3 w-3 ml-1 text-muted-foreground" />
                          </div>
                          <Input
                            placeholder="Filter..."
                            value={columnFilters.qualityScore || ""}
                            onChange={(e) => setColumnFilters({ ...columnFilters, qualityScore: e.target.value })}
                            className="h-8 text-xs"
                            data-testid="input-filter-quality-score"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      </TableHead>
                      <TableHead>Created Date</TableHead>
                      <TableHead>Last Updated</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRecords.map((record) => (
                      <TableRow key={record.id} data-testid={`row-golden-record-${record.id}`} className="hover:bg-muted/50">
                        <TableCell>
                          <Badge variant="outline" className="border-yellow-400 text-yellow-700">
                            <Star className="h-3 w-3 mr-1" />
                            Golden
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm max-w-[200px] truncate" data-testid={`text-source-system-${record.id}`}>
                          {record.sourceSystem || '-'}
                        </TableCell>
                        <TableCell className="font-medium" data-testid={`text-entity-${record.id}`}>
                          {record.entityName || 'Unknown'}
                        </TableCell>
                        <TableCell data-testid={`text-source-records-${record.id}`}>
                          <Badge variant="secondary">
                            {record.sourceRecordsCount || 0} records
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-confidence-score-${record.id}`}>
                          {record.confidenceScore ? (
                            <span className={`font-medium ${getQualityColor(normalizeConfidenceScore(record.confidenceScore))}`}>
                              {normalizeConfidenceScore(record.confidenceScore).toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-muted-foreground">N/A</span>
                          )}
                        </TableCell>
                        <TableCell data-testid={`text-quality-score-${record.id}`}>
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold ${getQualityColor(normalizeQualityScore(record.qualityScore))}`}>
                              {normalizeQualityScore(record.qualityScore).toFixed(0)}%
                            </span>
                            {getQualityBadge(normalizeQualityScore(record.qualityScore))}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground" data-testid={`text-created-date-${record.id}`}>
                          {record.createdAt ? format(new Date(record.createdAt), 'MMM dd, yyyy') : 'N/A'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground" data-testid={`text-updated-date-${record.id}`}>
                          {record.updatedAt ? format(new Date(record.updatedAt), 'MMM dd, yyyy') : 'N/A'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedRecord(record)}
                              data-testid={`button-view-${record.id}`}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (window.confirm('Are you sure you want to delete this golden record?')) {
                                  deleteMutation.mutate(record.id);
                                }
                              }}
                              data-testid={`button-delete-${record.id}`}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )
            )}
          </CardContent>
        </Card>
      </div>

      {/* Record Detail Dialog */}
      <Dialog open={!!selectedRecord} onOpenChange={() => setSelectedRecord(null)}>
        <DialogContent className="max-w-4xl" data-testid="dialog-record-detail">
          <DialogHeader>
            <DialogTitle>Golden Record Details</DialogTitle>
            <DialogDescription>
              Complete data for this golden record
            </DialogDescription>
          </DialogHeader>
          {selectedRecord && (
            <div className="space-y-6">
              {/* Record Info */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-sm font-medium">Entity</Label>
                  <p className="text-sm mt-1">{selectedRecord.entityName || 'Unknown'}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Source Records</Label>
                  <p className="text-sm mt-1">{selectedRecord.sourceRecordsCount || 0} records merged</p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Confidence Score</Label>
                  <p className={`text-sm font-semibold mt-1 ${selectedRecord.confidenceScore ? getQualityColor(normalizeConfidenceScore(selectedRecord.confidenceScore)) : ''}`}>
                    {selectedRecord.confidenceScore ? `${normalizeConfidenceScore(selectedRecord.confidenceScore).toFixed(1)}%` : 'N/A'}
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Quality Score</Label>
                  <p className={`text-sm font-semibold mt-1 ${getQualityColor(normalizeQualityScore(selectedRecord.qualityScore))}`}>
                    {normalizeQualityScore(selectedRecord.qualityScore).toFixed(0)}%
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Created Date</Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    {selectedRecord.createdAt ? format(new Date(selectedRecord.createdAt), 'MMM dd, yyyy HH:mm') : 'N/A'}
                  </p>
                </div>
                <div>
                  <Label className="text-sm font-medium">Last Updated</Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    {selectedRecord.updatedAt ? format(new Date(selectedRecord.updatedAt), 'MMM dd, yyyy HH:mm') : 'N/A'}
                  </p>
                </div>
              </div>

              {/* Record Data Table */}
              {selectedRecord.data && Object.keys(selectedRecord.data).length > 0 ? (
                <div>
                  <Label className="text-sm font-medium mb-2 block">Record Data</Label>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Field</TableHead>
                        <TableHead>Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Object.entries(selectedRecord.data).map(([key, value]) => (
                        <TableRow key={key}>
                          <TableCell className="font-medium">{key}</TableCell>
                          <TableCell>{String(value)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-4">No data fields available</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}

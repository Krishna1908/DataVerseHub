import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable } from "@/components/data-table/data-table";
import { AuditLog } from "@shared/schema";
import { exportToCSV } from "@/lib/exportUtils";
import { useToast } from "@/hooks/use-toast";
import { 
  History, 
  Search, 
  Eye, 
  Download,
  Clock,
  User,
  Database,
  FileEdit,
  Trash2,
  Plus,
  RotateCcw
} from "lucide-react";

export default function AuditHistory() {
  const [selectedRecord, setSelectedRecord] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("");
  const [userFilter, setUserFilter] = useState<string>("");
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(50);
  const { toast } = useToast();

  const { data: auditData, isLoading } = useQuery({
    queryKey: ["/api/audit-logs", selectedRecord, currentPage, pageSize],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: pageSize.toString()
      });
      if (selectedRecord) params.append("recordId", selectedRecord);
      
      const response = await fetch(`/api/audit-logs?${params}`, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch audit logs");
      return response.json();
    },
  });

  const auditStats = {
    totalChanges: auditData?.total || 0,
    todaysChanges: 156,
    activeUsers: 12,
    systemChanges: 45
  };

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'CREATE':
        return <Plus className="h-4 w-4 text-green-600" />;
      case 'UPDATE':
        return <FileEdit className="h-4 w-4 text-blue-600" />;
      case 'DELETE':
        return <Trash2 className="h-4 w-4 text-red-600" />;
      default:
        return <Database className="h-4 w-4 text-gray-600" />;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'CREATE':
        return 'bg-green-100 text-green-800';
      case 'UPDATE':
        return 'bg-blue-100 text-blue-800';
      case 'DELETE':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const filteredLogs = auditData?.logs?.filter((log: AuditLog) => {
    if (actionFilter && log.action !== actionFilter) return false;
    if (userFilter && log.userId !== userFilter) return false;
    if (searchQuery && !log.recordId?.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  }) || [];

  const handleExportAudit = () => {
    if (!filteredLogs || filteredLogs.length === 0) {
      toast({
        title: "No data to export",
        description: "There are no audit logs available to export",
        variant: "destructive",
      });
      return;
    }

    const exportData = filteredLogs.map((log: AuditLog) => ({
      timestamp: log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A',
      action: log.action,
      recordId: log.recordId || 'N/A',
      userId: log.userId || 'System',
      reason: log.reason || 'No reason provided',
      oldData: log.oldData ? JSON.stringify(log.oldData) : '',
      newData: log.newData ? JSON.stringify(log.newData) : ''
    }));

    const filename = `audit-logs-${new Date().toISOString().split('T')[0]}`;
    exportToCSV(exportData, filename);

    toast({
      title: "Export successful",
      description: `Exported ${filteredLogs.length} audit logs to ${filename}.csv`,
    });
  };

  const auditColumns = [
    {
      header: "Timestamp",
      accessorKey: "timestamp",
      cell: ({ row }: any) => (
        <div className="flex items-center space-x-2">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm">
            {new Date(row.original.timestamp).toLocaleString()}
          </span>
        </div>
      ),
    },
    {
      header: "Action",
      accessorKey: "action",
      cell: ({ row }: any) => (
        <div className="flex items-center space-x-2">
          {getActionIcon(row.original.action)}
          <Badge className={getActionColor(row.original.action)}>
            {row.original.action}
          </Badge>
        </div>
      ),
    },
    {
      header: "Record ID",
      accessorKey: "recordId",
      cell: ({ row }: any) => (
        <code className="text-xs bg-muted px-2 py-1 rounded">
          {row.original.recordId?.slice(0, 8) || 'N/A'}
        </code>
      ),
    },
    {
      header: "User",
      accessorKey: "userId",
      cell: ({ row }: any) => (
        <div className="flex items-center space-x-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm">
            {row.original.userId?.slice(0, 8) || 'System'}
          </span>
        </div>
      ),
    },
    {
      header: "Reason",
      accessorKey: "reason",
      cell: ({ row }: any) => (
        <span className="text-sm text-muted-foreground max-w-xs truncate">
          {row.original.reason || 'No reason provided'}
        </span>
      ),
    },
    {
      header: "Actions",
      cell: ({ row }: any) => (
        <div className="flex items-center space-x-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedAuditLog(row.original)}
            data-testid={`button-view-audit-${row.original.id}`}
          >
            <Eye className="h-4 w-4" />
          </Button>
          {row.original.action === 'DELETE' && (
            <Button
              variant="ghost"
              size="sm"
              data-testid={`button-restore-${row.original.id}`}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading audit history...</p>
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
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-audit-title">
              Audit History & Versioning
            </h2>
            <p className="text-muted-foreground">
              Track all data changes and view complete audit trail with versioning
            </p>
          </div>
          <Button onClick={handleExportAudit} data-testid="button-export-audit">
            <Download className="mr-2 h-4 w-4" />
            Export Audit
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card data-testid="card-total-changes">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-foreground">
                    {auditStats.totalChanges.toLocaleString()}
                  </div>
                  <p className="text-sm text-muted-foreground">Total Changes</p>
                </div>
                <History className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-todays-changes">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-green-600">
                    {auditStats.todaysChanges}
                  </div>
                  <p className="text-sm text-muted-foreground">Today's Changes</p>
                </div>
                <Clock className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-active-users">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-purple-600">
                    {auditStats.activeUsers}
                  </div>
                  <p className="text-sm text-muted-foreground">Active Users</p>
                </div>
                <User className="h-8 w-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-system-changes">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-orange-600">
                    {auditStats.systemChanges}
                  </div>
                  <p className="text-sm text-muted-foreground">System Changes</p>
                </div>
                <Database className="h-8 w-8 text-orange-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <Label htmlFor="search">Search Records</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                  <Input
                    id="search"
                    placeholder="Search by record ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                    data-testid="input-search-audit"
                  />
                </div>
              </div>
              
              <div>
                <Label htmlFor="action-filter">Action Type</Label>
                <Select value={actionFilter} onValueChange={setActionFilter}>
                  <SelectTrigger data-testid="select-action-filter">
                    <SelectValue placeholder="All actions" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All actions</SelectItem>
                    <SelectItem value="CREATE">Create</SelectItem>
                    <SelectItem value="UPDATE">Update</SelectItem>
                    <SelectItem value="DELETE">Delete</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label htmlFor="user-filter">User</Label>
                <Select value={userFilter} onValueChange={setUserFilter}>
                  <SelectTrigger data-testid="select-user-filter">
                    <SelectValue placeholder="All users" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All users</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                    {/* Dynamic user list would go here */}
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label htmlFor="record-filter">Specific Record</Label>
                <Input
                  id="record-filter"
                  placeholder="Record ID"
                  value={selectedRecord}
                  onChange={(e) => setSelectedRecord(e.target.value)}
                  data-testid="input-record-filter"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Audit Log Table */}
        <Card>
          <CardHeader>
            <CardTitle>Audit Log</CardTitle>
            <CardDescription>
              Complete history of all data modifications and system activities
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={auditColumns}
              data={filteredLogs}
              pageCount={Math.ceil((auditData?.total || 0) / pageSize)}
              pageIndex={currentPage - 1}
              pageSize={pageSize}
              onPaginationChange={(updaterOrValue) => {
                const newPagination = typeof updaterOrValue === 'function' 
                  ? updaterOrValue({ pageIndex: currentPage - 1, pageSize })
                  : updaterOrValue;
                setCurrentPage(newPagination.pageIndex + 1);
              }}
            />
          </CardContent>
        </Card>

        {/* Audit Detail Dialog */}
        <Dialog open={!!selectedAuditLog} onOpenChange={() => setSelectedAuditLog(null)}>
          <DialogContent className="max-w-4xl" data-testid="dialog-audit-detail">
            <DialogHeader>
              <DialogTitle>Audit Log Details</DialogTitle>
              <DialogDescription>
                Detailed view of data changes and metadata
              </DialogDescription>
            </DialogHeader>
            {selectedAuditLog && (
              <div className="space-y-6">
                {/* Basic Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium">Timestamp</Label>
                    <p className="text-sm text-muted-foreground">
                      {new Date(selectedAuditLog.timestamp!).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <Label className="text-sm font-medium">Action</Label>
                    <div className="flex items-center space-x-2 mt-1">
                      {getActionIcon(selectedAuditLog.action)}
                      <Badge className={getActionColor(selectedAuditLog.action)}>
                        {selectedAuditLog.action}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium">Record ID</Label>
                    <code className="text-xs bg-muted px-2 py-1 rounded">
                      {selectedAuditLog.recordId || 'N/A'}
                    </code>
                  </div>
                  <div>
                    <Label className="text-sm font-medium">User ID</Label>
                    <code className="text-xs bg-muted px-2 py-1 rounded">
                      {selectedAuditLog.userId || 'System'}
                    </code>
                  </div>
                </div>

                {/* Reason */}
                {selectedAuditLog.reason && (
                  <div>
                    <Label className="text-sm font-medium">Reason</Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {selectedAuditLog.reason}
                    </p>
                  </div>
                )}

                {/* Data Changes */}
                <Tabs defaultValue="changes" className="w-full">
                  <TabsList>
                    <TabsTrigger value="changes">Data Changes</TabsTrigger>
                    <TabsTrigger value="old">Previous Data</TabsTrigger>
                    <TabsTrigger value="new">Current Data</TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="changes" className="mt-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Data Changes</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="text-center py-8 text-muted-foreground">
                          <FileEdit className="h-12 w-12 mx-auto mb-4" />
                          <p>Data change comparison would be displayed here</p>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>
                  
                  <TabsContent value="old" className="mt-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Previous Data</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {selectedAuditLog.oldData && typeof selectedAuditLog.oldData === 'object' ? (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Field</TableHead>
                                <TableHead>Value</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {Object.entries(selectedAuditLog.oldData).map(([key, value]) => (
                                <TableRow key={key}>
                                  <TableCell className="font-medium">{key}</TableCell>
                                  <TableCell>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : (
                          <p className="text-sm text-muted-foreground text-center py-4">No previous data</p>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>
                  
                  <TabsContent value="new" className="mt-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">Current Data</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {selectedAuditLog.newData && typeof selectedAuditLog.newData === 'object' ? (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Field</TableHead>
                                <TableHead>Value</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {Object.entries(selectedAuditLog.newData).map(([key, value]) => (
                                <TableRow key={key}>
                                  <TableCell className="font-medium">{key}</TableCell>
                                  <TableCell>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : (
                          <p className="text-sm text-muted-foreground text-center py-4">No current data</p>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

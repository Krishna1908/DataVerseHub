import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Role, User } from "@shared/schema";
import { ROLE_ROUTES, type RoleType } from "@shared/roleConfig";
import { 
  Users, 
  Shield,
  Key,
  Check,
  X
} from "lucide-react";

interface UserWithRoles extends User {
  roles?: Role[];
}

export default function UserManagement() {
  const [isEditPermissionsDialogOpen, setIsEditPermissionsDialogOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [activeTab, setActiveTab] = useState("users");
  const [searchQuery, setSearchQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

  const { data: users = [], isLoading: isLoadingUsers } = useQuery<UserWithRoles[]>({
    queryKey: ["/api/users"],
  });

  const { data: roles = [], isLoading: isLoadingRoles } = useQuery<Role[]>({
    queryKey: ["/api/roles"],
  });

  const handleEditPermissions = (role: Role) => {
    setSelectedRole(role);
    setIsEditPermissionsDialogOpen(true);
  };

  const isLoading = isLoadingUsers || isLoadingRoles;

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  const filteredUsers = users.filter((user) => {
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.toLowerCase();
      const matchesGlobalSearch = fullName.includes(searchLower) || 
        (user.email || '').toLowerCase().includes(searchLower) ||
        user.roles?.some(role => role.name.toLowerCase().includes(searchLower));
      if (!matchesGlobalSearch) return false;
    }
    
    if (columnFilters.name) {
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.toLowerCase();
      if (!fullName.includes(columnFilters.name.toLowerCase())) {
        return false;
      }
    }
    if (columnFilters.email && !(user.email || '').toLowerCase().includes(columnFilters.email.toLowerCase())) {
      return false;
    }
    if (columnFilters.role && !user.roles?.some(role => role.name.toLowerCase().includes(columnFilters.role.toLowerCase()))) {
      return false;
    }
    if (columnFilters.createdAt && !String(user.createdAt || '').toLowerCase().includes(columnFilters.createdAt.toLowerCase())) {
      return false;
    }
    
    return true;
  });

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-4">
          <div>
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-user-management-title">
              User Management
            </h2>
            <p className="text-muted-foreground">
              View users and role permissions
            </p>
          </div>
          <Input
            type="text"
            placeholder="Search users..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-64"
            data-testid="input-search-users"
          />
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="users" data-testid="tab-users">Users</TabsTrigger>
            <TabsTrigger value="roles" data-testid="tab-roles">Roles & Permissions</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="space-y-4 mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Users ({filteredUsers.length})</CardTitle>
                <CardDescription>
                  System users and their assigned roles
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-gray-50 dark:bg-gray-700">
                        <TableHead className="min-w-[200px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">Name</div>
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
                            <div className="font-semibold text-xs">Email</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.email || ''}
                              onChange={(e) => setColumnFilters(prev => ({ ...prev, email: e.target.value }))}
                              className="h-7 text-xs"
                              data-testid="filter-email"
                            />
                          </div>
                        </TableHead>
                        <TableHead className="min-w-[150px]">
                          <div className="space-y-1">
                            <div className="font-semibold text-xs">Role</div>
                            <Input
                              placeholder="Filter..."
                              value={columnFilters.role || ''}
                              onChange={(e) => setColumnFilters(prev => ({ ...prev, role: e.target.value }))}
                              className="h-7 text-xs"
                              data-testid="filter-role"
                            />
                          </div>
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
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUsers.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                            No users found matching your filters
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredUsers.map((user) => (
                          <TableRow 
                            key={user.id}
                            className="hover:bg-gray-50 dark:hover:bg-gray-700"
                            data-testid={`user-row-${user.id}`}
                          >
                            <TableCell className="font-medium">
                              <div className="flex items-center space-x-3">
                                <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                                  <span className="text-xs font-medium text-primary-foreground">
                                    {(user.firstName?.[0] || user.email?.[0])?.toUpperCase() || "U"}
                                  </span>
                                </div>
                                <span>
                                  {user.firstName && user.lastName 
                                    ? `${user.firstName} ${user.lastName}`
                                    : user.email
                                  }
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="text-gray-600 dark:text-gray-300">
                              {user.email}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {user.roles && user.roles.length > 0 ? (
                                  user.roles.map((role: Role) => (
                                    <Badge key={role.id} variant="secondary">
                                      {role.name}
                                    </Badge>
                                  ))
                                ) : (
                                  <Badge variant="outline">No role</Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-gray-600 dark:text-gray-300">
                              {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="roles" className="space-y-4 mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Roles ({roles.length})</CardTitle>
                <CardDescription>
                  System roles and their screen permissions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {roles.map((role) => (
                    <div
                      key={role.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/30"
                      data-testid={`role-row-${role.id}`}
                    >
                      <div className="flex items-center space-x-4">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                          <Shield className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{role.name}</p>
                          <p className="text-sm text-muted-foreground">{role.description}</p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditPermissions(role)}
                        data-testid={`button-view-permissions-${role.id}`}
                      >
                        <Key className="h-4 w-4 mr-2" />
                        View Permissions
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Edit Permissions Dialog */}
        <Dialog open={isEditPermissionsDialogOpen} onOpenChange={setIsEditPermissionsDialogOpen}>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto" data-testid="dialog-edit-permissions">
            <DialogHeader>
              <DialogTitle>Role Screen Access - {selectedRole?.name}</DialogTitle>
              <DialogDescription>
                View which screens this role can access
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="rounded-md border">
                <table className="w-full">
                  <thead className="border-b bg-muted/50">
                    <tr>
                      <th className="py-3 px-4 text-left text-sm font-medium">Screen</th>
                      <th className="py-3 px-4 text-left text-sm font-medium">Description</th>
                      <th className="py-3 px-4 text-center text-sm font-medium">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ROLE_ROUTES.map((route) => {
                      const hasAccess = route.allowedRoles.includes(selectedRole?.name as RoleType);
                      return (
                        <tr key={route.path} className="hover:bg-muted/30">
                          <td className="py-3 px-4 font-medium text-sm">{route.label}</td>
                          <td className="py-3 px-4 text-sm text-muted-foreground">{route.description}</td>
                          <td className="py-3 px-4 text-center">
                            {hasAccess ? (
                              <Badge variant="default" className="bg-green-600">
                                <Check className="h-3 w-3 mr-1" />
                                Enabled
                              </Badge>
                            ) : (
                              <Badge variant="secondary">
                                <X className="h-3 w-3 mr-1" />
                                Disabled
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              
              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  onClick={() => setIsEditPermissionsDialogOpen(false)}
                  data-testid="button-close-permissions"
                >
                  Close
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

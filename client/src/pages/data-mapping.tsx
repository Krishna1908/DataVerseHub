import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EntityDefinition } from "@shared/schema";
import { 
  ArrowRightLeft, 
  ArrowRight,
  Plus,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  MapPin,
  Database,
  FileText,
  Settings
} from "lucide-react";

export default function DataMapping() {
  const [selectedSource, setSelectedSource] = useState<string>("");
  const [selectedTarget, setSelectedTarget] = useState<string>("");
  const [activeTab, setActiveTab] = useState("mappings");

  const { data: entities } = useQuery<EntityDefinition[]>({
    queryKey: ["/api/entities"],
  });

  // Sample CSV mapping data based on the customer CSV
  const customerCsvMapping = {
    source: "Customer CSV (Trail_1758109148152.csv)",
    target: "Individual Customer Entity",
    mappings: [
      {
        id: "map-1",
        sourceField: "firstName",
        targetField: "firstName",
        dataType: "string",
        transformation: "Direct mapping",
        status: "mapped",
        required: true,
        sampleData: "Priya"
      },
      {
        id: "map-2", 
        sourceField: "lastName",
        targetField: "lastName",
        dataType: "string",
        transformation: "Direct mapping",
        status: "mapped",
        required: true,
        sampleData: "Patel"
      },
      {
        id: "map-3",
        sourceField: "email",
        targetField: "email", 
        dataType: "string",
        transformation: "Direct mapping",
        status: "mapped",
        required: true,
        sampleData: "priya.patel@email.net"
      },
      {
        id: "map-4",
        sourceField: "phone",
        targetField: "phone",
        dataType: "string", 
        transformation: "Direct mapping",
        status: "mapped",
        required: false,
        sampleData: "555-789-0123"
      },
      {
        id: "map-5",
        sourceField: "dateOfBirth",
        targetField: "dateOfBirth",
        dataType: "date",
        transformation: "Date format conversion (YYYY-MM-DD)",
        status: "mapped",
        required: false,
        sampleData: "1995-01-28"
      },
      {
        id: "map-6",
        sourceField: "city",
        targetField: "address",
        dataType: "string",
        transformation: "Concat with state and country",
        status: "mapped",
        required: false,
        sampleData: "Phoenix, AZ, USA"
      },
      {
        id: "map-7",
        sourceField: "state", 
        targetField: "address",
        dataType: "string",
        transformation: "Part of address concatenation",
        status: "mapped",
        required: false,
        sampleData: "AZ"
      },
      {
        id: "map-8",
        sourceField: "country",
        targetField: "address", 
        dataType: "string",
        transformation: "Part of address concatenation",
        status: "mapped",
        required: false,
        sampleData: "USA"
      },
      {
        id: "map-9",
        sourceField: "loyaltyStatus",
        targetField: "loyaltyTier",
        dataType: "string",
        transformation: "Direct mapping with validation",
        status: "mapped",
        required: false,
        sampleData: "Gold"
      }
    ]
  };

  const mappingTemplates = [
    {
      id: "template-1",
      name: "Customer CSV to Individual Customer",
      description: "Standard mapping for customer data import",
      sourceType: "CSV File",
      targetType: "Entity",
      fields: 9,
      status: "active"
    },
    {
      id: "template-2", 
      name: "Product CSV to Product Entity",
      description: "Standard mapping for product data import",
      sourceType: "CSV File",
      targetType: "Entity", 
      fields: 7,
      status: "draft"
    },
    {
      id: "template-3",
      name: "Supplier Data Integration",
      description: "Mapping for supplier data from external API",
      sourceType: "API Endpoint",
      targetType: "Entity",
      fields: 12,
      status: "active"
    }
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "mapped":
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "unmapped":
        return <XCircle className="h-4 w-4 text-red-600" />;
      case "warning":
        return <XCircle className="h-4 w-4 text-yellow-600" />;
      default:
        return <MapPin className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "mapped":
        return <Badge className="bg-green-100 text-green-800">Mapped</Badge>;
      case "unmapped":
        return <Badge className="bg-red-100 text-red-800">Unmapped</Badge>;
      case "warning":
        return <Badge className="bg-yellow-100 text-yellow-800">Warning</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  const getTemplateStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge className="bg-green-100 text-green-800">Active</Badge>;
      case "draft":
        return <Badge className="bg-blue-100 text-blue-800">Draft</Badge>;
      case "archived":
        return <Badge variant="outline">Archived</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold text-foreground" data-testid="text-data-mapping-title">
              Data Mapping
            </h2>
            <p className="text-muted-foreground">
              Configure field mappings between data sources and target entities
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <Button data-testid="button-create-mapping">
              <Plus className="mr-2 h-4 w-4" />
              Create Mapping
            </Button>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card data-testid="card-total-mappings">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-foreground">9</div>
                  <p className="text-sm text-muted-foreground">Field Mappings</p>
                </div>
                <ArrowRightLeft className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-mapped-fields">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-green-600">9</div>
                  <p className="text-sm text-muted-foreground">Mapped</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-unmapped-fields">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-red-600">0</div>
                  <p className="text-sm text-muted-foreground">Unmapped</p>
                </div>
                <XCircle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-mapping-templates">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-blue-600">3</div>
                  <p className="text-sm text-muted-foreground">Templates</p>
                </div>
                <FileText className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Source and Target Selection */}
        <Card>
          <CardHeader>
            <CardTitle>Current Mapping: Customer CSV → Individual Customer Entity</CardTitle>
            <CardDescription>
              Active mapping configuration for the Customer Demo Import pipeline
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center space-x-4 p-6">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                  <FileText className="h-6 w-6 text-blue-600" />
                </div>
                <div>
                  <div className="font-semibold">Customer CSV</div>
                  <div className="text-sm text-muted-foreground">Trail_1758109148152.csv</div>
                </div>
              </div>
              
              <ArrowRight className="h-8 w-8 text-muted-foreground" />
              
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                  <Database className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <div className="font-semibold">Individual Customer</div>
                  <div className="text-sm text-muted-foreground">Entity</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="mappings" data-testid="tab-field-mappings">Field Mappings</TabsTrigger>
            <TabsTrigger value="templates" data-testid="tab-mapping-templates">Templates</TabsTrigger>
            <TabsTrigger value="transformations" data-testid="tab-transformations">Transformations</TabsTrigger>
          </TabsList>

          <TabsContent value="mappings" className="space-y-6">
            {/* Field Mappings Table */}
            <Card>
              <CardHeader>
                <CardTitle>Field Mapping Configuration</CardTitle>
                <CardDescription>
                  Configure how source fields map to target entity fields
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Source Field</TableHead>
                      <TableHead>Target Field</TableHead>
                      <TableHead>Data Type</TableHead>
                      <TableHead>Transformation</TableHead>
                      <TableHead>Required</TableHead>
                      <TableHead>Sample Data</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customerCsvMapping.mappings.map((mapping) => (
                      <TableRow key={mapping.id} data-testid={`row-mapping-${mapping.id}`}>
                        <TableCell className="font-medium">{mapping.sourceField}</TableCell>
                        <TableCell>{mapping.targetField}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{mapping.dataType}</Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate" title={mapping.transformation}>
                          {mapping.transformation}
                        </TableCell>
                        <TableCell>
                          {mapping.required ? (
                            <Badge className="bg-red-100 text-red-800">Required</Badge>
                          ) : (
                            <Badge variant="outline">Optional</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-sm">{mapping.sampleData}</TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(mapping.status)}
                            {getStatusBadge(mapping.status)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-1">
                            <Button variant="ghost" size="sm" data-testid={`button-edit-mapping-${mapping.id}`}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="sm" data-testid={`button-delete-mapping-${mapping.id}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="templates" className="space-y-6">
            {/* Mapping Templates */}
            <Card>
              <CardHeader>
                <CardTitle>Mapping Templates</CardTitle>
                <CardDescription>
                  Reusable mapping configurations for common data integration patterns
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4">
                  {mappingTemplates.map((template) => (
                    <Card key={template.id} className="p-4 hover:shadow-md transition-shadow" data-testid={`card-template-${template.id}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                            <FileText className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <h4 className="font-semibold">{template.name}</h4>
                            <p className="text-sm text-muted-foreground">{template.description}</p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          {getTemplateStatusBadge(template.status)}
                          <Button variant="outline" size="sm" data-testid={`button-use-template-${template.id}`}>
                            Use Template
                          </Button>
                          <Button variant="ghost" size="sm" data-testid={`button-edit-template-${template.id}`}>
                            <Edit className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Source:</span>
                          <span className="ml-2 font-medium">{template.sourceType}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Target:</span>
                          <span className="ml-2 font-medium">{template.targetType}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Fields:</span>
                          <span className="ml-2 font-medium">{template.fields} mappings</span>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="transformations" className="space-y-6">
            {/* Transformation Rules */}
            <Card>
              <CardHeader>
                <CardTitle>Data Transformations</CardTitle>
                <CardDescription>
                  Configure data transformation rules applied during mapping
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-semibold">Address Concatenation</h4>
                        <p className="text-sm text-muted-foreground">
                          Combine city, state, and country into single address field
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Badge className="bg-green-100 text-green-800">Active</Badge>
                        <Button variant="ghost" size="sm">
                          <Settings className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 p-3 bg-muted/30 rounded font-mono text-sm">
                      CONCAT(city, ", ", state, ", ", country)
                    </div>
                  </Card>

                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-semibold">Date Format Standardization</h4>
                        <p className="text-sm text-muted-foreground">
                          Convert date formats to ISO 8601 standard
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Badge className="bg-green-100 text-green-800">Active</Badge>
                        <Button variant="ghost" size="sm">
                          <Settings className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 p-3 bg-muted/30 rounded font-mono text-sm">
                      DATE_FORMAT(dateOfBirth, 'YYYY-MM-DD')
                    </div>
                  </Card>

                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-semibold">Phone Number Validation</h4>
                        <p className="text-sm text-muted-foreground">
                          Validate and format phone numbers to standard format
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Badge className="bg-green-100 text-green-800">Active</Badge>
                        <Button variant="ghost" size="sm">
                          <Settings className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 p-3 bg-muted/30 rounded font-mono text-sm">
                      REGEX_REPLACE(phone, '^(\\d{3})-(\\d{3})-(\\d{4})$', '($1) $2-$3')
                    </div>
                  </Card>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
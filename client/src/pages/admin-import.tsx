import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MainLayout } from "@/components/layout/main-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { 
  Database, 
  Upload, 
  CheckCircle, 
  AlertCircle, 
  Loader2,
  RefreshCw
} from "lucide-react";

interface ImportResult {
  success: boolean;
  tablesImported: number;
  totalRecords: number;
  details: Array<{
    table: string;
    imported: number;
    success: boolean;
    error?: string;
  }>;
  message: string;
}

export default function AdminImport() {
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [progress, setProgress] = useState(0);
  const { toast } = useToast();

  const importMutation = useMutation({
    mutationFn: async (): Promise<ImportResult> => {
      const response = await apiRequest("POST", "/api/admin/import-demo-data", {});
      return await response.json();
    },
    onSuccess: (result: ImportResult) => {
      setImportResult(result);
      setProgress(100);
      toast({
        title: "Import Successful!",
        description: `Imported ${result.totalRecords} records across ${result.tablesImported} tables`,
      });
    },
    onError: (error: any) => {
      setProgress(0);
      toast({
        title: "Import Failed",
        description: error.message || "Failed to import demo data",
        variant: "destructive",
      });
    },
  });

  const checkDataMutation = useMutation({
    mutationFn: async (): Promise<{domains: number, records: number, users: number}> => {
      const response = await apiRequest("GET", "/api/admin/data-status", {});
      return await response.json();
    },
  });

  const handleImport = () => {
    setImportResult(null);
    setProgress(0);
    
    // Simulate progress for UX
    const progressInterval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 90) {
          clearInterval(progressInterval);
          return prev;
        }
        return prev + 10;
      });
    }, 300);

    importMutation.mutate();
  };

  const handleCheckData = () => {
    checkDataMutation.mutate();
  };

  return (
    <MainLayout>
      <div className="container mx-auto p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Database className="h-8 w-8 text-blue-500" />
          <div>
            <h1 className="text-3xl font-bold">Admin Data Import</h1>
            <p className="text-muted-foreground">Import demo data to populate your MDM system</p>
          </div>
        </div>

        {/* Current Data Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5" />
              Current Data Status
            </CardTitle>
            <CardDescription>
              Check what data currently exists in your system
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4 items-center">
              <Button 
                onClick={handleCheckData}
                variant="outline"
                disabled={checkDataMutation.isPending}
                data-testid="button-check-data"
              >
                {checkDataMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                Check Current Data
              </Button>

              {checkDataMutation.data && (
                <div className="flex gap-2">
                  <Badge variant="outline">
                    Domains: {checkDataMutation.data.domains || 0}
                  </Badge>
                  <Badge variant="outline">
                    Records: {checkDataMutation.data.records || 0}
                  </Badge>
                  <Badge variant="outline">
                    Users: {checkDataMutation.data.users || 0}
                  </Badge>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Import Demo Data */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Import Demo Data
            </CardTitle>
            <CardDescription>
              Import comprehensive demo data including domains, entities, records, and quality rules
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>What will be imported:</strong>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>• 7 Data Domains (Customer, Product, etc.)</li>
                  <li>• 9 Entity Definitions with schemas</li>
                  <li>• 173+ Data Records</li>
                  <li>• 200+ Quality Rules</li>
                  <li>• Match Rules and Survivorship Rules</li>
                  <li>• Pipeline Configurations</li>
                  <li>• User Accounts and Roles</li>
                </ul>
              </AlertDescription>
            </Alert>

            {importMutation.isPending && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Importing data...</span>
                </div>
                <Progress value={progress} className="w-full" />
              </div>
            )}

            <Button 
              onClick={handleImport}
              disabled={importMutation.isPending}
              className="w-full"
              size="lg"
              data-testid="button-import-demo"
            >
              {importMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Importing Demo Data...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Import Demo Data
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Import Results */}
        {importResult && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {importResult.success ? (
                  <CheckCircle className="h-5 w-5 text-green-500" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-red-500" />
                )}
                Import Results
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Alert className={importResult.success ? "border-green-200" : "border-red-200"}>
                <AlertDescription>
                  <strong>{importResult.message}</strong>
                  {importResult.success && (
                    <div className="mt-2">
                      Successfully imported <strong>{importResult.totalRecords} records</strong> across <strong>{importResult.tablesImported} tables</strong>
                    </div>
                  )}
                </AlertDescription>
              </Alert>

              {importResult.details && importResult.details.length > 0 && (
                <div className="mt-4">
                  <h4 className="font-medium mb-2">Import Details:</h4>
                  <div className="space-y-1">
                    {importResult.details.map((detail, index) => (
                      <div key={index} className="flex items-center justify-between text-sm">
                        <span>{detail.table}</span>
                        <div className="flex items-center gap-2">
                          <Badge variant={detail.success ? "default" : "destructive"}>
                            {detail.imported} records
                          </Badge>
                          {detail.error && (
                            <span className="text-red-500 text-xs">{detail.error}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {importResult.success && (
                <div className="mt-4 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
                  <p className="text-sm text-green-800 dark:text-green-200">
                    🎉 <strong>Success!</strong> Your system is now populated with demo data. 
                    Navigate to <strong>Data Domains</strong> or <strong>Data Records</strong> to see the imported data.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
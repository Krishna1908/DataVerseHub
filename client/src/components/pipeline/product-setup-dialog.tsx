import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { 
  Package, 
  Database, 
  Workflow,
  CheckCircle,
  Loader2,
  AlertCircle
} from "lucide-react";

interface ProductSetupDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ProductSetupDialog({ 
  isOpen, 
  onClose, 
  onSuccess 
}: ProductSetupDialogProps) {
  const [isInitializing, setIsInitializing] = useState(false);
  const [initResult, setInitResult] = useState<any>(null);
  const { toast } = useToast();

  const initializeProductData = async () => {
    setIsInitializing(true);
    setInitResult(null);

    try {
      const result = await apiRequest("POST", "/api/seed/product");
      setInitResult(result);
      
      toast({
        title: "Product setup completed!",
        description: "Product domain, entity, and pipeline have been created successfully.",
      });
      
      onSuccess?.();
    } catch (error: any) {
      console.error('Product initialization error:', error);
      toast({
        title: "Setup failed",
        description: error.message || "Failed to initialize product data",
        variant: "destructive",
      });
    } finally {
      setIsInitializing(false);
    }
  };

  const handleClose = () => {
    setInitResult(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl" data-testid="product-setup-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Package className="h-5 w-5 text-green-600" />
            <span>Initialize Product Catalog Data</span>
          </DialogTitle>
          <DialogDescription>
            Set up the Product domain, Product entity, and Product Catalog Sync pipeline with data quality workflow
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {!initResult && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Product Data Quality Setup</CardTitle>
                  <CardDescription>
                    This will create a complete Product data management solution with quality validation
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex items-center space-x-3 p-3 border rounded-lg">
                      <Database className="h-8 w-8 text-green-600" />
                      <div>
                        <h4 className="font-medium">Product Domain</h4>
                        <p className="text-sm text-muted-foreground">Master data domain</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3 p-3 border rounded-lg">
                      <Package className="h-8 w-8 text-green-600" />
                      <div>
                        <h4 className="font-medium">Product Entity</h4>
                        <p className="text-sm text-muted-foreground">Catalog schema & validation</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3 p-3 border rounded-lg">
                      <Workflow className="h-8 w-8 text-green-600" />
                      <div>
                        <h4 className="font-medium">Import Pipeline</h4>
                        <p className="text-sm text-muted-foreground">CSV processing workflow</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="font-medium">Data Quality Features:</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <Badge variant="secondary" className="justify-start">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Data Standardization
                      </Badge>
                      <Badge variant="secondary" className="justify-start">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Quality Validation
                      </Badge>
                      <Badge variant="secondary" className="justify-start">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Field Mapping
                      </Badge>
                      <Badge variant="secondary" className="justify-start">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Error Handling
                      </Badge>
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <Button 
                      onClick={initializeProductData} 
                      disabled={isInitializing}
                      className="w-full"
                      data-testid="button-initialize-product"
                    >
                      {isInitializing ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Initializing Product Setup...
                        </>
                      ) : (
                        <>
                          <Package className="h-4 w-4 mr-2" />
                          Initialize Product Data
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {initResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2 text-green-600">
                  <CheckCircle className="h-5 w-5" />
                  <span>Setup Complete!</span>
                </CardTitle>
                <CardDescription>Product data infrastructure has been successfully initialized</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4">
                  <div className="p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                    <h4 className="font-medium text-green-800 dark:text-green-200 mb-2">Created Resources:</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>Product Domain:</span>
                        <Badge variant="outline">{initResult.domain?.name}</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Product Entity:</span>
                        <Badge variant="outline">{initResult.entity?.name}</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Import Pipeline:</span>
                        <Badge variant="outline">{initResult.pipeline?.name}</Badge>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
                    <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-2">
                      <AlertCircle className="h-4 w-4 inline mr-1" />
                      Next Steps:
                    </h4>
                    <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
                      <li>• Visit the Data Quality page to configure quality rules</li>
                      <li>• Use Pipeline Designer to test CSV uploads</li>
                      <li>• Review quality metrics and validation results</li>
                      <li>• Set up match rules for duplicate detection</li>
                    </ul>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button onClick={handleClose} data-testid="button-close-setup">
                    Close
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
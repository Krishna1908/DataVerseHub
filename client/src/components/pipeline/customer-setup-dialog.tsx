import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { 
  Database, 
  User, 
  Workflow,
  CheckCircle,
  Loader2,
  AlertCircle
} from "lucide-react";

interface CustomerSetupDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CustomerSetupDialog({ 
  isOpen, 
  onClose, 
  onSuccess 
}: CustomerSetupDialogProps) {
  const [isInitializing, setIsInitializing] = useState(false);
  const [initResult, setInitResult] = useState<any>(null);
  const { toast } = useToast();

  const initializeCustomerData = async () => {
    setIsInitializing(true);
    setInitResult(null);

    try {
      const result = await apiRequest("POST", "/api/seed/customer");
      setInitResult(result);
      
      toast({
        title: "Customer setup completed!",
        description: "Customer domain, entity, and pipeline have been created successfully.",
      });
      
      onSuccess?.();
    } catch (error: any) {
      console.error('Customer initialization error:', error);
      toast({
        title: "Setup failed",
        description: error.message || "Failed to initialize customer data",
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
      <DialogContent className="max-w-2xl" data-testid="customer-setup-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Database className="h-5 w-5 text-primary" />
            <span>Initialize Customer Demo Data</span>
          </DialogTitle>
          <DialogDescription>
            Set up the Customer domain, Individual Customer entity, and Customer Demo Import pipeline
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {!initResult && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Database className="h-5 w-5 text-blue-600" />
                    <span>What will be created:</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <User className="h-4 w-4 text-blue-600" />
                    <div>
                      <div className="font-medium">Customer Domain</div>
                      <div className="text-sm text-muted-foreground">Master data domain for customer information</div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <Database className="h-4 w-4 text-green-600" />
                    <div>
                      <div className="font-medium">Individual Customer Entity</div>
                      <div className="text-sm text-muted-foreground">Entity schema with email, firstName, lastName, address, phone</div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <Workflow className="h-4 w-4 text-purple-600" />
                    <div>
                      <div className="font-medium">Customer Demo Import Pipeline</div>
                      <div className="text-sm text-muted-foreground">Pre-configured pipeline: CSV Source → Validation → Customer Entity</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={handleClose} data-testid="button-cancel-setup">
                  Cancel
                </Button>
                <Button 
                  onClick={initializeCustomerData} 
                  disabled={isInitializing}
                  data-testid="button-initialize-customer"
                >
                  {isInitializing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Initializing...
                    </>
                  ) : (
                    <>
                      <Database className="mr-2 h-4 w-4" />
                      Initialize Customer Data
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {initResult && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                    <span>Setup Completed Successfully!</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Customer Domain:</span>
                      <Badge variant="outline">{initResult.domain.name}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Individual Customer Entity:</span>
                      <Badge variant="outline">{initResult.entity.name}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Customer Demo Import Pipeline:</span>
                      <Badge variant="outline">{initResult.pipeline.name}</Badge>
                    </div>
                  </div>

                  <div className="p-3 border border-green-200 rounded-md bg-green-50">
                    <div className="flex items-center space-x-2 text-green-700">
                      <CheckCircle className="h-4 w-4" />
                      <span className="font-medium">Ready to use!</span>
                    </div>
                    <p className="text-sm text-green-600 mt-1">
                      You can now use the Customer Demo Import pipeline to upload and process CSV files.
                    </p>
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
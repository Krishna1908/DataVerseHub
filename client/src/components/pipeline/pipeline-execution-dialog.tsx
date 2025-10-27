import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { DataPipeline } from "@shared/schema";
import { 
  Upload, 
  Play, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  FileText,
  Clock,
  RefreshCw,
  Database
} from "lucide-react";

interface PipelineExecutionDialogProps {
  pipeline: DataPipeline | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (result: any) => void;
}

export function PipelineExecutionDialog({ 
  pipeline, 
  isOpen, 
  onClose, 
  onSuccess 
}: PipelineExecutionDialogProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState<any>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [csvPreview, setCsvPreview] = useState<string[][]>([]);
  const [loadMode, setLoadMode] = useState<"APPEND" | "REPLACE">("APPEND");
  const [sourceSystemId, setSourceSystemId] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  
  // Fetch source systems
  const { data: sourceSystems = [] } = useQuery<any[]>({
    queryKey: ["/api/source-systems"],
  });

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      toast({
        title: "Invalid file type",
        description: "Please select a CSV file",
        variant: "destructive",
      });
      return;
    }

    setUploadedFile(file);
    
    // Preview first few rows
    const reader = new FileReader();
    reader.onload = (e) => {
      const csvText = e.target?.result as string;
      const lines = csvText.split('\n').slice(0, 5); // First 5 lines
      const preview = lines.map(line => line.split(',').map(cell => cell.trim()));
      setCsvPreview(preview);
    };
    reader.readAsText(file);
  };

  const executePipeline = async () => {
    if (!pipeline || !uploadedFile) return;

    setIsExecuting(true);
    setExecutionResult(null);

    try {
      // Validate pipeline ID before making request
      if (!pipeline.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pipeline.id)) {
        throw new Error(`Invalid pipeline ID: ${pipeline.id}`);
      }

      console.log(`Executing pipeline: ${pipeline.name} (ID: ${pipeline.id})`);

      const formData = new FormData();
      formData.append('csvFile', uploadedFile);
      formData.append('loadMode', loadMode);
      if (sourceSystemId) {
        formData.append('sourceSystemId', sourceSystemId);
      }

      // Get CSRF token
      const csrfResponse = await fetch('/api/auth/csrf', {
        credentials: 'include',
      });
      const csrfData = await csrfResponse.json();

      const response = await fetch(`/api/pipelines/${encodeURIComponent(pipeline.id)}/execute`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
        headers: {
          'X-CSRF-Token': csrfData.csrfToken,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
      }

      const result = await response.json();
      setExecutionResult(result);
      
      if (result.status === 'SUCCESS') {
        toast({
          title: "Pipeline executed successfully!",
          description: `Processed ${result.recordsProcessed} records, ${result.recordsSuccess} successful`,
        });
        onSuccess?.(result);
      } else {
        toast({
          title: "Pipeline execution failed",
          description: result.errorMessage || "Unknown error occurred",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Pipeline execution error:', error);
      toast({
        title: "Error",
        description: "Failed to execute pipeline",
        variant: "destructive",
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const resetDialog = () => {
    setUploadedFile(null);
    setCsvPreview([]);
    setExecutionResult(null);
    setIsUploading(false);
    setIsExecuting(false);
    setLoadMode("APPEND");
    setSourceSystemId("");
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetDialog();
    onClose();
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return <CheckCircle className="h-5 w-5 text-green-600" />;
      case 'FAILED':
        return <XCircle className="h-5 w-5 text-red-600" />;
      default:
        return <Clock className="h-5 w-5 text-blue-600" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return 'bg-green-100 text-green-800';
      case 'FAILED':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-blue-100 text-blue-800';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto" data-testid="pipeline-execution-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Play className="h-5 w-5 text-primary" />
            <span>Execute Pipeline: {pipeline?.name}</span>
          </DialogTitle>
          <DialogDescription>
            Upload a CSV file and execute the pipeline to process customer data
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* File Upload Section */}
          {!executionResult && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Upload className="h-5 w-5" />
                    <span>Upload CSV File</span>
                  </CardTitle>
                  <CardDescription>
                    Select a CSV file containing customer data to process
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="csv-file">Choose CSV File</Label>
                    <Input
                      id="csv-file"
                      ref={fileInputRef}
                      type="file"
                      accept=".csv"
                      onChange={handleFileSelect}
                      data-testid="input-csv-file"
                    />
                  </div>
                  
                  {uploadedFile && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Selected File:</span>
                        <Badge variant="outline">{uploadedFile.name}</Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Size: {(uploadedFile.size / 1024).toFixed(2)} KB
                      </div>
                    </div>
                  )}

                  {csvPreview.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-sm font-medium">CSV Preview:</h4>
                      <div className="border rounded-md p-3 bg-muted/30">
                        <div className="text-xs font-mono space-y-1">
                          {csvPreview.map((row, index) => (
                            <div key={index} className={index === 0 ? "font-bold" : ""}>
                              {row.join(' | ')}
                            </div>
                          ))}
                          {csvPreview.length >= 5 && (
                            <div className="text-muted-foreground">...</div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Load Mode Selection */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <RefreshCw className="h-5 w-5" />
                    <span>Data Load Mode</span>
                  </CardTitle>
                  <CardDescription>
                    Choose how to handle existing data when running this pipeline
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <RadioGroup value={loadMode} onValueChange={(value: "APPEND" | "REPLACE") => setLoadMode(value)}>
                    <div className="space-y-3">
                      <div 
                        className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/30 cursor-pointer transition-colors" 
                        onClick={() => setLoadMode("APPEND")}
                      >
                        <RadioGroupItem value="APPEND" id="append-mode" data-testid="radio-append-exec" />
                        <div className="flex-1">
                          <Label htmlFor="append-mode" className="cursor-pointer font-medium">
                            Append - Add to Existing Data (Default)
                          </Label>
                          <p className="text-sm text-muted-foreground mt-1">
                            New records added to existing data. Safe for production.
                          </p>
                          <Badge variant="secondary" className="mt-2 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100">
                            Production Safe
                          </Badge>
                        </div>
                      </div>
                      
                      <div 
                        className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-muted/30 cursor-pointer transition-colors" 
                        onClick={() => setLoadMode("REPLACE")}
                      >
                        <RadioGroupItem value="REPLACE" id="replace-mode" data-testid="radio-replace-exec" />
                        <div className="flex-1">
                          <Label htmlFor="replace-mode" className="cursor-pointer font-medium">
                            Replace - Delete Existing Data
                          </Label>
                          <p className="text-sm text-muted-foreground mt-1">
                            All existing records deleted first. Cannot be undone.
                          </p>
                          <Badge variant="destructive" className="mt-2">
                            Destructive
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </RadioGroup>
                </CardContent>
              </Card>

              {/* Source System Selection */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Database className="h-5 w-5" />
                    <span>Source System (Optional)</span>
                  </CardTitle>
                  <CardDescription>
                    Select the source system this data is coming from for lineage tracking
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <Label htmlFor="source-system">Source System</Label>
                    <Select value={sourceSystemId || undefined} onValueChange={(value) => setSourceSystemId(value || "")}>
                      <SelectTrigger id="source-system" data-testid="select-source-system">
                        <SelectValue placeholder="None (Skip lineage tracking)" />
                      </SelectTrigger>
                      <SelectContent>
                        {sourceSystems.map((system: any) => (
                          <SelectItem key={system.id} value={system.id}>
                            {system.name} {system.systemType && `(${system.systemType})`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {sourceSystems.length === 0 && (
                      <p className="text-sm text-muted-foreground mt-2">
                        No source systems configured yet. Go to Data Management → Source Systems to create one.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Execute Button */}
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={handleClose} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button 
                  onClick={executePipeline} 
                  disabled={!uploadedFile || isExecuting}
                  data-testid="button-execute-pipeline"
                >
                  {isExecuting ? (
                    <>
                      <Clock className="mr-2 h-4 w-4 animate-spin" />
                      Executing...
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 h-4 w-4" />
                      Execute Pipeline
                    </>
                  )}
                </Button>
              </div>
            </>
          )}

          {/* Execution Results */}
          {executionResult && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    {getStatusIcon(executionResult.status)}
                    <span>Execution Results</span>
                  </div>
                  <Badge className={getStatusColor(executionResult.status)}>
                    {executionResult.status}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-sm font-medium">Records Processed</div>
                    <div className="text-2xl font-bold">{executionResult.recordsProcessed}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium">Records Successful</div>
                    <div className="text-2xl font-bold text-green-600">{executionResult.recordsSuccess}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium">Records Failed</div>
                    <div className="text-2xl font-bold text-red-600">{executionResult.recordsFailed}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium">Run ID</div>
                    <div className="text-sm font-mono">{executionResult.runId}</div>
                  </div>
                </div>

                {executionResult.errorMessage && (
                  <div className="p-3 border border-red-200 rounded-md bg-red-50">
                    <div className="flex items-center space-x-2 text-red-700">
                      <AlertCircle className="h-4 w-4" />
                      <span className="font-medium">Error Message:</span>
                    </div>
                    <p className="text-sm text-red-600 mt-1">{executionResult.errorMessage}</p>
                  </div>
                )}

                {executionResult.logs && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium">Execution Logs:</h4>
                    <div className="p-3 border rounded-md bg-muted/30">
                      <pre className="text-xs whitespace-pre-wrap font-mono">
                        {executionResult.logs}
                      </pre>
                    </div>
                  </div>
                )}

                <div className="flex justify-end space-x-2">
                  <Button variant="outline" onClick={resetDialog} data-testid="button-run-again">
                    <Upload className="mr-2 h-4 w-4" />
                    Run Again
                  </Button>
                  <Button onClick={handleClose} data-testid="button-close">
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
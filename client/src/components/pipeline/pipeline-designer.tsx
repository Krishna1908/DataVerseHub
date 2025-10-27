import { useState, useCallback, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataPipeline } from "@shared/schema";
import { PipelineNode, PipelineConnection } from "@/types/index";
import { PipelineExecutionDialog } from "./pipeline-execution-dialog";
import { 
  Play, 
  Pause, 
  Save, 
  Download, 
  Upload,
  Database,
  Filter,
  ArrowRight,
  Settings,
  Plus,
  Trash2,
  Copy,
  FileText,
  Table,
  Workflow
} from "lucide-react";

interface PipelineDesignerProps {
  pipeline?: DataPipeline | null;
  onSave?: (config: any) => void;
}

export function PipelineDesigner({ pipeline, onSave }: PipelineDesignerProps) {
  const [nodes, setNodes] = useState<PipelineNode[]>([]);
  const [connections, setConnections] = useState<PipelineConnection[]>([]);
  const [selectedNode, setSelectedNode] = useState<PipelineNode | null>(null);
  const [isConfigDialogOpen, setIsConfigDialogOpen] = useState(false);
  const [isExecutionDialogOpen, setIsExecutionDialogOpen] = useState(false);
  const [draggedNode, setDraggedNode] = useState<PipelineNode | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionStart, setConnectionStart] = useState<{ nodeId: string; handle: 'input' | 'output' } | null>(null);
  const [tempConnection, setTempConnection] = useState<{ x: number; y: number } | null>(null);
  const [wasDragging, setWasDragging] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [, navigate] = useLocation();

  // Load pipeline configuration when pipeline prop changes
  useEffect(() => {
    if (pipeline?.config) {
      try {
        const config = typeof pipeline.config === 'string' ? JSON.parse(pipeline.config) : pipeline.config;
        setNodes(config.nodes || []);
        setConnections(config.connections || []);
      } catch (error) {
        console.error('Error parsing pipeline config:', error);
        setNodes([]);
        setConnections([]);
      }
    } else {
      setNodes([]);
      setConnections([]);
    }
  }, [pipeline]);

  const nodeTypes = [
    {
      type: "source",
      label: "Data Source",
      icon: Database,
      description: "Import data from various sources",
      templates: [
        { id: "csv", name: "CSV File", config: { fileType: "csv" } },
        { id: "json", name: "JSON File", config: { fileType: "json" } },
        { id: "xml", name: "XML File", config: { fileType: "xml" } },
        { id: "api", name: "REST API", config: { endpoint: "", method: "GET" } },
        { id: "database", name: "Database", config: { connectionString: "", query: "" } }
      ]
    },
    {
      type: "transform",
      label: "Transform",
      icon: Filter,
      description: "Transform and clean data",
      templates: [
        { id: "validate", name: "Data Validation", config: { rules: [] } },
        { id: "deduplication", name: "Duplicate Detection", config: { algorithm: "fuzzy", fields: [], threshold: 85 } },
        { id: "survivorship", name: "Survivorship Rules", config: { rules: [] } },
        { id: "filter", name: "Filter Rows", config: { condition: "" } },
        { id: "map", name: "Map Fields", config: { fieldMapping: {} } },
        { id: "aggregate", name: "Aggregate", config: { groupBy: [], functions: [] } },
        { id: "join", name: "Join Tables", config: { joinType: "inner", on: [] } }
      ]
    },
    {
      type: "destination",
      label: "Destination",
      icon: Upload,
      description: "Output data to target systems",
      templates: [
        { id: "file", name: "File Output", config: { format: "csv", path: "" } },
        { id: "database", name: "Database Insert", config: { table: "", mode: "insert" } },
        { id: "golden-records", name: "Golden Records", config: { entityType: "Employee", generateGoldenRecord: true } },
        { id: "api", name: "API Endpoint", config: { endpoint: "", method: "POST" } }
      ]
    }
  ];

  const handleDragStart = (nodeType: any, template: any) => {
    setDraggedNode({
      id: `${nodeType.type}-${Date.now()}`,
      type: nodeType.type as "source" | "transform" | "destination",
      label: template.name,
      config: template.config,
      position: { x: 0, y: 0 }
    });
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (!draggedNode || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    // Account for scroll position when dropping nodes
    const scrollLeft = canvasRef.current.scrollLeft;
    const scrollTop = canvasRef.current.scrollTop;
    const workspaceWidth = 2000;
    const workspaceHeight = 2000;
    const nodeWidth = 150; // Approximate node width
    const nodeHeight = 100; // Approximate node height
    
    // Calculate position with scroll offset and clamp to workspace bounds
    const x = Math.max(0, Math.min(
      workspaceWidth - nodeWidth,
      e.clientX - rect.left + scrollLeft
    ));
    const y = Math.max(0, Math.min(
      workspaceHeight - nodeHeight,
      e.clientY - rect.top + scrollTop
    ));

    const newNode = {
      ...draggedNode,
      position: { x, y }
    };

    setNodes(prev => [...prev, newNode]);
    setDraggedNode(null);
  }, [draggedNode]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleNodeClick = (node: PipelineNode) => {
    // Don't open config if we just finished dragging
    if (wasDragging) {
      return;
    }
    setSelectedNode(node);
    setIsConfigDialogOpen(true);
  };

  const handleNodeMouseDown = (e: React.MouseEvent, node: PipelineNode) => {
    // Skip if clicking on connection points or delete button
    const target = e.target as HTMLElement;
    if (target.closest('[data-testid*="input-"], [data-testid*="output-"], [data-testid*="delete-"]')) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    if (!canvasRef.current) return;

    const canvasRect = canvasRef.current.getBoundingClientRect();
    const nodeElement = e.currentTarget as HTMLElement;
    const nodeRect = nodeElement.getBoundingClientRect();
    
    // Calculate offset from mouse to node top-left
    const offset = {
      x: e.clientX - nodeRect.left,
      y: e.clientY - nodeRect.top
    };

    const startX = e.clientX;
    const startY = e.clientY;
    let hasMoved = false;

    const handleMouseMove = (e: MouseEvent) => {
      if (!canvasRef.current) return;

      // Calculate movement distance to detect actual dragging vs clicks
      const deltaX = Math.abs(e.clientX - startX);
      const deltaY = Math.abs(e.clientY - startY);
      
      if (deltaX > 3 || deltaY > 3) {
        hasMoved = true;
        setWasDragging(true);
      }

      if (hasMoved) {
        const canvasRect = canvasRef.current.getBoundingClientRect();
        const nodeRect = nodeElement.getBoundingClientRect();
        
        // Account for scroll position and use workspace dimensions (2000x2000)
        const scrollLeft = canvasRef.current.scrollLeft;
        const scrollTop = canvasRef.current.scrollTop;
        const workspaceWidth = 2000;
        const workspaceHeight = 2000;
        
        // Calculate new position maintaining the original offset and accounting for scroll
        const newX = Math.max(0, Math.min(
          workspaceWidth - nodeRect.width, 
          e.clientX - canvasRect.left - offset.x + scrollLeft
        ));
        const newY = Math.max(0, Math.min(
          workspaceHeight - nodeRect.height, 
          e.clientY - canvasRect.top - offset.y + scrollTop
        ));

        setNodes(prev => prev.map(n => 
          n.id === node.id ? { ...n, position: { x: newX, y: newY } } : n
        ));
      }
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      
      // Clear drag flag after a brief delay to prevent onClick from firing
      if (hasMoved) {
        setTimeout(() => setWasDragging(false), 100);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleNodeDelete = (nodeId: string) => {
    setNodes(prev => prev.filter(n => n.id !== nodeId));
    setConnections(prev => prev.filter(c => c.source !== nodeId && c.target !== nodeId));
  };

  const handleConnectionStart = (nodeId: string, handle: 'input' | 'output', event: React.MouseEvent) => {
    event.stopPropagation();
    console.log('Connection start:', nodeId, handle);
    
    if (isConnecting && connectionStart) {
      // If already connecting, this is the end point
      handleConnectionEnd(nodeId, handle);
      return;
    }
    
    setIsConnecting(true);
    setConnectionStart({ nodeId, handle });
    
    const handleMouseMove = (e: MouseEvent) => {
      if (canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        setTempConnection({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top
        });
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      // Only end connection if clicking on canvas, not on connection points
      const target = e.target as HTMLElement;
      if (!target.closest('[data-testid*="input-"], [data-testid*="output-"]')) {
        console.log('Connection cancelled');
        setIsConnecting(false);
        setConnectionStart(null);
        setTempConnection(null);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleConnectionEnd = (targetNodeId: string, targetHandle: 'input' | 'output') => {
    console.log('Connection end:', targetNodeId, targetHandle, 'from:', connectionStart);
    
    if (!connectionStart || !isConnecting) return;

    // Prevent connecting to self
    if (connectionStart.nodeId === targetNodeId) {
      console.log('Cannot connect to self');
      setIsConnecting(false);
      setConnectionStart(null);
      setTempConnection(null);
      return;
    }

    // Ensure proper connection direction (output -> input)
    let sourceNodeId, targetNodeIdFinal;
    
    if (connectionStart.handle === 'output' && targetHandle === 'input') {
      sourceNodeId = connectionStart.nodeId;
      targetNodeIdFinal = targetNodeId;
    } else if (connectionStart.handle === 'input' && targetHandle === 'output') {
      sourceNodeId = targetNodeId;
      targetNodeIdFinal = connectionStart.nodeId;
    } else {
      console.log('Invalid connection direction');
      setIsConnecting(false);
      setConnectionStart(null);
      setTempConnection(null);
      return;
    }

    // Check if connection already exists
    const existingConnection = connections.find(
      c => c.source === sourceNodeId && c.target === targetNodeIdFinal
    );

    if (!existingConnection) {
      const newConnection: PipelineConnection = {
        id: `connection-${Date.now()}`,
        source: sourceNodeId,
        target: targetNodeIdFinal
      };
      console.log('Creating connection:', newConnection);
      setConnections(prev => [...prev, newConnection]);
    } else {
      console.log('Connection already exists');
    }

    setIsConnecting(false);
    setConnectionStart(null);
    setTempConnection(null);
    
    // Clean up global listeners
    document.removeEventListener('mousemove', () => {});
    document.removeEventListener('mouseup', () => {});
  };

  const handleConnectionDelete = (connectionId: string) => {
    setConnections(prev => prev.filter(c => c.id !== connectionId));
  };

  const handleNodeUpdate = (updatedNode: PipelineNode) => {
    setNodes(prev => prev.map(n => n.id === updatedNode.id ? updatedNode : n));
    setIsConfigDialogOpen(false);
    setSelectedNode(null);
  };

  const handleSave = () => {
    const config = {
      nodes,
      connections,
      settings: {
        version: "1.0",
        created: new Date().toISOString()
      }
    };
    onSave?.(config);
  };

  const getNodeIcon = (type: string) => {
    switch (type) {
      case "source":
        return Database;
      case "transform":
        return Filter;
      case "destination":
        return Upload;
      default:
        return Settings;
    }
  };

  const getNodeColor = (type: string) => {
    switch (type) {
      case "source":
        return "bg-blue-100 border-blue-300 text-blue-700";
      case "transform":
        return "bg-green-100 border-green-300 text-green-700";
      case "destination":
        return "bg-purple-100 border-purple-300 text-purple-700";
      default:
        return "bg-gray-100 border-gray-300 text-gray-700";
    }
  };

  return (
    <div className="h-[600px] flex border rounded-lg overflow-hidden" data-testid="pipeline-designer">
      {/* Toolbar */}
      <div className="w-64 bg-muted/30 border-r p-4 overflow-y-auto">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Components</h3>
            <Button size="sm" variant="outline" data-testid="button-save-pipeline">
              <Save className="h-4 w-4" />
            </Button>
          </div>

          {nodeTypes.map((nodeType) => {
            const IconComponent = nodeType.icon;
            return (
              <div key={nodeType.type} className="space-y-2">
                <h4 className="text-sm font-medium text-muted-foreground flex items-center">
                  <IconComponent className="h-4 w-4 mr-2" />
                  {nodeType.label}
                </h4>
                <div className="space-y-2">
                  {nodeType.templates.map((template) => (
                    <div
                      key={template.id}
                      className="p-3 bg-background border rounded-lg cursor-move hover:shadow-md hover:border-primary/50 transition-all duration-200 hover:scale-102"
                      draggable
                      onDragStart={() => handleDragStart(nodeType, template)}
                      data-testid={`component-${template.id}`}
                    >
                      <div className="flex items-center space-x-2 mb-1">
                        <div className={`w-2 h-2 rounded-full ${
                          nodeType.type === 'source' ? 'bg-blue-500' :
                          nodeType.type === 'transform' ? 'bg-green-500' : 'bg-purple-500'
                        }`}></div>
                        <p className="text-sm font-semibold">{template.name}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        📦 Drag to canvas
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative">
        {/* Canvas Header */}
        <div className="absolute top-0 left-0 right-0 bg-background border-b p-4 z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Workflow className="h-5 w-5 text-primary" />
              <span className="font-medium">Pipeline Canvas</span>
              <Badge variant="outline">{nodes.length} components</Badge>
              <Badge variant="outline">{connections.length} connections</Badge>
              {isConnecting && (
                <Badge variant="destructive">Connecting...</Badge>
              )}
            </div>
            <div className="flex items-center space-x-2">
              <Button variant="outline" size="sm" onClick={handleSave} data-testid="button-save-canvas">
                <Save className="mr-2 h-4 w-4" />
                Save
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => setIsExecutionDialogOpen(true)}
                disabled={!pipeline || nodes.length === 0}
                data-testid="button-run-pipeline"
              >
                <Play className="mr-2 h-4 w-4" />
                Run
              </Button>
            </div>
          </div>
        </div>

        {/* Canvas Area */}
        <div
          ref={canvasRef}
          className="absolute inset-0 top-16 bg-muted/10 overflow-auto"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          data-testid="pipeline-canvas"
          style={{
            backgroundImage: 'radial-gradient(circle, #cbd5e1 1px, transparent 1px)',
            backgroundSize: '20px 20px'
          }}
        >
          {nodes.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center p-8 bg-background/80 rounded-lg border border-dashed border-muted-foreground/30">
                <Workflow className="h-16 w-16 text-primary/60 mx-auto mb-6" />
                <h3 className="text-xl font-semibold text-foreground mb-3">
                  🚀 Build Your Employee Import Pipeline
                </h3>
                <p className="text-muted-foreground max-w-lg mb-6">
                  Drag components from the left panel to create your ETL workflow:
                </p>
                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground max-w-md mx-auto">
                  <div className="flex items-center space-x-2">
                    <Database className="h-4 w-4 text-blue-500" />
                    <span>1. CSV Source</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Filter className="h-4 w-4 text-green-500" />
                    <span>2. Data Validation</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Filter className="h-4 w-4 text-green-500" />
                    <span>3. Deduplication</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Upload className="h-4 w-4 text-purple-500" />
                    <span>4. Golden Records</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative min-w-[2000px] min-h-[2000px]">
              {/* Render nodes */}
              {nodes.map((node) => {
                const IconComponent = getNodeIcon(node.type);
                const colorClass = getNodeColor(node.type);
                
                return (
                  <div
                    key={node.id}
                    className={`absolute p-4 border-2 rounded-lg cursor-move hover:shadow-lg transition-all duration-200 ${colorClass} hover:scale-105`}
                    style={{
                      left: node.position.x,
                      top: node.position.y,
                      minWidth: 150,
                      userSelect: 'none'
                    }}
                    onClick={() => handleNodeClick(node)}
                    onMouseDown={(e) => handleNodeMouseDown(e, node)}
                    data-testid={`node-${node.id}`}
                  >
                    <div className="flex items-center space-x-2 mb-3">
                      <div className="p-2 rounded-md bg-white/50">
                        <IconComponent className="h-5 w-5" />
                      </div>
                      <div className="flex-1">
                        <span className="text-sm font-semibold">{node.label}</span>
                        <div className="text-xs text-muted-foreground capitalize">
                          {node.type} component
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 hover:bg-red-100 hover:text-red-600"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNodeDelete(node.id);
                        }}
                        data-testid={`delete-node-${node.id}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    
                    {/* Connection points */}
                    {node.type !== "source" && (
                      <div 
                        className={`absolute -left-3 top-1/2 transform -translate-y-1/2 w-6 h-6 border-2 border-white rounded-full shadow-md flex items-center justify-center cursor-pointer transition-colors z-10 ${
                          isConnecting && connectionStart?.handle === 'output' 
                            ? 'bg-blue-600 hover:bg-blue-700 ring-2 ring-blue-300' 
                            : 'bg-blue-500 hover:bg-blue-600'
                        }`}
                        onClick={(e) => handleConnectionStart(node.id, 'input', e)}
                        data-testid={`input-${node.id}`}
                        title="Input connection point - Click to connect"
                      >
                        <ArrowRight className="h-3 w-3 text-white transform rotate-180" />
                      </div>
                    )}
                    {node.type !== "destination" && (
                      <div 
                        className={`absolute -right-3 top-1/2 transform -translate-y-1/2 w-6 h-6 border-2 border-white rounded-full shadow-md flex items-center justify-center cursor-pointer transition-colors z-10 ${
                          isConnecting && connectionStart?.handle === 'input'
                            ? 'bg-green-600 hover:bg-green-700 ring-2 ring-green-300'
                            : 'bg-green-500 hover:bg-green-600'
                        }`}
                        onClick={(e) => handleConnectionStart(node.id, 'output', e)}
                        data-testid={`output-${node.id}`}
                        title="Output connection point - Click to connect"
                      >
                        <ArrowRight className="h-3 w-3 text-white" />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Render connections */}
              <svg 
                className="absolute inset-0 pointer-events-none" 
                style={{ 
                  zIndex: 1,
                  width: '100%',
                  height: '100%',
                  top: 0,
                  left: 0
                }}
              >
                {connections.map((connection) => {
                  const sourceNode = nodes.find(n => n.id === connection.source);
                  const targetNode = nodes.find(n => n.id === connection.target);
                  
                  if (!sourceNode || !targetNode) {
                    return null;
                  }
                  
                  // Calculate connection points more accurately
                  const sourceWidth = 150; // Use consistent width
                  const nodeHeight = 80; // Approximate node height
                  
                  const x1 = sourceNode.position.x + sourceWidth; // Start from right edge of source
                  const y1 = sourceNode.position.y + (nodeHeight / 2); // Center of source node
                  const x2 = targetNode.position.x; // End at left edge of target  
                  const y2 = targetNode.position.y + (nodeHeight / 2); // Center of target node
                  
                  // Calculate control points for curved line
                  const controlX1 = x1 + Math.abs(x2 - x1) * 0.5;
                  const controlX2 = x2 - Math.abs(x2 - x1) * 0.5;
                  
                  
                  return (
                    <g key={connection.id}>
                      {/* Main connection line */}
                      <path
                        d={`M ${x1} ${y1} C ${controlX1} ${y1}, ${controlX2} ${y2}, ${x2} ${y2}`}
                        stroke="#10b981"
                        strokeWidth="3"
                        fill="none"
                        markerEnd="url(#arrowhead)"
                        className="opacity-90"
                      />
                      {/* Invisible thicker line for easier clicking */}
                      <path
                        d={`M ${x1} ${y1} C ${controlX1} ${y1}, ${controlX2} ${y2}, ${x2} ${y2}`}
                        stroke="transparent"
                        strokeWidth="12"
                        fill="none"
                        className="pointer-events-auto cursor-pointer"
                        onClick={() => handleConnectionDelete(connection.id)}
                      >
                        <title>Click to delete connection</title>
                      </path>
                    </g>
                  );
                })}
                
                {/* Temporary connection line while dragging */}
                {isConnecting && connectionStart && tempConnection && (
                  <g>
                    {(() => {
                      const sourceNode = nodes.find(n => n.id === connectionStart.nodeId);
                      if (!sourceNode) return null;
                      
                      const startX = connectionStart.handle === 'output' 
                        ? sourceNode.position.x + 150 
                        : sourceNode.position.x;
                      const startY = sourceNode.position.y + 50;
                      
                      const controlX1 = startX + (tempConnection.x - startX) * 0.5;
                      const controlX2 = startX + (tempConnection.x - startX) * 0.5;
                      
                      return (
                        <path
                          d={`M ${startX} ${startY} C ${controlX1} ${startY}, ${controlX2} ${tempConnection.y}, ${tempConnection.x} ${tempConnection.y}`}
                          stroke="#3b82f6"
                          strokeWidth="2"
                          strokeDasharray="5,5"
                          fill="none"
                          opacity="0.7"
                        />
                      );
                    })()}
                  </g>
                )}
                <defs>
                  <marker
                    id="arrowhead"
                    markerWidth="10"
                    markerHeight="7"
                    refX="9"
                    refY="3.5"
                    orient="auto"
                    markerUnits="strokeWidth"
                  >
                    <polygon
                      points="0 0, 10 3.5, 0 7"
                      fill="#10b981"
                    />
                  </marker>
                </defs>
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Node Configuration Dialog */}
      <Dialog open={isConfigDialogOpen} onOpenChange={setIsConfigDialogOpen}>
        <DialogContent className="max-w-2xl" data-testid="dialog-node-config">
          <DialogHeader>
            <DialogTitle>Configure Component</DialogTitle>
            <DialogDescription>
              Set up the configuration for {selectedNode?.label}
            </DialogDescription>
          </DialogHeader>
          {selectedNode && (
            <Tabs defaultValue="general" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="general">General</TabsTrigger>
                <TabsTrigger value="advanced">Advanced</TabsTrigger>
              </TabsList>
              
              <TabsContent value="general" className="space-y-4">
                <div>
                  <Label htmlFor="node-name">Component Name</Label>
                  <Input
                    id="node-name"
                    value={selectedNode.label}
                    onChange={(e) => setSelectedNode({ ...selectedNode, label: e.target.value })}
                    data-testid="input-node-name"
                  />
                </div>

                {selectedNode.type === "source" && (
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="source-type">Source Type</Label>
                      <Select value={selectedNode.config.fileType || selectedNode.config.type}>
                        <SelectTrigger data-testid="select-source-type">
                          <SelectValue placeholder="Select source type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="csv">CSV File</SelectItem>
                          <SelectItem value="json">JSON File</SelectItem>
                          <SelectItem value="xml">XML File</SelectItem>
                          <SelectItem value="api">REST API</SelectItem>
                          <SelectItem value="database">Database</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {selectedNode.config.fileType && (
                      <div>
                        <Label htmlFor="file-path">File Path</Label>
                        <Input
                          id="file-path"
                          placeholder="/path/to/file"
                          data-testid="input-file-path"
                        />
                      </div>
                    )}

                    {selectedNode.config.endpoint && (
                      <div>
                        <Label htmlFor="api-endpoint">API Endpoint</Label>
                        <Input
                          id="api-endpoint"
                          placeholder="https://api.example.com/data"
                          data-testid="input-api-endpoint"
                        />
                      </div>
                    )}
                  </div>
                )}

                {selectedNode.type === "transform" && (
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="transform-type">Transform Type</Label>
                      <Select>
                        <SelectTrigger data-testid="select-transform-type">
                          <SelectValue placeholder="Select transformation" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="filter">Filter Rows</SelectItem>
                          <SelectItem value="map">Map Fields</SelectItem>
                          <SelectItem value="aggregate">Aggregate</SelectItem>
                          <SelectItem value="join">Join Tables</SelectItem>
                          <SelectItem value="validate">Data Validation</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="transform-config">Configuration</Label>
                      <Textarea
                        id="transform-config"
                        placeholder="Enter transformation configuration..."
                        rows={4}
                        data-testid="textarea-transform-config"
                      />
                    </div>
                  </div>
                )}

                {selectedNode.type === "destination" && (
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="destination-type">Destination Type</Label>
                      <Select 
                        value={selectedNode.config.destinationType || "database"}
                        onValueChange={(value) => setSelectedNode({ 
                          ...selectedNode, 
                          config: { ...selectedNode.config, destinationType: value }
                        })}
                      >
                        <SelectTrigger data-testid="select-destination-type">
                          <SelectValue placeholder="Select destination" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="file">File Output</SelectItem>
                          <SelectItem value="database">Database Insert</SelectItem>
                          <SelectItem value="golden-records">Golden Records Entity</SelectItem>
                          <SelectItem value="api">API Endpoint</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="target-entity">Target Entity</Label>
                      <Select 
                        value={selectedNode.config.entityType || selectedNode.config.targetEntity || ""}
                        onValueChange={(value) => setSelectedNode({ 
                          ...selectedNode, 
                          config: { 
                            ...selectedNode.config, 
                            entityType: value, // Backend expects entityType
                            targetEntity: value // Keep for UI compatibility
                          }
                        })}
                      >
                        <SelectTrigger data-testid="select-target-entity">
                          <SelectValue placeholder="Select target entity" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Business Supplier">Business Supplier</SelectItem>
                          <SelectItem value="Individual Customer">Individual Customer</SelectItem>
                          <SelectItem value="Product">Product</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="output-path">Output Path</Label>
                      <Input
                        id="output-path"
                        value={selectedNode.config.outputPath || "/golden-records"}
                        onChange={(e) => setSelectedNode({ 
                          ...selectedNode, 
                          config: { ...selectedNode.config, outputPath: e.target.value }
                        })}
                        placeholder="/path/to/output"
                        data-testid="input-output-path"
                      />
                    </div>
                  </div>
                )}
              </TabsContent>
              
              <TabsContent value="advanced" className="space-y-4">
                <div>
                  <Label htmlFor="error-handling">Error Handling</Label>
                  <Select>
                    <SelectTrigger data-testid="select-error-handling">
                      <SelectValue placeholder="Select error handling strategy" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="stop">Stop on Error</SelectItem>
                      <SelectItem value="skip">Skip Invalid Records</SelectItem>
                      <SelectItem value="log">Log and Continue</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="batch-size">Batch Size</Label>
                  <Input
                    id="batch-size"
                    type="number"
                    placeholder="1000"
                    data-testid="input-batch-size"
                  />
                </div>

                <div>
                  <Label htmlFor="timeout">Timeout (seconds)</Label>
                  <Input
                    id="timeout"
                    type="number"
                    placeholder="300"
                    data-testid="input-timeout"
                  />
                </div>
              </TabsContent>
            </Tabs>
          )}
          
          <div className="flex justify-end space-x-2">
            <Button
              variant="outline"
              onClick={() => setIsConfigDialogOpen(false)}
              data-testid="button-cancel-config"
            >
              Cancel
            </Button>
            <Button
              onClick={() => selectedNode && handleNodeUpdate(selectedNode)}
              data-testid="button-save-config"
            >
              Save Configuration
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pipeline Execution Dialog */}
      <PipelineExecutionDialog
        pipeline={pipeline || null}
        isOpen={isExecutionDialogOpen}
        onClose={() => setIsExecutionDialogOpen(false)}
        onSuccess={(result) => {
          console.log('Pipeline executed successfully:', result);
          // Auto-close dialog and redirect to monitoring
          setIsExecutionDialogOpen(false);
          setTimeout(() => {
            navigate('/monitoring');
          }, 1000); // Give user a moment to see the success message
        }}
      />
    </div>
  );
}

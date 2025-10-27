import { ColumnDef } from "@tanstack/react-table";
import { QualityRule } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Edit, Trash2, Copy, Eye } from "lucide-react";
import { format } from "date-fns";

export const createQualityRulesColumns = ({
  onEdit,
  onDelete,
  onTest,
  onToggleActive,
  onCopyId,
  onViewViolations,
  testingRuleId,
  testResultsByRule,
}: {
  onEdit: (rule: QualityRule) => void;
  onDelete: (ruleId: string) => void;
  onTest: (rule: QualityRule) => void;
  onToggleActive: (ruleId: string, isActive: boolean) => void;
  onCopyId: (ruleId: string) => void;
  onViewViolations: (ruleId: string) => void;
  testingRuleId: string | null;
  testResultsByRule: Record<string, { violations: any[] }>;
}): ColumnDef<QualityRule>[] => [
  {
    accessorKey: "id",
    header: "Rule ID",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <code className="text-xs bg-muted px-2 py-1 rounded" data-testid={`text-rule-id-${row.original.id}`}>
          {row.original.id.slice(0, 8)}...
        </code>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0"
          onClick={() => onCopyId(row.original.id)}
          data-testid={`button-copy-rule-id-${row.original.id}`}
        >
          <Copy className="h-3 w-3" />
        </Button>
      </div>
    ),
  },
  {
    accessorKey: "name",
    header: "Rule Name",
    cell: ({ row }) => (
      <div data-testid={`text-rule-name-${row.original.id}`}>
        <div className="font-medium">{row.original.name}</div>
        {row.original.description && (
          <div className="text-xs text-muted-foreground mt-1">{row.original.description}</div>
        )}
      </div>
    ),
  },
  {
    accessorKey: "ruleConfig.type",
    header: "Rule Type",
    cell: ({ row }) => {
      const type = (row.original.ruleConfig as any)?.type || "Unknown";
      return (
        <Badge variant="outline" className="capitalize" data-testid={`badge-rule-type-${row.original.id}`}>
          {type}
        </Badge>
      );
    },
  },
  {
    accessorKey: "ruleConfig.field",
    header: "Field",
    cell: ({ row }) => {
      const field = (row.original.ruleConfig as any)?.field || "N/A";
      return (
        <span className="font-mono text-sm" data-testid={`text-rule-field-${row.original.id}`}>
          {field}
        </span>
      );
    },
  },
  {
    accessorKey: "isActive",
    header: "Status",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <Switch
          checked={row.original.isActive || false}
          onCheckedChange={(checked) => onToggleActive(row.original.id, checked)}
          data-testid={`switch-active-${row.original.id}`}
        />
        <span className="text-sm" data-testid={`text-status-${row.original.id}`}>
          {row.original.isActive ? "Active" : "Inactive"}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "createdAt",
    header: "Created",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-created-${row.original.id}`}>
        {row.original.createdAt ? format(new Date(row.original.createdAt), "MM/dd/yyyy") : "N/A"}
      </span>
    ),
  },
  {
    accessorKey: "updatedAt",
    header: "Last Updated",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-updated-${row.original.id}`}>
        {row.original.updatedAt ? format(new Date(row.original.updatedAt), "MM/dd/yyyy") : "N/A"}
      </span>
    ),
  },
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <div className="flex items-center space-x-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onTest(row.original)}
          disabled={testingRuleId === row.original.id}
          data-testid={`button-test-rule-${row.original.id}`}
        >
          {testingRuleId === row.original.id ? "Testing..." : "Test Rule"}
        </Button>
        {testResultsByRule[row.original.id]?.violations.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onViewViolations(row.original.id)}
            data-testid={`button-view-violations-${row.original.id}`}
          >
            <Eye className="h-4 w-4 mr-1" />
            ({testResultsByRule[row.original.id]?.violations.length})
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onEdit(row.original)}
          data-testid={`button-edit-rule-${row.original.id}`}
        >
          <Edit className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (confirm(`Are you sure you want to delete "${row.original.name}"?`)) {
              onDelete(row.original.id);
            }
          }}
          className="text-red-600 hover:text-red-700 hover:bg-red-50"
          data-testid={`button-delete-rule-${row.original.id}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    ),
  },
];

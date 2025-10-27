import { ColumnDef } from "@tanstack/react-table";
import { SurvivorshipRule } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Edit, Trash2, Copy } from "lucide-react";
import { format } from "date-fns";

export const createSurvivorshipRulesColumns = ({
  onEdit,
  onDelete,
  onToggleActive,
  onCopyId,
}: {
  onEdit: (rule: SurvivorshipRule) => void;
  onDelete: (ruleId: string) => void;
  onToggleActive: (ruleId: string, isActive: boolean) => void;
  onCopyId: (ruleId: string) => void;
}): ColumnDef<SurvivorshipRule>[] => [
  {
    accessorKey: "id",
    header: "Rule ID",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <code className="text-xs bg-muted px-2 py-1 rounded" data-testid={`text-survivorship-rule-id-${row.original.id}`}>
          {row.original.id.slice(0, 8)}...
        </code>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0"
          onClick={() => onCopyId(row.original.id)}
          data-testid={`button-copy-survivorship-rule-id-${row.original.id}`}
        >
          <Copy className="h-3 w-3" />
        </Button>
      </div>
    ),
  },
  {
    accessorKey: "fieldName",
    header: "Field Name",
    cell: ({ row }) => (
      <span className="font-mono text-sm font-medium" data-testid={`text-field-name-${row.original.id}`}>
        {row.original.fieldName}
      </span>
    ),
  },
  {
    accessorKey: "ruleExpression",
    header: "Strategy",
    cell: ({ row }) => {
      const strategyColors: Record<string, string> = {
        most_complete: "bg-blue-100 text-blue-800",
        most_recent: "bg-green-100 text-green-800",
        highest_value: "bg-purple-100 text-purple-800",
        lowest_value: "bg-orange-100 text-orange-800",
        longest_string: "bg-pink-100 text-pink-800",
        custom: "bg-gray-100 text-gray-800",
      };
      const strategy = row.original.ruleExpression || "custom";
      return (
        <Badge className={strategyColors[strategy] || "bg-gray-100 text-gray-800"} data-testid={`badge-strategy-${row.original.id}`}>
          {strategy.replace(/_/g, " ").toUpperCase()}
        </Badge>
      );
    },
  },
  {
    accessorKey: "ranking",
    header: "Ranking",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <Badge variant="outline" data-testid={`badge-ranking-${row.original.id}`}>
          #{row.original.ranking || "N/A"}
        </Badge>
        <span className="text-xs text-muted-foreground">
          (Lower = Higher Priority)
        </span>
      </div>
    ),
  },
  {
    accessorKey: "isActive",
    header: "Status",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <Switch
          checked={row.original.isActive || false}
          onCheckedChange={(checked) => onToggleActive(row.original.id, checked)}
          data-testid={`switch-active-survivorship-${row.original.id}`}
        />
        <span className="text-sm" data-testid={`text-status-survivorship-${row.original.id}`}>
          {row.original.isActive ? "Active" : "Inactive"}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "createdAt",
    header: "Created",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-created-survivorship-${row.original.id}`}>
        {row.original.createdAt ? format(new Date(row.original.createdAt), "MM/dd/yyyy") : "N/A"}
      </span>
    ),
  },
  {
    accessorKey: "updatedAt",
    header: "Last Updated",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-updated-survivorship-${row.original.id}`}>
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
          variant="ghost"
          size="sm"
          onClick={() => onEdit(row.original)}
          data-testid={`button-edit-survivorship-rule-${row.original.id}`}
        >
          <Edit className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (confirm(`Are you sure you want to delete the survivorship rule for "${row.original.fieldName}"?`)) {
              onDelete(row.original.id);
            }
          }}
          className="text-red-600 hover:text-red-700 hover:bg-red-50"
          data-testid={`button-delete-survivorship-rule-${row.original.id}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    ),
  },
];

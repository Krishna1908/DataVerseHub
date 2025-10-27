import { ColumnDef } from "@tanstack/react-table";
import { MatchRule } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Edit, Trash2, Copy, Play } from "lucide-react";
import { format } from "date-fns";

export const createMatchRulesColumns = ({
  onEdit,
  onDelete,
  onCopyId,
  onTest,
}: {
  onEdit: (rule: MatchRule) => void;
  onDelete: (ruleId: string) => void;
  onCopyId: (ruleId: string) => void;
  onTest?: (rule: MatchRule) => void;
}): ColumnDef<MatchRule>[] => [
  {
    accessorKey: "id",
    header: "Rule ID",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <code className="text-xs bg-muted px-2 py-1 rounded" data-testid={`text-match-rule-id-${row.original.id}`}>
          {row.original.id.slice(0, 8)}...
        </code>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0"
          onClick={() => onCopyId(row.original.id)}
          data-testid={`button-copy-match-rule-id-${row.original.id}`}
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
      <div data-testid={`text-match-rule-name-${row.original.id}`}>
        <div className="font-medium">{row.original.name}</div>
        {row.original.description && (
          <div className="text-xs text-muted-foreground mt-1">{row.original.description}</div>
        )}
      </div>
    ),
  },
  {
    accessorKey: "matchConfig.algorithm",
    header: "Algorithm",
    cell: ({ row }) => {
      const algorithm = (row.original.matchConfig as any)?.algorithm || "Unknown";
      const colors: Record<string, string> = {
        exact: "bg-blue-100 text-blue-800",
        fuzzy: "bg-purple-100 text-purple-800",
        phonetic: "bg-green-100 text-green-800",
      };
      return (
        <Badge className={colors[algorithm] || "bg-gray-100 text-gray-800"} data-testid={`badge-algorithm-${row.original.id}`}>
          {algorithm.toUpperCase()}
        </Badge>
      );
    },
  },
  {
    accessorKey: "threshold",
    header: "Threshold",
    cell: ({ row }) => (
      <div className="flex items-center space-x-2">
        <span className="font-medium" data-testid={`text-threshold-${row.original.id}`}>{row.original.threshold}%</span>
        <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
          <div 
            className="h-full bg-primary" 
            style={{ width: `${row.original.threshold}%` }}
          />
        </div>
      </div>
    ),
  },
  {
    accessorKey: "autoMatchThreshold",
    header: "Auto-Match",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-auto-match-${row.original.id}`}>
        {row.original.autoMatchThreshold}%
      </span>
    ),
  },
  {
    accessorKey: "manualReviewThreshold",
    header: "Manual Review",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-manual-review-${row.original.id}`}>
        {row.original.manualReviewThreshold}%
      </span>
    ),
  },
  {
    accessorKey: "ranking",
    header: "Ranking",
    cell: ({ row }) => (
      <Badge variant="outline" data-testid={`badge-ranking-${row.original.id}`}>
        #{row.original.ranking || "N/A"}
      </Badge>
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
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <div className="flex items-center space-x-1">
        {onTest && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onTest(row.original)}
            data-testid={`button-test-match-rule-${row.original.id}`}
          >
            <Play className="h-3 w-3 mr-1" />
            Test
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onEdit(row.original)}
          data-testid={`button-edit-match-rule-${row.original.id}`}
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
          data-testid={`button-delete-match-rule-${row.original.id}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    ),
  },
];

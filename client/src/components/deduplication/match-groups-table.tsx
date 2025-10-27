import { ColumnDef } from "@tanstack/react-table";
import { MatchGroup } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Eye, Merge, X } from "lucide-react";

interface ExtendedMatchGroup extends MatchGroup {
  entityName?: string;
  recordIds?: string[];
}

export const createMatchGroupsColumns = ({
  onMerge,
  onIgnore,
  onViewDetails,
}: {
  onMerge: (groupId: string) => void;
  onIgnore: (groupId: string) => void;
  onViewDetails: (groupId: string) => void;
}): ColumnDef<ExtendedMatchGroup>[] => [
  {
    accessorKey: "id",
    header: "Match Group ID",
    cell: ({ row }) => (
      <code className="text-xs bg-muted px-2 py-1 rounded" data-testid={`text-match-group-id-${row.original.id}`}>
        {row.original.id.slice(0, 12)}...
      </code>
    ),
  },
  {
    accessorKey: "entityName",
    header: "Entity",
    cell: ({ row }) => (
      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200" data-testid={`badge-entity-${row.original.id}`}>
        {row.original.entityName || "Unknown"}
      </Badge>
    ),
  },
  {
    accessorKey: "confidence",
    header: "Confidence",
    cell: ({ row }) => {
      const confidenceValue = typeof row.original.confidence === 'string' 
        ? parseFloat(row.original.confidence) 
        : row.original.confidence || 0;
      const confidence = Math.round(confidenceValue);
      const getScoreColor = (score: number) => {
        if (score >= 90) return "text-green-600 font-semibold";
        if (score >= 70) return "text-yellow-600 font-semibold";
        return "text-red-600 font-semibold";
      };
      
      return (
        <div className="flex items-center space-x-2">
          <span className={`text-lg ${getScoreColor(confidence)}`} data-testid={`text-confidence-${row.original.id}`}>
            {confidence}%
          </span>
          <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div 
              className={`h-full ${confidence >= 90 ? 'bg-green-500' : confidence >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
              style={{ width: `${confidence}%` }}
            />
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "recordIds",
    header: "Records",
    cell: ({ row }) => (
      <span className="text-sm" data-testid={`text-record-count-${row.original.id}`}>
        {row.original.recordIds?.length || 0} duplicates
      </span>
    ),
  },
  {
    accessorKey: "matchedFields",
    header: "Matched Fields",
    cell: ({ row }) => (
      <div className="flex flex-wrap gap-1">
        {row.original.matchedFields && row.original.matchedFields.length > 0 ? (
          row.original.matchedFields.slice(0, 3).map((field: string, index: number) => (
            <Badge key={index} variant="secondary" className="bg-yellow-100 text-yellow-800 text-xs">
              {field}
            </Badge>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">None</span>
        )}
        {row.original.matchedFields && row.original.matchedFields.length > 3 && (
          <Badge variant="secondary" className="bg-gray-100 text-gray-600 text-xs">
            +{row.original.matchedFields.length - 3} more
          </Badge>
        )}
      </div>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const status = row.original.status || 'pending';
      const statusColors: Record<string, string> = {
        pending: "bg-yellow-100 text-yellow-800",
        flagged: "bg-orange-100 text-orange-800",
        resolved: "bg-green-100 text-green-800",
        merged: "bg-blue-100 text-blue-800",
        ignored: "bg-gray-100 text-gray-800",
      };
      
      return (
        <Badge className={statusColors[status] || "bg-gray-100 text-gray-800"} data-testid={`badge-status-${row.original.id}`}>
          {status.toUpperCase()}
        </Badge>
      );
    },
  },
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <div className="flex items-center space-x-1">
        {(row.original.status === "pending" || row.original.status === "flagged") && (
          <>
            <Button
              variant="default"
              size="sm"
              className="bg-green-600 hover:bg-green-700"
              onClick={() => onMerge(row.original.id)}
              data-testid={`button-merge-${row.original.id}`}
              title="Review and merge records"
            >
              <Merge className="h-4 w-4 mr-1" />
              Merge
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onIgnore(row.original.id)}
              data-testid={`button-ignore-${row.original.id}`}
              title="Mark as not duplicates"
            >
              <X className="h-4 w-4 mr-1" />
              Ignore
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onViewDetails(row.original.id)}
          data-testid={`button-view-details-${row.original.id}`}
        >
          <Eye className="h-4 w-4 mr-1" />
          Details
        </Button>
      </div>
    ),
  },
];

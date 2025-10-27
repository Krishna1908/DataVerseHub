import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { ChevronLeft, CheckCircle, XCircle, AlertTriangle, Eye } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

interface MatchGroup {
  id: string;
  entityType: string;
  confidence: string;
  status: string;
  createdAt: string;
  autoResolved: boolean;
}

interface MatchGroupMember {
  id: string;
  recordId: string;
  matchGroupId: string;
}

interface DataRecord {
  id: string;
  data: any;
  sourceSystem: string | null;
  sourceId: string | null;
  qualityScore: string | null;
  createdAt: string | null;
}

interface MatchGroupWithRecords extends MatchGroup {
  members: MatchGroupMember[];
  records: DataRecord[];
}

export default function DedupReview() {
  const { toast } = useToast();
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [reviewComments, setReviewComments] = useState<string>("");
  const [selectedRecordDetail, setSelectedRecordDetail] = useState<DataRecord | null>(null);

  // Fetch match groups pending review
  const { data: matchGroups, isLoading } = useQuery({
    queryKey: ["/api/match-groups"],
    queryFn: async () => {
      const response = await fetch("/api/match-groups?status=pending_review");
      if (!response.ok) throw new Error("Failed to fetch match groups");
      return response.json() as Promise<MatchGroupWithRecords[]>;
    },
  });

  // Fetch detailed data for selected match group
  const { data: selectedGroupData } = useQuery({
    queryKey: ["/api/match-groups", selectedGroup],
    queryFn: async () => {
      if (!selectedGroup) return null;
      const response = await fetch(`/api/match-groups/${selectedGroup}/details`);
      if (!response.ok) throw new Error("Failed to fetch group details");
      return response.json() as Promise<MatchGroupWithRecords>;
    },
    enabled: !!selectedGroup,
  });

  // Mutation to approve/reject/flag match groups
  const reviewMutation = useMutation({
    mutationFn: async ({ groupId, action, comments }: { groupId: string; action: 'approved' | 'rejected' | 'flagged'; comments: string }) => {
      return apiRequest(`/api/match-groups/${groupId}/review`, "PATCH", {
        status: action,
        reviewComments: comments
      });
    },
    onSuccess: (_, variables) => {
      toast({
        title: "Review Submitted",
        description: `Match group ${variables.action} successfully`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/match-groups"] });
      setSelectedGroup(null);
      setReviewComments("");
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Failed to submit review: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  const handleReview = (action: 'approved' | 'rejected' | 'flagged') => {
    if (!selectedGroup) return;
    reviewMutation.mutate({
      groupId: selectedGroup,
      action,
      comments: reviewComments
    });
  };

  const getConfidenceBadgeColor = (confidence: string) => {
    const conf = parseFloat(confidence);
    if (conf >= 90) return "bg-green-100 text-green-800";
    if (conf >= 80) return "bg-blue-100 text-blue-800";
    if (conf >= 70) return "bg-yellow-100 text-yellow-800";
    return "bg-red-100 text-red-800";
  };

  const renderFieldValue = (value: any): string => {
    if (value === null || value === undefined) return "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="space-y-6 p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/4"></div>
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-16 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6 p-6">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Link href="/deduplication">
              <Button variant="ghost" size="sm" data-testid="button-back">
                <ChevronLeft className="h-4 w-4 mr-1" />
                Back to Deduplication
              </Button>
            </Link>
          </div>
          <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">
            Manual Deduplication Review
          </h1>
          <p className="text-muted-foreground" data-testid="text-page-description">
            Review potential duplicate matches that require manual intervention
          </p>
        </div>

        {/* Content */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Match Groups List */}
          <Card>
            <CardHeader>
              <CardTitle data-testid="text-groups-title">
                Pending Review ({matchGroups?.length || 0})
              </CardTitle>
              <CardDescription>
                Match groups with 70-89% confidence requiring manual review
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <div className="space-y-3">
                  {matchGroups?.map((group) => (
                    <Card
                      key={group.id}
                      className={`cursor-pointer transition-colors ${
                        selectedGroup === group.id ? "border-blue-500 bg-blue-50" : "hover:bg-gray-50"
                      }`}
                      onClick={() => setSelectedGroup(group.id)}
                      data-testid={`card-group-${group.id}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between mb-2">
                          <Badge className={getConfidenceBadgeColor(group.confidence)}>
                            {parseFloat(group.confidence).toFixed(1)}% confidence
                          </Badge>
                          <Badge variant="outline">
                            {group.entityType}
                          </Badge>
                        </div>
                        <div className="space-y-1 text-sm">
                          <p className="font-medium">{group.members?.length || 0} records</p>
                          <p className="text-muted-foreground">
                            Created: {new Date(group.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  {(!matchGroups || matchGroups.length === 0) && (
                    <div className="text-center py-8 text-muted-foreground" data-testid="text-no-groups">
                      No match groups pending review
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Match Group Details */}
          <Card>
            <CardHeader>
              <CardTitle data-testid="text-details-title">
                {selectedGroupData ? "Review Match Group" : "Select a Match Group"}
              </CardTitle>
              <CardDescription>
                Compare records and decide if they should be merged
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedGroupData ? (
                <div className="space-y-6">
                  {/* Confidence Info */}
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-yellow-500" />
                    <span className="font-medium">
                      {parseFloat(selectedGroupData.confidence).toFixed(1)}% confidence match
                    </span>
                  </div>

                  {/* Records Comparison */}
                  <div className="space-y-4">
                    <h3 className="font-semibold">Record Comparison</h3>
                    <div className="space-y-4">
                      {selectedGroupData.records.map((record, index) => (
                        <Card key={record.id} className="border-l-4 border-l-blue-500">
                          <CardContent className="p-4">
                            <div className="flex justify-between items-start mb-3">
                              <div className="space-y-1">
                                <h4 className="font-medium">Record {index + 1}</h4>
                                <code className="text-xs text-muted-foreground">ID: {record.id?.slice(0, 8)}...</code>
                              </div>
                              <div className="flex gap-2">
                                <Badge variant="outline">{record.sourceSystem || "Unknown"}</Badge>
                                {record.qualityScore && (
                                  <Badge variant="secondary">
                                    Quality: {record.qualityScore}
                                  </Badge>
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setSelectedRecordDetail(record)}
                                  data-testid={`button-view-record-${record.id}`}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                            <div className="text-sm text-muted-foreground">
                              {record.data && Object.keys(record.data).length > 0 ? (
                                <span>{Object.keys(record.data).length} fields • Click the eye icon to view all details</span>
                              ) : (
                                <span>No data available</span>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>

                  <Separator />

                  {/* Review Form */}
                  <div className="space-y-4">
                    <h3 className="font-semibold">Review Decision</h3>
                    <Textarea
                      placeholder="Add comments about your decision (optional)"
                      value={reviewComments}
                      onChange={(e) => setReviewComments(e.target.value)}
                      rows={3}
                      data-testid="input-review-comments"
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleReview('approved')}
                        disabled={reviewMutation.isPending}
                        className="flex-1"
                        data-testid="button-approve"
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Approve Merge
                      </Button>
                      <Button
                        onClick={() => handleReview('rejected')}
                        disabled={reviewMutation.isPending}
                        variant="destructive"
                        className="flex-1"
                        data-testid="button-reject"
                      >
                        <XCircle className="h-4 w-4 mr-2" />
                        Reject Match
                      </Button>
                      <Button
                        onClick={() => handleReview('flagged')}
                        disabled={reviewMutation.isPending}
                        variant="outline"
                        className="flex-1"
                        data-testid="button-flag"
                      >
                        <AlertTriangle className="h-4 w-4 mr-2" />
                        Flag for Review
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground" data-testid="text-select-group">
                  Select a match group from the list to review potential duplicates
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Record Detail Dialog */}
      <Dialog open={!!selectedRecordDetail} onOpenChange={() => setSelectedRecordDetail(null)}>
        <DialogContent className="max-w-4xl" data-testid="dialog-record-detail">
          <DialogHeader>
            <DialogTitle>Record Details</DialogTitle>
            <DialogDescription>
              Complete data for this record
            </DialogDescription>
          </DialogHeader>
          {selectedRecordDetail && (
            <div className="space-y-4">
              {/* Record Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium">Record ID</Label>
                  <code className="text-xs bg-muted px-2 py-1 rounded block mt-1">
                    {selectedRecordDetail.id}
                  </code>
                </div>
                <div>
                  <Label className="text-sm font-medium">Source System</Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    {selectedRecordDetail.sourceSystem || 'Unknown'}
                  </p>
                </div>
                {selectedRecordDetail.qualityScore && (
                  <div>
                    <Label className="text-sm font-medium">Quality Score</Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {selectedRecordDetail.qualityScore}
                    </p>
                  </div>
                )}
                {selectedRecordDetail.sourceId && (
                  <div>
                    <Label className="text-sm font-medium">Source ID</Label>
                    <p className="text-sm text-muted-foreground mt-1">
                      {selectedRecordDetail.sourceId}
                    </p>
                  </div>
                )}
              </div>

              {/* Record Data Table */}
              {selectedRecordDetail.data && Object.keys(selectedRecordDetail.data).length > 0 ? (
                <div>
                  <Label className="text-sm font-medium mb-2 block">Record Data</Label>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Field</TableHead>
                        <TableHead>Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Object.entries(selectedRecordDetail.data).map(([key, value]) => (
                        <TableRow key={key}>
                          <TableCell className="font-medium capitalize">{key}</TableCell>
                          <TableCell>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">No data available</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
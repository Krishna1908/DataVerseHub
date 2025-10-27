import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { CheckCircle, XCircle, AlertTriangle, Edit3, Clock, Database } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface SurvivorshipReview {
  id: string;
  matchGroupId: string;
  fieldName: string;
  conflictData: {
    fieldValues: Array<{
      recordId: string;
      value: any;
      sourceSystem?: string;
      qualityScore?: string;
      createdAt?: string;
    }>;
    recordCount: number;
    conflictCount: number;
  };
  algorithmChoice: {
    winningValue: any;
    rule: string;
    losingValues: any[];
  };
  algorithmConfidence: string;
  status: string;
  manualChoice?: any;
  reviewComments?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  createdAt: string;
}

interface SurvivorshipReviewDetails {
  review: SurvivorshipReview;
  matchGroup: any;
  records: any[];
}

export default function SurvivorshipReviewPage() {
  const [selectedReview, setSelectedReview] = useState<string | null>(null);
  const [reviewComments, setReviewComments] = useState("");
  const [manualSelection, setManualSelection] = useState<any>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch survivorship reviews pending review
  const { data: reviews, isLoading } = useQuery({
    queryKey: ["/api/survivorship-reviews"],
    queryFn: async () => {
      const response = await fetch("/api/survivorship-reviews?status=pending_review");
      if (!response.ok) throw new Error("Failed to fetch survivorship reviews");
      return response.json() as Promise<SurvivorshipReview[]>;
    },
  });

  // Fetch detailed review information
  const { data: reviewDetails } = useQuery({
    queryKey: ["/api/survivorship-reviews", selectedReview, "details"],
    queryFn: async () => {
      const response = await fetch(`/api/survivorship-reviews/${selectedReview}/details`);
      if (!response.ok) throw new Error("Failed to fetch review details");
      return response.json() as Promise<SurvivorshipReviewDetails>;
    },
    enabled: !!selectedReview,
  });

  // Mutation to make review decisions
  const reviewMutation = useMutation({
    mutationFn: async ({ reviewId, decision, manualChoice, comments }: { 
      reviewId: string; 
      decision: 'approved' | 'overridden' | 'rejected'; 
      manualChoice?: any;
      comments: string 
    }) => {
      return apiRequest(`/api/survivorship-reviews/${reviewId}/decision`, "PATCH", {
        decision,
        manualChoice,
        reviewComments: comments
      });
    },
    onSuccess: (_, variables) => {
      toast({
        title: "Review Submitted",
        description: `Field decision ${variables.decision} successfully`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/survivorship-reviews"] });
      setSelectedReview(null);
      setReviewComments("");
      setManualSelection(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to submit review",
        variant: "destructive",
      });
    },
  });

  const handleReview = (decision: 'approved' | 'overridden' | 'rejected') => {
    if (!selectedReview) return;
    reviewMutation.mutate({
      reviewId: selectedReview,
      decision,
      manualChoice: decision === 'overridden' ? manualSelection : null,
      comments: reviewComments
    });
  };

  const getConfidenceBadgeColor = (confidence: string) => {
    const conf = parseFloat(confidence) * 100;
    if (conf >= 90) return "bg-green-100 text-green-800";
    if (conf >= 80) return "bg-yellow-100 text-yellow-800";
    return "bg-red-100 text-red-800";
  };

  const getFieldDisplayValue = (value: any) => {
    if (value === null || value === undefined) return "N/A";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100" data-testid="title-survivorship-review">
            Survivorship Review
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Review field-level conflicts requiring manual intervention
          </p>
        </div>
        <Badge variant="outline" className="text-sm" data-testid="badge-pending-count">
          {reviews?.length || 0} Pending Reviews
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Reviews List */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Pending Field Reviews
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-20 bg-gray-100 dark:bg-gray-800 rounded animate-pulse" />
                  ))}
                </div>
              ) : reviews?.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground" data-testid="text-no-reviews">
                  No field conflicts pending review
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews?.map((review) => (
                    <div
                      key={review.id}
                      onClick={() => setSelectedReview(review.id)}
                      className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                        selectedReview === review.id
                          ? "border-blue-500 bg-blue-50 dark:bg-blue-950"
                          : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                      }`}
                      data-testid={`card-review-${review.id}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-sm">{review.fieldName}</span>
                        <Badge 
                          className={`text-xs ${getConfidenceBadgeColor(review.algorithmConfidence)}`}
                          data-testid={`badge-confidence-${review.id}`}
                        >
                          {(parseFloat(review.algorithmConfidence) * 100).toFixed(0)}%
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {review.conflictData.conflictCount} conflicting values
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        Rule: {review.algorithmChoice.rule}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Review Details */}
        <div className="lg:col-span-2">
          {selectedReview && reviewDetails ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Edit3 className="h-5 w-5" />
                  Field Review: {reviewDetails.review.fieldName}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Algorithm Recommendation */}
                <div>
                  <Label className="text-base font-semibold">Algorithm Recommendation</Label>
                  <div className="mt-2 p-4 bg-blue-50 dark:bg-blue-950 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium">Winning Value:</span>
                      <Badge className={getConfidenceBadgeColor(reviewDetails.review.algorithmConfidence)}>
                        {(parseFloat(reviewDetails.review.algorithmConfidence) * 100).toFixed(0)}% Confidence
                      </Badge>
                    </div>
                    <div className="text-lg font-mono bg-white dark:bg-gray-800 p-2 rounded border" data-testid="text-algorithm-choice">
                      {getFieldDisplayValue(reviewDetails.review.algorithmChoice.winningValue)}
                    </div>
                    <div className="text-sm text-muted-foreground mt-2">
                      Rule: {reviewDetails.review.algorithmChoice.rule}
                    </div>
                  </div>
                </div>

                <Separator />

                {/* All Field Values */}
                <div>
                  <Label className="text-base font-semibold">All Field Values</Label>
                  <div className="mt-2 space-y-3">
                    {reviewDetails.review.conflictData.fieldValues.map((fieldValue, index) => {
                      const isAlgorithmChoice = fieldValue.value === reviewDetails.review.algorithmChoice.winningValue;
                      const isManualSelection = manualSelection === fieldValue.value;
                      
                      return (
                        <div
                          key={index}
                          onClick={() => setManualSelection(fieldValue.value)}
                          className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                            isManualSelection
                              ? "border-green-500 bg-green-50 dark:bg-green-950"
                              : isAlgorithmChoice
                              ? "border-blue-500 bg-blue-50 dark:bg-blue-950"
                              : "border-gray-200 dark:border-gray-700 hover:border-gray-300"
                          }`}
                          data-testid={`option-field-value-${index}`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-mono text-lg">
                              {getFieldDisplayValue(fieldValue.value)}
                            </span>
                            <div className="flex gap-2">
                              {isAlgorithmChoice && (
                                <Badge variant="secondary" className="text-xs">
                                  Algorithm Choice
                                </Badge>
                              )}
                              {isManualSelection && (
                                <Badge variant="default" className="text-xs">
                                  Manual Selection
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            <div>Record: {fieldValue.recordId.slice(0, 8)}...</div>
                            {fieldValue.sourceSystem && (
                              <div>Source: {fieldValue.sourceSystem}</div>
                            )}
                            {fieldValue.qualityScore && (
                              <div>Quality: {fieldValue.qualityScore}</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <Separator />

                {/* Review Comments */}
                <div>
                  <Label htmlFor="review-comments" className="text-base font-semibold">
                    Review Comments
                  </Label>
                  <Textarea
                    id="review-comments"
                    placeholder="Add comments about your decision..."
                    value={reviewComments}
                    onChange={(e) => setReviewComments(e.target.value)}
                    rows={3}
                    className="mt-2"
                    data-testid="input-review-comments"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <Button
                    onClick={() => handleReview('approved')}
                    disabled={reviewMutation.isPending}
                    className="flex-1"
                    data-testid="button-approve-algorithm"
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Approve Algorithm Choice
                  </Button>
                  <Button
                    onClick={() => handleReview('overridden')}
                    disabled={reviewMutation.isPending || !manualSelection}
                    variant="outline"
                    className="flex-1"
                    data-testid="button-override-manual"
                  >
                    <Edit3 className="h-4 w-4 mr-2" />
                    Override with Manual Selection
                  </Button>
                  <Button
                    onClick={() => handleReview('rejected')}
                    disabled={reviewMutation.isPending}
                    variant="destructive"
                    className="flex-1"
                    data-testid="button-reject-field"
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Reject Field
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex items-center justify-center py-12">
                <div className="text-center text-muted-foreground" data-testid="text-select-review">
                  <Database className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Select a field review to begin</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
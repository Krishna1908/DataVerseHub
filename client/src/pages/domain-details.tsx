import { useParams, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Plus, Database, ShieldCheck, GitMerge, Layers } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";

export default function DomainDetails() {
  const { id } = useParams();

  const { data: domain, isLoading } = useQuery({
    queryKey: ["/api/domains", id],
    queryFn: () => fetch(`/api/domains/${id}`).then(res => res.json()),
    enabled: !!id
  });

  const { data: entities } = useQuery({
    queryKey: ["/api/entities", "domain", id],
    queryFn: () => fetch(`/api/entities?domainId=${id}`).then(res => res.json()),
    enabled: !!id
  });

  const { data: records } = useQuery({
    queryKey: ["/api/records", "domain", id],
    queryFn: () => fetch(`/api/records?domainId=${id}&limit=10`).then(res => res.json()),
    enabled: !!id
  });

  if (isLoading) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-64" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!domain) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Domain not found
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mt-2">
            The domain you're looking for doesn't exist.
          </p>
          <Link href="/domains">
            <Button className="mt-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Domains
            </Button>
          </Link>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link href="/domains">
              <Button variant="outline" size="sm" data-testid="button-back">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Domains
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100" data-testid="text-domain-name">
                {domain.name}
              </h1>
              <p className="text-gray-600 dark:text-gray-400" data-testid="text-domain-description">
                {domain.description}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Badge variant={domain.isActive ? "default" : "secondary"} data-testid="badge-domain-status">
              {domain.isActive ? "Active" : "Inactive"}
            </Badge>
            <Link href={`/entities?domainId=${domain.id}`}>
              <Button data-testid="button-manage-entities">
                <Plus className="h-4 w-4 mr-2" />
                Manage Entities
              </Button>
            </Link>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card data-testid="card-entities-count">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Entities</CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-entities-count">
                {entities?.length || 0}
              </div>
              <p className="text-xs text-muted-foreground">
                Entity definitions
              </p>
            </CardContent>
          </Card>

          <Card data-testid="card-records-count">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Records</CardTitle>
              <Layers className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-records-count">
                {records?.total || 0}
              </div>
              <p className="text-xs text-muted-foreground">
                Data records
              </p>
            </CardContent>
          </Card>

          <Card data-testid="card-quality-score">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Quality Score</CardTitle>
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-quality-score">
                --
              </div>
              <p className="text-xs text-muted-foreground">
                Data quality average
              </p>
            </CardContent>
          </Card>

          <Card data-testid="card-golden-records">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Golden Records</CardTitle>
              <GitMerge className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="text-golden-count">
                --
              </div>
              <p className="text-xs text-muted-foreground">
                Master records
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Entities List */}
        <Card data-testid="card-entities-list">
          <CardHeader>
            <CardTitle>Entity Definitions</CardTitle>
            <CardDescription>
              Entities configured within this domain
            </CardDescription>
          </CardHeader>
          <CardContent>
            {entities && entities.length > 0 ? (
              <div className="space-y-3">
                {entities.map((entity: any) => (
                  <div key={entity.id} className="flex items-center justify-between p-3 border rounded-lg" data-testid={`row-entity-${entity.id}`}>
                    <div>
                      <h4 className="font-medium" data-testid={`text-entity-name-${entity.id}`}>{entity.name}</h4>
                      <p className="text-sm text-gray-500" data-testid={`text-entity-description-${entity.id}`}>{entity.description}</p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Badge variant="outline" data-testid={`badge-entity-fields-${entity.id}`}>
                        {entity.schema?.properties ? Object.keys(entity.schema.properties).length : 0} fields
                      </Badge>
                      <Link href={`/entities/${entity.id}`}>
                        <Button variant="outline" size="sm" data-testid={`button-view-entity-${entity.id}`}>
                          View
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8" data-testid="empty-entities">
                <Database className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
                  No entities defined
                </h3>
                <p className="text-gray-500 dark:text-gray-400 mb-4">
                  Get started by creating your first entity definition.
                </p>
                <Link href={`/entities?domainId=${domain.id}`}>
                  <Button data-testid="button-create-first-entity">
                    <Plus className="h-4 w-4 mr-2" />
                    Create Entity
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Records */}
        {records && records.records && records.records.length > 0 && (
          <Card data-testid="card-recent-records">
            <CardHeader>
              <CardTitle>Recent Records</CardTitle>
              <CardDescription>
                Latest data records in this domain
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {records.records.slice(0, 5).map((record: any) => (
                  <div key={record.id} className="flex items-center justify-between p-2 border rounded" data-testid={`row-record-${record.id}`}>
                    <div className="flex-1">
                      <p className="text-sm font-medium" data-testid={`text-record-id-${record.id}`}>
                        Record {record.id.substring(0, 8)}...
                      </p>
                      <p className="text-xs text-gray-500" data-testid={`text-record-date-${record.id}`}>
                        {record.createdAt ? new Date(record.createdAt).toLocaleDateString() : 'Unknown date'}
                      </p>
                    </div>
                    {record.isGolden && (
                      <Badge variant="default" className="ml-2" data-testid={`badge-golden-${record.id}`}>
                        Golden
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <Link href={`/records?domainId=${domain.id}`}>
                  <Button variant="outline" size="sm" data-testid="button-view-all-records">
                    View All Records
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
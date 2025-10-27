export interface DashboardMetrics {
  totalRecords: number;
  goldenRecords: number;
  duplicatesFound: number;
  dataQualityScore: number;
  domainMetrics: DomainMetric[];
}

export interface DomainMetric {
  domain: string;
  totalRecords: number;
  goldenRecords: number;
  qualityScore: number;
}

export interface PipelineNode {
  id: string;
  type: 'source' | 'transform' | 'destination';
  label: string;
  config: Record<string, any>;
  position: { x: number; y: number };
}

export interface PipelineConnection {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface QualityRuleConfig {
  type: 'required' | 'format' | 'range' | 'custom';
  field: string;
  parameters: Record<string, any>;
  errorMessage?: string;
}

export interface MatchRuleConfig {
  algorithm: 'exact' | 'fuzzy' | 'phonetic';
  fields: string[];
  weights?: Record<string, number>;
  threshold: number;
  caseSensitive?: boolean;
  ignoreWhitespace?: boolean;
  allowPartialMatches?: boolean;
  minMatchLength?: number;
}

export interface FileUploadResult {
  filename: string;
  size: number;
  recordCount?: number;
  errors?: string[];
}

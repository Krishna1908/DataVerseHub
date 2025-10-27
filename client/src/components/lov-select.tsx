import { useQuery } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import type { LovValue } from "@shared/schema";

interface LovSelectProps {
  lovId: string;
  value?: string;
  onValueChange: (value: string) => void;
  parentValueId?: string;
  label?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export function LovSelect({
  lovId,
  value,
  onValueChange,
  parentValueId,
  label,
  placeholder = "Select a value",
  required = false,
  disabled = false,
  className = "",
  testId,
}: LovSelectProps) {
  const queryUrl = `/api/lovs/${lovId}/values${parentValueId ? `?parentValueId=${parentValueId}` : ''}`;

  const { data: lovValues = [], isLoading, error } = useQuery<LovValue[]>({
    queryKey: [queryUrl],
    enabled: !!lovId,
  });

  const activeValues = lovValues.filter((v) => v.isActive);

  if (error) {
    return (
      <div className="space-y-2">
        {label && <Label>{label}</Label>}
        <div className="text-sm text-red-500">Failed to load values</div>
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <Label>
          {label} {required && <span className="text-red-500">*</span>}
        </Label>
      )}
      <Select
        value={value}
        onValueChange={onValueChange}
        disabled={disabled || isLoading || activeValues.length === 0}
      >
        <SelectTrigger data-testid={testId}>
          <SelectValue placeholder={isLoading ? "Loading..." : placeholder} />
        </SelectTrigger>
        <SelectContent>
          {activeValues.length === 0 && !isLoading && (
            <SelectItem value="__empty__" disabled>
              No values available
            </SelectItem>
          )}
          {activeValues
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
            .map((lovValue) => (
              <SelectItem key={lovValue.id} value={lovValue.value}>
                {lovValue.displayLabel}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

interface CascadingLovSelectProps {
  parentLovId: string;
  childLovId: string;
  parentValue?: string;
  childValue?: string;
  onParentChange: (value: string) => void;
  onChildChange: (value: string) => void;
  parentLabel?: string;
  childLabel?: string;
  parentPlaceholder?: string;
  childPlaceholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function CascadingLovSelect({
  parentLovId,
  childLovId,
  parentValue,
  childValue,
  onParentChange,
  onChildChange,
  parentLabel,
  childLabel,
  parentPlaceholder,
  childPlaceholder,
  required = false,
  disabled = false,
  className = "",
}: CascadingLovSelectProps) {
  const handleParentChange = (value: string) => {
    onParentChange(value);
    onChildChange("");
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <LovSelect
        lovId={parentLovId}
        value={parentValue}
        onValueChange={handleParentChange}
        label={parentLabel}
        placeholder={parentPlaceholder}
        required={required}
        disabled={disabled}
        testId="select-parent-lov-value"
      />
      
      <LovSelect
        lovId={childLovId}
        value={childValue}
        onValueChange={onChildChange}
        parentValueId={parentValue}
        label={childLabel}
        placeholder={childPlaceholder}
        required={required}
        disabled={disabled || !parentValue}
        testId="select-child-lov-value"
      />
    </div>
  );
}

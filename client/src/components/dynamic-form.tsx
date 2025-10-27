import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface JSONSchemaProperty {
  type: string;
  format?: string;
  pattern?: string;
  description?: string;
  maxLength?: number;
  minLength?: number;
  minimum?: number;
  maximum?: number;
  properties?: Record<string, JSONSchemaProperty>;
  enum?: string[];
}

interface JSONSchema {
  type: "object";
  properties: Record<string, JSONSchemaProperty>;
  required?: string[];
}

interface DynamicFormProps {
  schema: JSONSchema;
  initialData?: Record<string, any>;
  onSubmit: (data: Record<string, any>) => void;
  submitLabel?: string;
  isLoading?: boolean;
}

export function DynamicForm({
  schema,
  initialData = {},
  onSubmit,
  submitLabel = "Submit",
  isLoading = false,
}: DynamicFormProps) {
  const [formData, setFormData] = useState<Record<string, any>>(initialData);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setFormData(initialData);
  }, [initialData]);

  const handleChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    const { properties, required = [] } = schema;

    // Check required fields
    for (const field of required) {
      if (!formData[field] || (typeof formData[field] === 'string' && formData[field].trim() === '')) {
        newErrors[field] = `${formatFieldName(field)} is required`;
      }
    }

    // Validate field types and patterns
    for (const [field, property] of Object.entries(properties)) {
      const value = formData[field];
      
      if (!value) continue; // Skip empty non-required fields

      // Email validation
      if (property.format === 'email') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) {
          newErrors[field] = 'Invalid email format';
        }
      }

      // Pattern validation
      if (property.pattern && typeof value === 'string') {
        const regex = new RegExp(property.pattern);
        if (!regex.test(value)) {
          newErrors[field] = property.description || 'Invalid format';
        }
      }

      // Length validation
      if (typeof value === 'string') {
        if (property.minLength && value.length < property.minLength) {
          newErrors[field] = `Minimum ${property.minLength} characters required`;
        }
        if (property.maxLength && value.length > property.maxLength) {
          newErrors[field] = `Maximum ${property.maxLength} characters allowed`;
        }
      }

      // Number validation
      if (property.type === 'number' && typeof value === 'string') {
        const num = parseFloat(value);
        if (isNaN(num)) {
          newErrors[field] = 'Must be a valid number';
        } else {
          if (property.minimum !== undefined && num < property.minimum) {
            newErrors[field] = `Minimum value is ${property.minimum}`;
          }
          if (property.maximum !== undefined && num > property.maximum) {
            newErrors[field] = `Maximum value is ${property.maximum}`;
          }
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      onSubmit(formData);
    }
  };

  const formatFieldName = (field: string): string => {
    // Convert camelCase to Title Case
    return field
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (str) => str.toUpperCase())
      .trim();
  };

  const renderField = (field: string, property: JSONSchemaProperty) => {
    const isRequired = schema.required?.includes(field);
    const value = formData[field] || '';

    // Handle nested objects (like address)
    if (property.type === 'object' && property.properties) {
      return (
        <div key={field} className="space-y-3 p-4 border rounded-lg bg-gray-50 dark:bg-gray-900">
          <Label className="text-base font-semibold">{formatFieldName(field)}</Label>
          <div className="grid grid-cols-1 gap-3">
            {Object.entries(property.properties).map(([subField, subProperty]) => {
              const fullField = `${field}.${subField}`;
              const nestedValue = formData[field]?.[subField] || '';
              return (
                <div key={subField}>
                  <Label htmlFor={fullField}>
                    {formatFieldName(subField)}
                  </Label>
                  <Input
                    id={fullField}
                    value={nestedValue}
                    onChange={(e) => {
                      const newNestedData = { ...(formData[field] ?? {}), [subField]: e.target.value };
                      handleChange(field, newNestedData);
                    }}
                    placeholder={subProperty.description}
                    data-testid={`input-${fullField}`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // Handle enum fields (select dropdown)
    if (property.enum && property.enum.length > 0) {
      return (
        <div key={field} className="space-y-2">
          <Label htmlFor={field}>
            {formatFieldName(field)}
            {isRequired && <span className="text-red-500 ml-1">*</span>}
          </Label>
          <Select
            value={value}
            onValueChange={(val) => handleChange(field, val)}
          >
            <SelectTrigger id={field} data-testid={`select-${field}`}>
              <SelectValue placeholder={`Select ${formatFieldName(field).toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {property.enum.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors[field] && (
            <p className="text-sm text-red-500">{errors[field]}</p>
          )}
        </div>
      );
    }

    // Handle long text fields
    if (property.type === 'string' && property.maxLength && property.maxLength > 200) {
      return (
        <div key={field} className="space-y-2">
          <Label htmlFor={field}>
            {formatFieldName(field)}
            {isRequired && <span className="text-red-500 ml-1">*</span>}
          </Label>
          <Textarea
            id={field}
            value={value}
            onChange={(e) => handleChange(field, e.target.value)}
            placeholder={property.description}
            rows={4}
            data-testid={`textarea-${field}`}
          />
          {errors[field] && (
            <p className="text-sm text-red-500">{errors[field]}</p>
          )}
        </div>
      );
    }

    // Default input field
    const inputType = property.type === 'number' ? 'number' : 
                     property.format === 'email' ? 'email' :
                     property.format === 'date' ? 'date' : 'text';

    return (
      <div key={field} className="space-y-2">
        <Label htmlFor={field}>
          {formatFieldName(field)}
          {isRequired && <span className="text-red-500 ml-1">*</span>}
        </Label>
        <Input
          id={field}
          type={inputType}
          value={value}
          onChange={(e) => handleChange(field, e.target.value)}
          placeholder={property.description}
          data-testid={`input-${field}`}
        />
        {errors[field] && (
          <p className="text-sm text-red-500">{errors[field]}</p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(schema.properties).map(([field, property]) =>
          renderField(field, property)
        )}
      </div>
      <div className="flex justify-end gap-2 pt-4">
        <Button
          type="submit"
          disabled={isLoading}
          data-testid="button-submit-form"
        >
          {isLoading ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}

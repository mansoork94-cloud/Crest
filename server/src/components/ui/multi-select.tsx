'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Check, X, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';

export type OptionType = {
  label: string;
  value: string;
};

interface MultiSelectProps {
  options: OptionType[];
  selected?: string[];
  onChange: (value: string[]) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  badgeClassName?: string;
}

function MultiSelect({
  options,
  selected = [],
  onChange,
  className,
  placeholder,
  disabled = false,
  badgeClassName,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false);

  // Optimistic local state synchronized with incoming prop
  const [internalSelected, setInternalSelected] = React.useState<string[]>(
    Array.isArray(selected) ? selected : []
  );

  React.useEffect(() => {
    setInternalSelected(Array.isArray(selected) ? selected : []);
  }, [selected]);

  const handleUnselect = (item: string) => {
    if (disabled) return;
    const next = internalSelected.filter((i) => i !== item);
    setInternalSelected(next);
    onChange(next);
  };

  const handleToggle = (val: string) => {
    if (disabled) return;
    const isSelected = internalSelected.includes(val);
    const next = isSelected
      ? internalSelected.filter((item) => item !== val)
      : [...internalSelected, val];
    setInternalSelected(next);
    onChange(next);
  };

  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn('w-full justify-between min-h-10 text-left font-normal', internalSelected.length > 0 ? 'h-auto py-1.5' : 'h-10', className)}
          disabled={disabled}
        >
          <div className="flex gap-1 flex-wrap items-center">
            {internalSelected.length > 0 ? (
              internalSelected.map((val) => {
                const option = options.find((o) => o.value === val);
                return (
                  <Badge
                    variant="secondary"
                    key={val}
                    className={cn("mr-1 text-xs py-0.5 px-2 font-medium", badgeClassName)}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUnselect(val);
                    }}
                  >
                    {option?.label || `Unknown (${val ? String(val).substring(0, 5) : ''})`}
                    <X
                      className="ml-1 h-3 w-3 text-muted-foreground hover:text-foreground inline-block cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleUnselect(val);
                      }}
                    />
                  </Badge>
                );
              })
            ) : (
              <span className="text-muted-foreground text-xs">{placeholder || 'Select...'}</span>
            )}
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50 ml-2" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[220px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search ..." />
          <CommandList className="max-h-60 overflow-y-auto">
            <CommandEmpty>No item found.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const isSelected = internalSelected.includes(option.value);
                return (
                  <CommandItem
                    key={option.value}
                    value={option.label ? `${option.label} ${option.value}` : option.value}
                    onSelect={() => {
                      handleToggle(option.value);
                    }}
                    className={cn(
                      'cursor-pointer flex items-center justify-between',
                      isSelected && 'bg-emerald-50 text-[#1d442d] font-medium dark:bg-emerald-950/50 dark:text-emerald-100'
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Check
                        className={cn(
                          'h-4 w-4 text-[#52ab76]',
                          isSelected ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      <span>{option.label}</span>
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export { MultiSelect };

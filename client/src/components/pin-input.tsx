import { useState, useRef, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface PinInputProps {
  length?: number;
  onComplete: (pin: string) => void;
  className?: string;
  disabled?: boolean;
}

export function PinInput({ length = 6, onComplete, className, disabled = false }: PinInputProps) {
  const [values, setValues] = useState<string[]>(new Array(length).fill(''));
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    // Focus first input on mount
    if (inputRefs.current[0] && !disabled) {
      inputRefs.current[0].focus();
    }
  }, [disabled]);

  const handleChange = (index: number, value: string) => {
    if (disabled) return;
    
    // Only allow alphanumeric input
    if (value && !/^[A-Za-z0-9]$/.test(value)) return;

    const newValues = [...values];
    newValues[index] = value.toUpperCase();
    setValues(newValues);

    // Move to next input if value is entered
    if (value && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    // Check if all inputs are filled
    if (newValues.every(val => val !== '')) {
      onComplete(newValues.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    
    // Move to previous input on backspace if current input is empty
    if (e.key === 'Backspace' && !values[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    
    // Move to next input on arrow right
    if (e.key === 'ArrowRight' && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
    
    // Move to previous input on arrow left
    if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (disabled) return;
    
    e.preventDefault();
    const paste = e.clipboardData.getData('text');
    const chars = paste.replace(/[^A-Za-z0-9]/g, '').slice(0, length).toUpperCase();
    
    const newValues = new Array(length).fill('');
    for (let i = 0; i < chars.length; i++) {
      newValues[i] = chars[i];
    }
    
    setValues(newValues);
    
    // Focus the next empty input or the last input if all are filled
    const nextEmptyIndex = newValues.findIndex(val => val === '');
    const focusIndex = nextEmptyIndex === -1 ? length - 1 : nextEmptyIndex;
    inputRefs.current[focusIndex]?.focus();
    
    if (newValues.every(val => val !== '')) {
      onComplete(newValues.join(''));
    }
  };

  return (
    <div className={cn('flex justify-center space-x-2', className)}>
      {values.map((value, index) => (
        <Input
          key={index}
          ref={(el) => (inputRefs.current[index] = el)}
          type="text"
          inputMode="text"
          maxLength={1}
          value={value}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          disabled={disabled}
          className={cn(
            'w-12 h-12 text-center text-xl font-bold border-2',
            'focus:ring-2 focus:ring-primary focus:border-primary',
            disabled && 'opacity-50 cursor-not-allowed'
          )}
          data-testid={`pin-input-${index}`}
        />
      ))}
    </div>
  );
}
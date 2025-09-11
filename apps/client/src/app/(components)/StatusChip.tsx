import { cn } from '../../lib/utils';

interface StatusChipProps {
  status: 'active' | 'paused' | 'failed' | 'success' | 'failure' | 'pending';
  size?: 'sm' | 'md';
  className?: string;
}

export default function StatusChip({ status, size = 'sm', className }: StatusChipProps) {
  const baseClasses = 'px-2 py-1 text-xs font-medium rounded-full inline-flex items-center';
  
  const sizeClasses = {
    sm: 'text-xs px-2 py-1',
    md: 'text-sm px-3 py-1',
  };

  const statusClasses = {
    active: 'bg-green-100 text-green-800',
    paused: 'bg-yellow-100 text-yellow-800',
    failed: 'bg-red-100 text-red-800',
    success: 'bg-green-100 text-green-800',
    failure: 'bg-red-100 text-red-800',
    pending: 'bg-blue-100 text-blue-800',
  };

  const statusIcons = {
    active: '●',
    paused: '⏸',
    failed: '✕',
    success: '✓',
    failure: '✕',
    pending: '○',
  };

  return (
    <span className={cn(baseClasses, sizeClasses[size], statusClasses[status], className)}>
      <span className="mr-1">{statusIcons[status]}</span>
      {status}
    </span>
  );
}
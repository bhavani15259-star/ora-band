export function formatINR(amount: number, showDecimals = false): string {
  const rounded = showDecimals ? amount : Math.round(amount);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rounded);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = isoDate.length === 10 ? new Date(`${isoDate}T12:00:00`) : new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function calcExGstAndTax(grandTotalInclGst: number, gstRate: number) {
  const exGst = Math.round(grandTotalInclGst / (1 + gstRate / 100));
  const tax = grandTotalInclGst - exGst;
  return { exGst, tax };
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | boolean)[][]) {
  const escape = (val: string | number | boolean) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function categoryIconName(category: string): string {
  switch (category) {
    case 'Laptops':
      return 'laptop_mac';
    case 'Audio':
      return 'headphones';
    case 'Wearables':
      return 'watch';
    case 'Smartphones':
      return 'smartphone';
    case 'Cameras':
      return 'photo_camera';
    case 'Accessories':
      return 'cable';
    default:
      return 'inventory_2';
  }
}

export function formatOrderStatus(status: string): string {
  switch (status) {
    case 'pending_approval':
      return 'Pending Approval';
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
    case 'returned':
      return 'Returned';
    default:
      return status;
  }
}

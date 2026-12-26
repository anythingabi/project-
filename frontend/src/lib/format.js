const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 2,
});

export function formatNaira(value) {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? naira.format(amount) : 'NGN 0.00';
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatGpa(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0.00';
  return number.toFixed(2);
}

export function paymentPurposeLabel(purpose) {
  if (purpose === 'wallet_funding') return 'Wallet funding';
  if (purpose === 'school_fee') return 'School fee';
  return purpose || 'Payment';
}

export function humanize(value) {
  const text = String(value || '').replace(/_/g, ' ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

export function downloadCsv(filename, rows) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '');
          return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(',')
    )
    .join('\r\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeError(error) {
  if (!error) return 'Something went wrong.';
  const message = error.message || String(error);
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return 'Could not reach the server. Check your internet connection and configuration.';
  }
  if (/Invalid login credentials/i.test(message)) {
    return 'Incorrect email or password.';
  }
  if (/Email not confirmed/i.test(message)) {
    return 'Please verify your email address first. Check your inbox for the link.';
  }
  if (/User already registered|already been registered/i.test(message)) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (/Database error saving new user/i.test(message)) {
    return 'Could not create the account. Check that your matriculation number is unique and your details are valid.';
  }
  if (/rate limit|Too many/i.test(message)) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return message;
}

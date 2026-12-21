export const CONTROL_PAGES = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'pos', label: 'POS / Billing' },
  { id: 'recent-bills', label: 'Recently billed' },
  { id: 'products', label: 'Products' },
  { id: 'bulk-upload', label: 'Bulk upload' },
  { id: 'categories', label: 'Categories' },
  { id: 'subcategories', label: 'Subcategories' },
  { id: 'barcodes', label: 'Barcodes' },
  { id: 'reports', label: 'Reports' },
  { id: 'team', label: 'Team' },
  { id: 'settings', label: 'Settings' },
  { id: 'audit', label: 'Audit log' },
  { id: 'support', label: 'Support' },
]

export function defaultPages() {
  return Object.fromEntries(CONTROL_PAGES.map((page) => [page.id, true]))
}

export function normalizePages(pages) {
  const next = defaultPages()
  if (!pages || typeof pages !== 'object') return next
  for (const page of CONTROL_PAGES) {
    if (typeof pages[page.id] === 'boolean') next[page.id] = pages[page.id]
  }
  return next
}

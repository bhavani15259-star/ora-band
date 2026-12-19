import {
  ActivityLog,
  Approval,
  CreditNote,
  displayRoleLabel,
  Order,
  Product,
  StockMovement,
  UserProfile,
} from '../types';

export const SYNC_TABS = [
  'Users',
  'Products',
  'Orders',
  'Returns',
  'StockMovements',
  'Approvals',
  'ActivityLog',
] as const;

export type SyncTabName = (typeof SYNC_TABS)[number];

export interface SyncPayload {
  users: UserProfile[];
  products: Product[];
  orders: Order[];
  returns: CreditNote[];
  movements: StockMovement[];
  approvals: Approval[];
  logs: ActivityLog[];
}

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

async function sheetsFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_EXPIRED: Google Sheets session expired or permission revoked. Reconnect Google Sheet.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Sheets API error (${res.status}): ${text.slice(0, 200)}`);
  }
  return res.json();
}

export async function ensureSpreadsheet(
  accessToken: string,
  existingSpreadsheetId?: string
): Promise<string> {
  if (existingSpreadsheetId) {
    try {
      const meta = await sheetsFetch(
        `${SHEETS_BASE}/${existingSpreadsheetId}?fields=spreadsheetId,sheets.properties.title`,
        accessToken
      );
      const existingTitles = new Set<string>(
        (meta.sheets || []).map((s: { properties?: { title?: string } }) => s.properties?.title || '')
      );
      const missingTabs = SYNC_TABS.filter((t) => !existingTitles.has(t));
      if (missingTabs.length > 0) {
        await sheetsFetch(`${SHEETS_BASE}/${existingSpreadsheetId}:batchUpdate`, accessToken, {
          method: 'POST',
          body: JSON.stringify({
            requests: missingTabs.map((title) => ({
              addSheet: { properties: { title } },
            })),
          }),
        });
      }
      return meta.spreadsheetId as string;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('AUTH_EXPIRED')) throw err;
      // Otherwise spreadsheet was deleted/inaccessible — create a fresh one
    }
  }

  const created = await sheetsFetch(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: 'ORA BAND Data' },
      sheets: SYNC_TABS.map((title) => ({ properties: { title } })),
    }),
  });
  return created.spreadsheetId as string;
}

export function buildTabValues(tab: SyncTabName, data: SyncPayload): (string | number | boolean)[][] {
  switch (tab) {
    case 'Users':
      // EXACT required column names & order from A6
      return [
        ['Email', 'Name', 'Role', 'Status', 'Assigned_Region', 'Created_At'],
        ...data.users.map((u) => [
          u.email,
          u.name,
          displayRoleLabel(u.role),
          u.status,
          u.assignedRegion,
          u.createdAt,
        ]),
      ];
    case 'Products':
      return [
        ['ID', 'Name', 'Category', 'Price', 'Cost', 'Stock', 'Status', 'Image_URL', 'Description'],
        ...data.products.map((p) => [
          p.id,
          p.name,
          p.category,
          p.price,
          p.cost,
          p.stock,
          p.status,
          p.imageUrl,
          p.description,
        ]),
      ];
    case 'Orders':
      return [
        ['ID', 'Invoice_No', 'Customer', 'Type', 'Subtotal', 'GST_Included', 'Total', 'Payment_Terms', 'Payment_Status', 'Status', 'Due_Date', 'Created_By', 'Created_At'],
        ...data.orders.map((o) => [
          o.id,
          o.invoiceNo,
          o.customerName || o.customerId,
          o.customerType || '',
          o.subtotal,
          o.gstIncluded,
          o.total,
          o.paymentTerms,
          o.paymentStatus,
          o.status,
          o.dueDate,
          o.createdBy,
          o.createdAt,
        ]),
      ];
    case 'Returns':
      return [
        ['ID', 'Invoice_No', 'Reason', 'Amount', 'Restocked', 'Created_At', 'Processed_By'],
        ...data.returns.map((r) => [
          r.id,
          r.invoiceNo,
          r.reason,
          r.amount,
          r.restocked ? 'Yes' : 'No',
          r.createdAt,
          r.processedBy || '',
        ]),
      ];
    case 'StockMovements':
      return [
        ['ID', 'Product_ID', 'Product_Name', 'Change', 'Reason', 'Requested_By', 'Approved_By', 'Status', 'Created_At'],
        ...data.movements.map((m) => [
          m.id,
          m.productId,
          m.productName || '',
          m.change,
          m.reason,
          m.requestedBy,
          m.approvedBy,
          m.status,
          m.createdAt,
        ]),
      ];
    case 'Approvals':
      return [
        ['ID', 'Type', 'Ref_ID', 'Amount', 'Requested_By', 'Status', 'Decided_By', 'Decided_At', 'Note'],
        ...data.approvals.map((a) => [
          a.id,
          a.type,
          a.refId,
          a.amount,
          a.requestedBy,
          a.status,
          a.decidedBy,
          a.decidedAt,
          a.decisionNote || '',
        ]),
      ];
    case 'ActivityLog':
      return [
        ['ID', 'Who', 'Action', 'Details', 'Created_At'],
        ...data.logs.map((l) => [l.id, l.who, l.action, l.details, l.createdAt]),
      ];
  }
}

export async function syncSingleTab(
  accessToken: string,
  spreadsheetId: string,
  tab: SyncTabName,
  data: SyncPayload
): Promise<void> {
  const values = buildTabValues(tab, data);
  await sheetsFetch(
    `${SHEETS_BASE}/${spreadsheetId}/values/${encodeURIComponent(`${tab}!A1:Z1000`)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );
  await sheetsFetch(
    `${SHEETS_BASE}/${spreadsheetId}/values/${encodeURIComponent(`${tab}!A1`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}

export async function syncAllTabsToSheet(
  accessToken: string,
  spreadsheetId: string,
  data: SyncPayload
): Promise<string> {
  // Batch clear all 7 tabs, then batch update all values
  await sheetsFetch(`${SHEETS_BASE}/${spreadsheetId}/values:batchClear`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ranges: SYNC_TABS.map((t) => `${t}!A1:Z1000`),
    }),
  });
  await sheetsFetch(`${SHEETS_BASE}/${spreadsheetId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: SYNC_TABS.map((tab) => ({
        range: `${tab}!A1`,
        values: buildTabValues(tab, data),
      })),
    }),
  });
  return new Date().toISOString();
}

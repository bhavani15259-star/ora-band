import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ActivityLog,
  Approval,
  CartItem,
  CreditNote,
  Customer,
  DEFAULT_APPROVAL_THRESHOLD,
  DEFAULT_GST_RATE,
  Order,
  OrderLine,
  PreAuthorizedWorker,
  PRIMARY_ADMIN_EMAIL,
  Product,
  ReturnReason,
  ShopSettings,
  StockMovement,
  UserProfile,
  UserRole,
} from '../types';
import { addDaysISO, calcExGstAndTax } from '../utils/format';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function logActivity(who: string, action: string, details: string): Promise<void> {
  const id = makeId('log');
  const entry: ActivityLog = {
    id,
    who: who.slice(0, 200) || 'system',
    action: action.slice(0, 120),
    details: details.slice(0, 800),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'ActivityLog', id), entry);
  } catch (error) {
    console.warn('ActivityLog write skipped:', error);
  }
}

export async function ensureUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
  const emailLower = (fbUser.email || '').trim().toLowerCase();
  const isVerifiedPrimaryAdmin =
    emailLower === PRIMARY_ADMIN_EMAIL && fbUser.emailVerified === true;
  const userRef = doc(db, 'users', fbUser.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
  }

  if (existingSnap.exists()) {
    const profile = existingSnap.data() as UserProfile;
    // Always enforce primary admin lock if verified email matches
    if (isVerifiedPrimaryAdmin && (profile.role !== 'admin' || profile.status !== 'active')) {
      const updated: UserProfile = {
        ...profile,
        role: 'admin',
        status: 'active',
        name: profile.name || fbUser.displayName || 'BHAVANI V',
      };
      try {
        await updateDoc(userRef, {
          role: 'admin',
          status: 'active',
          name: updated.name,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${fbUser.uid}`);
      }
      await logActivity(updated.email, 'sign_in', `Primary admin signed in (${updated.role})`);
      return updated;
    }

    await logActivity(
      profile.email,
      'sign_in',
      `User signed in with role ${profile.role} (status: ${profile.status})`
    );
    return profile;
  }

  // First-time sign-in: determine role
  let role: UserRole = 'client';
  let assignedRegion = '';

  if (isVerifiedPrimaryAdmin) {
    role = 'admin';
    assignedRegion = 'HQ';
  } else if (emailLower) {
    try {
      const preAuthSnap = await getDoc(doc(db, 'preAuthorizedWorkers', emailLower));
      if (preAuthSnap.exists()) {
        const invite = preAuthSnap.data() as PreAuthorizedWorker;
        role = 'worker';
        assignedRegion = invite.assignedRegion || '';
      }
    } catch {
      // If not authorized to read or not found, default strictly to client
      role = 'client';
    }
  }

  const newProfile: UserProfile = {
    uid: fbUser.uid,
    email: emailLower || fbUser.email || '',
    name: fbUser.displayName || (isVerifiedPrimaryAdmin ? 'BHAVANI V' : emailLower.split('@')[0] || 'User'),
    role,
    status: 'active',
    assignedRegion,
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(userRef, newProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${fbUser.uid}`);
  }

  await logActivity(
    newProfile.email,
    'sign_in_first_time',
    `New account created with role ${newProfile.role}${assignedRegion ? ` · region: ${assignedRegion}` : ''}`
  );
  return newProfile;
}

// -----------------------------------------------------------------------------
// Settings
// -----------------------------------------------------------------------------
export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: 'ORA BAND',
  address: '148 Brigade Road, Bengaluru, Karnataka 560001',
  gstRate: DEFAULT_GST_RATE,
  ownerName: 'BHAVANI V',
  ownerEmail: PRIMARY_ADMIN_EMAIL,
  gstin: '29AABCO1234F1Z2',
  approvalThreshold: DEFAULT_APPROVAL_THRESHOLD,
  spreadsheetId: '',
  lastSyncedAt: '',
};

export async function saveShopSettings(settings: ShopSettings, actorEmail: string): Promise<void> {
  const clean: ShopSettings = {
    shopName: settings.shopName.trim().slice(0, 160) || 'ORA BAND',
    address: settings.address.trim().slice(0, 400),
    gstRate: Math.max(0, Math.min(100, Number(settings.gstRate) || 18)),
    ownerName: (settings.ownerName || 'BHAVANI V').trim().slice(0, 160),
    ownerEmail: settings.ownerEmail.trim().slice(0, 200) || PRIMARY_ADMIN_EMAIL,
    gstin: (settings.gstin || '').trim().slice(0, 20),
    approvalThreshold: Math.max(0, Number(settings.approvalThreshold) || DEFAULT_APPROVAL_THRESHOLD),
    spreadsheetId: (settings.spreadsheetId || '').trim().slice(0, 200),
    lastSyncedAt: (settings.lastSyncedAt || '').trim().slice(0, 80),
  };
  try {
    await setDoc(doc(db, 'Settings', 'shop'), clean);
    await logActivity(actorEmail, 'settings_updated', `Updated shop settings (GST ${clean.gstRate}%, threshold ₹${clean.approvalThreshold})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'Settings/shop');
  }
}

// -----------------------------------------------------------------------------
// Users & Pre-Authorized Workers (Admin)
// -----------------------------------------------------------------------------
export async function updateUserAccount(
  target: UserProfile,
  updates: { role?: UserRole; status?: 'active' | 'disabled'; assignedRegion?: string },
  actor: UserProfile
): Promise<void> {
  if (target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
    throw new Error('Primary admin cannot be disabled or demoted.');
  }
  if (target.uid === actor.uid && updates.role && updates.role !== target.role) {
    throw new Error('Nobody can change their own role.');
  }
  const next: UserProfile = {
    ...target,
    role: updates.role ?? target.role,
    status: updates.status ?? target.status,
    assignedRegion: (updates.assignedRegion ?? target.assignedRegion).slice(0, 120),
  };
  try {
    await updateDoc(doc(db, 'users', target.uid), next as unknown as Record<string, unknown>);
    if (updates.role && updates.role !== target.role) {
      await logActivity(
        actor.email,
        'role_change',
        `Changed ${target.email} role from ${target.role} to ${updates.role}`
      );
    }
    if (updates.status && updates.status !== target.status) {
      await logActivity(
        actor.email,
        'user_status_change',
        `Set ${target.email} status to ${updates.status}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function addPreAuthorizedWorker(
  emailRaw: string,
  assignedRegion: string,
  actor: UserProfile
): Promise<PreAuthorizedWorker> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Please enter a valid Gmail address.');
  }
  const record: PreAuthorizedWorker = {
    email,
    role: 'worker',
    assignedRegion: assignedRegion.trim().slice(0, 120),
    addedBy: actor.uid,
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'preAuthorizedWorkers', email), record);
    await logActivity(
      actor.email,
      'pre_add_worker',
      `Pre-authorized ${email} as worker${record.assignedRegion ? ` (${record.assignedRegion})` : ''}`
    );
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `preAuthorizedWorkers/${email}`);
  }
}

export async function removePreAuthorizedWorker(email: string, actor: UserProfile): Promise<void> {
  const lower = email.toLowerCase();
  try {
    await deleteDoc(doc(db, 'preAuthorizedWorkers', lower));
    await logActivity(actor.email, 'remove_worker_invite', `Removed pre-authorized worker invite ${lower}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `preAuthorizedWorkers/${lower}`);
  }
}

// -----------------------------------------------------------------------------
// Products (Admin)
// -----------------------------------------------------------------------------
export async function createProduct(
  input: Omit<Product, 'id'>,
  actor: UserProfile
): Promise<Product> {
  const id = makeId('P');
  const product: Product = {
    id,
    name: input.name.trim().slice(0, 160),
    category: input.category,
    price: Math.max(0, Number(input.price) || 0),
    cost: Math.max(0, Number(input.cost) || 0),
    stock: Math.max(0, Math.floor(Number(input.stock) || 0)),
    imageUrl: input.imageUrl.trim().slice(0, 1000),
    description: input.description.trim().slice(0, 1000),
    status: input.status || 'active',
  };
  try {
    await setDoc(doc(db, 'products', id), product);
    await logActivity(
      actor.email,
      'product_created',
      `Created product ${product.name} (${product.category}, ₹${product.price}, stock ${product.stock})`
    );
    return product;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Atomic Transactions (A3)
// -----------------------------------------------------------------------------
export interface PlaceOrderParams {
  cart: CartItem[];
  customer: Omit<Customer, 'id'>;
  actor: UserProfile;
  gstRate: number;
  approvalThreshold: number;
  existingOrderCount: number;
}

export async function placeOrderTransaction(params: PlaceOrderParams): Promise<{
  order: Order;
  requiresApproval: boolean;
}> {
  const { cart, customer, actor, gstRate, approvalThreshold, existingOrderCount } = params;
  if (cart.length === 0) throw new Error('Cart is empty.');

  const nowIso = new Date().toISOString();
  const orderId = makeId('ORD');
  const customerId = makeId('CUST');
  const prefix = customer.type === 'business' ? 'B2B' : 'RET';
  const invoiceNo = `${prefix}-${1001 + existingOrderCount + Math.floor(Math.random() * 90)}`;
  const termsDays =
    customer.paymentTerms === 'Net 30' ? 30 : customer.paymentTerms === 'Net 15' ? 15 : 0;
  const dueDate = addDaysISO(nowIso, termsDays);

  try {
    return await runTransaction(db, async (tx) => {
      const productSnaps = await Promise.all(
        cart.map((c) => tx.get(doc(db, 'products', c.productId)))
      );

      const lines: OrderLine[] = [];
      let total = 0;

      for (let i = 0; i < cart.length; i++) {
        const snap = productSnaps[i];
        const cartItem = cart[i];
        if (!snap.exists()) {
          throw new Error(`Product no longer exists.`);
        }
        const product = snap.data() as Product;
        if (cartItem.qty < 1) {
          throw new Error(`Invalid quantity for ${product.name}.`);
        }
        if (product.stock < cartItem.qty) {
          throw new Error(`Insufficient stock for ${product.name} (${product.stock} available).`);
        }
        const unitPrice = product.price;
        const unitCost = product.cost;
        total += unitPrice * cartItem.qty;
        lines.push({
          productId: product.id,
          name: product.name,
          category: product.category,
          qty: cartItem.qty,
          unitPrice,
          unitCost,
          returnedQty: 0,
        });
      }

      const { exGst, tax } = calcExGstAndTax(total, gstRate);

      // Strictly respect A8 Firestore rules:
      // Only admin can directly update product stock on orders <= approvalThreshold.
      // Orders > approvalThreshold OR placed by non-admin go through Admin Approval first.
      const requiresApproval = total > approvalThreshold || actor.role !== 'admin';

      const customerDoc: Customer = {
        id: customerId,
        type: customer.type,
        name: customer.name.trim().slice(0, 160),
        email: customer.email.trim().slice(0, 200),
        phone: customer.phone.trim().slice(0, 60),
        businessName: customer.businessName.trim().slice(0, 200),
        gstin: customer.gstin.trim().toUpperCase().slice(0, 20),
        address: customer.address.trim().slice(0, 400),
        paymentTerms: customer.paymentTerms,
        createdBy: actor.uid,
      };
      tx.set(doc(db, 'customers', customerId), customerDoc);

      const order: Order = {
        id: orderId,
        invoiceNo,
        customerId,
        createdBy: actor.uid,
        lines,
        subtotal: exGst,
        gstIncluded: tax,
        total,
        paymentTerms: customer.paymentTerms,
        paymentStatus: customer.type === 'business' && termsDays > 0 ? 'unpaid' : 'paid',
        status: requiresApproval ? 'pending_approval' : 'approved',
        dueDate,
        createdAt: nowIso,
        customerName: customer.type === 'business' ? customer.businessName : customer.name,
        customerEmail: customer.email,
        customerType: customer.type,
        customerGstin: customer.gstin.toUpperCase(),
        customerAddress: customer.address,
        customerPhone: customer.phone,
        requestedByName: actor.name,
      };
      tx.set(doc(db, 'orders', orderId), order);

      if (requiresApproval) {
        const approvalId = makeId('APR');
        const approval: Approval = {
          id: approvalId,
          type: 'order',
          refId: orderId,
          amount: total,
          requestedBy: actor.uid,
          status: 'pending',
          decidedBy: '',
          decidedAt: '',
          summaryTitle: `Draft ${invoiceNo}`,
          summaryDetail: lines.map((l) => `${l.qty} × ${l.name} (₹${l.unitPrice})`).join(' + '),
          requestedByName: actor.name,
          createdAt: nowIso,
        };
        tx.set(doc(db, 'approvals', approvalId), approval);
      } else {
        for (let i = 0; i < cart.length; i++) {
          const snap = productSnaps[i];
          const product = snap.data() as Product;
          const nextStock = product.stock - cart[i].qty;
          tx.update(doc(db, 'products', product.id), { ...product, stock: nextStock });

          const movId = makeId('MOV');
          const movement: StockMovement = {
            id: movId,
            productId: product.id,
            productName: product.name,
            change: -cart[i].qty,
            reason: `Order ${invoiceNo}`,
            requestedBy: actor.uid,
            requestedByName: actor.name,
            approvedBy: actor.uid,
            status: 'approved',
            createdAt: nowIso,
          };
          tx.set(doc(db, 'stockMovements', movId), movement);
        }
      }

      const logId = makeId('log');
      tx.set(doc(db, 'ActivityLog', logId), {
        id: logId,
        who: actor.email,
        action: requiresApproval ? 'order_pending_approval' : 'order_placed',
        details: `${invoiceNo} (${customer.type}) ₹${total}${requiresApproval ? ' — awaiting admin approval' : ' — stock deducted'}`,
        createdAt: nowIso,
      });

      return { order, requiresApproval };
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Insufficient stock') || error.message.includes('no longer exists'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function decideApprovalTransaction(
  approvalId: string,
  decision: 'approved' | 'rejected',
  decisionNote: string,
  actor: UserProfile
): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Only Admin can decide approvals.');
  }
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const aprRef = doc(db, 'approvals', approvalId);
      const aprSnap = await tx.get(aprRef);
      if (!aprSnap.exists()) throw new Error('Approval request not found.');
      const apr = aprSnap.data() as Approval;
      if (apr.status !== 'pending') {
        throw new Error(`This request was already ${apr.status}.`);
      }

      if (apr.type === 'order') {
        const orderRef = doc(db, 'orders', apr.refId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Referenced order not found.');
        const order = orderSnap.data() as Order;

        if (decision === 'approved') {
          const prodSnaps = await Promise.all(
            order.lines.map((line) => tx.get(doc(db, 'products', line.productId)))
          );
          for (let i = 0; i < order.lines.length; i++) {
            const pSnap = prodSnaps[i];
            const line = order.lines[i];
            if (!pSnap.exists()) throw new Error(`Product ${line.name} no longer exists.`);
            const product = pSnap.data() as Product;
            if (product.stock < line.qty) {
              throw new Error(`Insufficient stock for ${product.name} (${product.stock} left, need ${line.qty}).`);
            }
          }
          for (let i = 0; i < order.lines.length; i++) {
            const product = prodSnaps[i].data() as Product;
            const line = order.lines[i];
            tx.update(doc(db, 'products', product.id), {
              ...product,
              stock: product.stock - line.qty,
            });
            const movId = makeId('MOV');
            tx.set(doc(db, 'stockMovements', movId), {
              id: movId,
              productId: product.id,
              productName: product.name,
              change: -line.qty,
              reason: `Order ${order.invoiceNo} (approved)`,
              requestedBy: order.createdBy,
              requestedByName: order.requestedByName || '',
              approvedBy: actor.uid,
              status: 'approved',
              createdAt: nowIso,
            });
          }
        }

        tx.update(orderRef, {
          ...order,
          status: decision === 'approved' ? 'approved' : 'rejected',
          decisionNote: decisionNote.trim().slice(0, 300),
        });
      } else {
        // Stock addition approval
        const movRef = doc(db, 'stockMovements', apr.refId);
        const movSnap = await tx.get(movRef);
        if (!movSnap.exists()) throw new Error('Referenced stock movement not found.');
        const mov = movSnap.data() as StockMovement;

        if (decision === 'approved') {
          const prodRef = doc(db, 'products', mov.productId);
          const prodSnap = await tx.get(prodRef);
          if (!prodSnap.exists()) throw new Error('Referenced product not found.');
          const product = prodSnap.data() as Product;
          tx.update(prodRef, { ...product, stock: product.stock + mov.change });
        }

        tx.update(movRef, {
          ...mov,
          status: decision,
          approvedBy: actor.uid,
        });
      }

      tx.update(aprRef, {
        ...apr,
        status: decision,
        decidedBy: actor.uid,
        decidedAt: nowIso,
        decisionNote: decisionNote.trim().slice(0, 300),
      });

      const logId = makeId('log');
      tx.set(doc(db, 'ActivityLog', logId), {
        id: logId,
        who: actor.email,
        action: `approval_${decision}`,
        details: `${apr.type.toUpperCase()} ${apr.summaryTitle || apr.refId} (₹${apr.amount}) ${decision}${decisionNote ? ` — ${decisionNote}` : ''}`,
        createdAt: nowIso,
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `approvals/${approvalId}`);
  }
}

export async function processReturnTransaction(params: {
  orderId: string;
  productId: string;
  qty: number;
  reason: ReturnReason;
  restockSellable: boolean;
  actor: UserProfile;
}): Promise<CreditNote> {
  const { orderId, productId, qty, reason, restockSellable, actor } = params;
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      const order = orderSnap.data() as Order;

      const lineIndex = order.lines.findIndex((l) => l.productId === productId);
      if (lineIndex === -1) throw new Error('Item not found on this order.');
      const line = order.lines[lineIndex];
      const alreadyReturned = line.returnedQty || 0;
      const maxReturnable = line.qty - alreadyReturned;
      if (qty < 1 || qty > maxReturnable) {
        throw new Error(`Return qty must be between 1 and ${maxReturnable}.`);
      }

      const prodRef = doc(db, 'products', productId);
      const prodSnap = restockSellable ? await tx.get(prodRef) : null;

      const creditAmount = qty * line.unitPrice;
      const creditNoteId = `CN-${Date.now().toString().slice(-6)}`;
      const creditNote: CreditNote = {
        id: creditNoteId,
        invoiceNo: order.invoiceNo,
        orderId: order.id,
        lines: [
          {
            productId: line.productId,
            name: line.name,
            qty,
            unitPrice: line.unitPrice,
            amount: creditAmount,
          },
        ],
        reason,
        amount: creditAmount,
        restocked: restockSellable,
        createdAt: nowIso,
        processedBy: actor.uid,
      };
      tx.set(doc(db, 'creditNotes', creditNoteId), creditNote);

      const updatedLines = order.lines.map((l, idx) =>
        idx === lineIndex ? { ...l, returnedQty: alreadyReturned + qty } : l
      );
      const allReturned = updatedLines.every((l) => (l.returnedQty || 0) >= l.qty);

      tx.update(orderRef, {
        ...order,
        lines: updatedLines,
        status: allReturned ? 'returned' : order.status,
      });

      if (restockSellable && prodSnap && prodSnap.exists()) {
        const product = prodSnap.data() as Product;
        tx.update(prodRef, { ...product, stock: product.stock + qty });
        const movId = makeId('MOV');
        tx.set(doc(db, 'stockMovements', movId), {
          id: movId,
          productId: product.id,
          productName: product.name,
          change: qty,
          reason: `Return ${creditNoteId} (${reason})`,
          requestedBy: actor.uid,
          requestedByName: actor.name,
          approvedBy: actor.uid,
          status: 'approved',
          createdAt: nowIso,
        });
      }

      const logId = makeId('log');
      tx.set(doc(db, 'ActivityLog', logId), {
        id: logId,
        who: actor.email,
        action: 'return_processed',
        details: `${creditNoteId} on ${order.invoiceNo}: ${qty} × ${line.name} (₹${creditAmount}, restocked: ${restockSellable})`,
        createdAt: nowIso,
      });

      return creditNote;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'creditNotes');
  }
}

export async function restockProductTransaction(params: {
  productId: string;
  qtyToAdd: number;
  reason: string;
  actor: UserProfile;
  approvalThreshold: number;
}): Promise<{ requiresApproval: boolean; costValue: number }> {
  const { productId, qtyToAdd, reason, actor, approvalThreshold } = params;
  const nowIso = new Date().toISOString();
  if (qtyToAdd < 1) throw new Error('Quantity to add must be at least 1.');

  try {
    return await runTransaction(db, async (tx) => {
      const prodRef = doc(db, 'products', productId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) throw new Error('Product not found.');
      const product = prodSnap.data() as Product;

      const costValue = qtyToAdd * product.cost;
      const requiresApproval = costValue > approvalThreshold || actor.role !== 'admin';

      const movId = makeId('MOV');
      const movement: StockMovement = {
        id: movId,
        productId: product.id,
        productName: product.name,
        change: qtyToAdd,
        reason: reason.trim().slice(0, 300) || 'Supplier delivery',
        requestedBy: actor.uid,
        requestedByName: actor.name,
        approvedBy: requiresApproval ? '' : actor.uid,
        status: requiresApproval ? 'pending' : 'approved',
        createdAt: nowIso,
      };
      tx.set(doc(db, 'stockMovements', movId), movement);

      if (requiresApproval) {
        const aprId = makeId('APR');
        const approval: Approval = {
          id: aprId,
          type: 'stock',
          refId: movId,
          amount: costValue,
          requestedBy: actor.uid,
          requestedByName: actor.name,
          status: 'pending',
          decidedBy: '',
          decidedAt: '',
          summaryTitle: product.name,
          summaryDetail: `Stock: ${product.stock} → ${product.stock + qtyToAdd} (+${qtyToAdd} units @ ₹${product.cost}) · Reason: ${reason}`,
          createdAt: nowIso,
        };
        tx.set(doc(db, 'approvals', aprId), approval);
      } else {
        tx.update(prodRef, { ...product, stock: product.stock + qtyToAdd });
      }

      const logId = makeId('log');
      tx.set(doc(db, 'ActivityLog', logId), {
        id: logId,
        who: actor.email,
        action: requiresApproval ? 'stock_request_submitted' : 'stock_updated',
        details: `${product.name}: +${qtyToAdd} units (cost ₹${costValue})${requiresApproval ? ' — pending admin approval' : ''}`,
        createdAt: nowIso,
      });

      return { requiresApproval, costValue };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'stockMovements');
  }
}

export async function markOrderPaid(order: Order, actor: UserProfile): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', order.id), { ...order, paymentStatus: 'paid' });
    await logActivity(actor.email, 'order_paid', `Marked ${order.invoiceNo} as paid`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// -----------------------------------------------------------------------------
// Idempotent Seed Loader (A3 exact products, customers, and sample orders)
// -----------------------------------------------------------------------------
const SEED_PRODUCTS: Product[] = [
  {
    id: 'P1',
    name: 'ProBook Ultra 15',
    category: 'Laptops',
    price: 74999,
    cost: 62000,
    stock: 14,
    imageUrl: '',
    description: '15-inch performance laptop with 16GB RAM and 512GB NVMe SSD for retail and enterprise teams.',
    status: 'active',
  },
  {
    id: 'P2',
    name: 'SonicMax ANC Headphones',
    category: 'Audio',
    price: 12499,
    cost: 8200,
    stock: 6,
    imageUrl: '',
    description: 'Wireless active noise cancellation headphones with crisp studio drivers and 36-hour battery.',
    status: 'active',
  },
  {
    id: 'P3',
    name: 'ChronoFit Series 9',
    category: 'Wearables',
    price: 18999,
    cost: 13500,
    stock: 22,
    imageUrl: 'https://lh3.googleusercontent.com/aida/ALJJyrBbff_v_ggjA21qgLFJ5fZtBpm2RRS3QBONhIvcpqVL0pnBaeSeVwMBWUa7uSHmrSfn2KJpRT5qkLhWtU9A3LfoeM84dk5EMmtcJC1K5Ec8ZWUF1L5x5a_Pe6v9TLjgTdCAkx_LVzkMcpiEsvOu5jOQaGtXsqT2_GR2zjg6H9PJx_VMWD_dBkz_JPxYoXa8QA5KyM8Tz8XB-kI7NdVeHYfO3c7SIp-a3uphAB3Q6WRN3NFW3Qvb',
    description: 'Thin waterproof connected wearable band for all-day tracking, comfort, and smart notifications.',
    status: 'active',
  },
  {
    id: 'P4',
    name: 'PixelNova 5G',
    category: 'Smartphones',
    price: 54999,
    cost: 46000,
    stock: 8,
    imageUrl: '',
    description: 'Flagship 5G OLED smartphone with triple lens array and enterprise fleet support.',
    status: 'active',
  },
  {
    id: 'P5',
    name: 'OptiShot Mirrorless',
    category: 'Cameras',
    price: 62500,
    cost: 52000,
    stock: 4,
    imageUrl: '',
    description: 'Compact mirrorless camera with 4K video capture, dual card slots, and weather sealing.',
    status: 'active',
  },
  {
    id: 'P6',
    name: 'TactilePro RGB Keyboard',
    category: 'Accessories',
    price: 4999,
    cost: 3100,
    stock: 30,
    imageUrl: '',
    description: 'Mechanical USB-C/Bluetooth keyboard with hot-swappable tactile switches and aluminum frame.',
    status: 'active',
  },
];

export async function seedSampleDataIdempotent(actor: UserProfile): Promise<{ seeded: boolean; message: string }> {
  if (actor.role !== 'admin') {
    throw new Error('Only Admin can run the seed loader.');
  }
  const existingProducts = await getDocs(query(collection(db, 'products'), limit(1)));
  if (!existingProducts.empty) {
    return { seeded: false, message: 'Sample data already exists (Products collection is not empty).' };
  }

  const now = new Date();
  const iso = (daysAgo: number) => {
    const d = new Date(now.getTime() - daysAgo * 86400000);
    return d.toISOString();
  };

  const customers: Customer[] = [
    {
      id: 'C1',
      type: 'retail',
      name: 'Ananya Sharma',
      email: 'ananya.sharma@example.com',
      phone: '+91 98801 44512',
      businessName: '',
      gstin: '',
      address: '18 Koramangala 4th Block, Bengaluru 560034',
      paymentTerms: 'Due on receipt',
      createdBy: actor.uid,
    },
    {
      id: 'C2',
      type: 'retail',
      name: 'Arjun Kulkarni',
      email: 'arjun.k@example.com',
      phone: '+91 98451 67210',
      businessName: '',
      gstin: '',
      address: '12 Jayanagar 3rd Block, Bengaluru 560011',
      paymentTerms: 'Due on receipt',
      createdBy: actor.uid,
    },
    {
      id: 'C3',
      type: 'business',
      name: 'Rohan Mehta',
      email: 'procurement@apextech.example.com',
      phone: '+91 98450 11223',
      businessName: 'Apex Tech Solutions Pvt Ltd',
      gstin: '27SAMPLE0001A1Z5',
      address: '42 MG Road, Indiranagar, Bengaluru 560038',
      paymentTerms: 'Net 15',
      createdBy: actor.uid,
    },
    {
      id: 'C4',
      type: 'business',
      name: 'Siddharth Nair',
      email: 'accounts@kaverimedia.example.com',
      phone: '+91 99002 33418',
      businessName: 'Kaveri Media Works',
      gstin: '29SAMPLE0002B1Z9',
      address: '7 Lavelle Road, Bengaluru 560001',
      paymentTerms: 'Net 30',
      createdBy: actor.uid,
    },
  ];

  const o1Total = 149998; // 2x ProBook Ultra 15
  const o1Calc = calcExGstAndTax(o1Total, DEFAULT_GST_RATE);
  const o2Total = 62500; // 1x OptiShot Mirrorless (pending approval)
  const o2Calc = calcExGstAndTax(o2Total, DEFAULT_GST_RATE);
  const o3Total = 12499; // 1x SonicMax ANC Headphones (returned)
  const o3Calc = calcExGstAndTax(o3Total, DEFAULT_GST_RATE);

  const orders: Order[] = [
    {
      id: 'ORD-SEED-1',
      invoiceNo: 'B2B-1001',
      customerId: 'C3',
      createdBy: actor.uid,
      lines: [
        {
          productId: 'P1',
          name: 'ProBook Ultra 15',
          category: 'Laptops',
          qty: 2,
          returnedQty: 0,
          unitPrice: 74999,
          unitCost: 62000,
        },
      ],
      subtotal: o1Calc.exGst,
      gstIncluded: o1Calc.tax,
      total: o1Total,
      paymentTerms: 'Net 15',
      paymentStatus: 'paid',
      status: 'approved',
      dueDate: addDaysISO(iso(2), 15),
      createdAt: iso(2),
      customerName: 'Apex Tech Solutions Pvt Ltd',
      customerEmail: 'procurement@apextech.example.com',
      customerType: 'business',
      customerGstin: '27SAMPLE0001A1Z5',
      customerAddress: '42 MG Road, Indiranagar, Bengaluru 560038',
      customerPhone: '+91 98450 11223',
      requestedByName: actor.name,
    },
    {
      id: 'ORD-SEED-2',
      invoiceNo: 'B2B-1002',
      customerId: 'C4',
      createdBy: actor.uid,
      lines: [
        {
          productId: 'P5',
          name: 'OptiShot Mirrorless',
          category: 'Cameras',
          qty: 1,
          returnedQty: 0,
          unitPrice: 62500,
          unitCost: 52000,
        },
      ],
      subtotal: o2Calc.exGst,
      gstIncluded: o2Calc.tax,
      total: o2Total,
      paymentTerms: 'Net 30',
      paymentStatus: 'unpaid',
      status: 'pending_approval',
      dueDate: addDaysISO(iso(0), 30),
      createdAt: iso(0),
      customerName: 'Kaveri Media Works',
      customerEmail: 'accounts@kaverimedia.example.com',
      customerType: 'business',
      customerGstin: '29SAMPLE0002B1Z9',
      customerAddress: '7 Lavelle Road, Bengaluru 560001',
      customerPhone: '+91 99002 33418',
      requestedByName: actor.name,
    },
    {
      id: 'ORD-SEED-3',
      invoiceNo: 'RET-1001',
      customerId: 'C1',
      createdBy: actor.uid,
      lines: [
        {
          productId: 'P2',
          name: 'SonicMax ANC Headphones',
          category: 'Audio',
          qty: 1,
          returnedQty: 1,
          unitPrice: 12499,
          unitCost: 8200,
        },
      ],
      subtotal: o3Calc.exGst,
      gstIncluded: o3Calc.tax,
      total: o3Total,
      paymentTerms: 'Due on receipt',
      paymentStatus: 'unpaid',
      status: 'returned',
      dueDate: iso(5).slice(0, 10),
      createdAt: iso(5),
      customerName: 'Ananya Sharma',
      customerEmail: 'ananya.sharma@example.com',
      customerType: 'retail',
      customerGstin: '',
      customerAddress: '18 Koramangala 4th Block, Bengaluru 560034',
      customerPhone: '+91 98801 44512',
      requestedByName: actor.name,
    },
  ];

  const batch = writeBatch(db);
  for (const p of SEED_PRODUCTS) batch.set(doc(db, 'products', p.id), p);
  for (const c of customers) batch.set(doc(db, 'customers', c.id), c);
  for (const o of orders) batch.set(doc(db, 'orders', o.id), o);

  batch.set(doc(db, 'creditNotes', 'CN-SEED-1'), {
    id: 'CN-SEED-1',
    invoiceNo: 'RET-1001',
    orderId: 'ORD-SEED-3',
    lines: [
      {
        productId: 'P2',
        name: 'SonicMax ANC Headphones',
        qty: 1,
        unitPrice: 12499,
        amount: 12499,
      },
    ],
    reason: 'Defective hardware',
    amount: 12499,
    restocked: false,
    createdAt: iso(4),
    processedBy: actor.uid,
  } as CreditNote);

  batch.set(doc(db, 'approvals', 'APR-SEED-1'), {
    id: 'APR-SEED-1',
    type: 'order',
    refId: 'ORD-SEED-2',
    amount: o2Total,
    requestedBy: actor.uid,
    requestedByName: actor.name,
    status: 'pending',
    decidedBy: '',
    decidedAt: '',
    summaryTitle: 'Draft B2B-1002',
    summaryDetail: '1 × OptiShot Mirrorless (₹62,500) · Kaveri Media Works',
    createdAt: iso(0),
  } as Approval);

  batch.set(doc(db, 'stockMovements', 'MOV-SEED-1'), {
    id: 'MOV-SEED-1',
    productId: 'P1',
    productName: 'ProBook Ultra 15',
    change: -2,
    reason: 'Order B2B-1001',
    requestedBy: actor.uid,
    requestedByName: actor.name,
    approvedBy: actor.uid,
    status: 'approved',
    createdAt: iso(2),
  } as StockMovement);

  batch.set(doc(db, 'Settings', 'shop'), {
    ...DEFAULT_SETTINGS,
    ownerEmail: actor.email || PRIMARY_ADMIN_EMAIL,
  });

  const logId = makeId('log');
  batch.set(doc(db, 'ActivityLog', logId), {
    id: logId,
    who: actor.email,
    action: 'seed_data',
    details: 'Seeded 6 products, 4 customers, 3 sample orders, 1 credit note, and 1 pending approval.',
    createdAt: iso(0),
  });

  try {
    await batch.commit();
    return { seeded: true, message: 'Sample catalog, customers, and orders seeded successfully.' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed');
  }
}

export async function fetchAllCollectionsForSync() {
  const [users, products, orders, returns, movements, approvals, logs] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(200))),
    getDocs(query(collection(db, 'products'), limit(200))),
    getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200))),
    getDocs(query(collection(db, 'creditNotes'), orderBy('createdAt', 'desc'), limit(200))),
    getDocs(query(collection(db, 'stockMovements'), orderBy('createdAt', 'desc'), limit(200))),
    getDocs(query(collection(db, 'approvals'), limit(200))),
    getDocs(query(collection(db, 'ActivityLog'), orderBy('createdAt', 'desc'), limit(200))),
  ]);

  return {
    users: users.docs.map((d) => d.data() as UserProfile),
    products: products.docs.map((d) => d.data() as Product),
    orders: orders.docs.map((d) => d.data() as Order),
    returns: returns.docs.map((d) => d.data() as CreditNote),
    movements: movements.docs.map((d) => d.data() as StockMovement),
    approvals: approvals.docs.map((d) => d.data() as Approval),
    logs: logs.docs.map((d) => d.data() as ActivityLog),
  };
}

export async function fetchCustomersForUser(actor: UserProfile): Promise<Customer[]> {
  try {
    const q =
      actor.role === 'admin'
        ? query(collection(db, 'customers'), limit(100))
        : query(collection(db, 'customers'), where('createdBy', '==', actor.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Customer);
  } catch {
    return [];
  }
}

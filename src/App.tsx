import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ActivityLog,
  Approval,
  CartItem,
  CreditNote,
  Customer,
  DateRangeFilter,
  Order,
  PreAuthorizedWorker,
  Product,
  ProductCategory,
  ReturnReason,
  ShopSettings,
  StockMovement,
  UserProfile,
} from './types';
import {
  auth,
  clearWorkspaceAccessToken,
  connectGoogleSheetsOAuth,
  db,
  getWorkspaceAccessToken,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutApp,
  testFirestoreConnection,
} from './lib/firebase';
import {
  DEFAULT_SETTINGS,
  ensureUserProfile,
  fetchAllCollectionsForSync,
  markOrderPaid,
  placeOrderTransaction,
  processReturnTransaction,
  saveShopSettings,
  seedSampleDataIdempotent,
} from './lib/firestoreService';
import { ensureSpreadsheet, syncAllTabsToSheet } from './lib/sheetsSync';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { AppShell } from './components/AppShell';
import { InstallAppModal, ShareAppModal } from './components/GlobalOverlays';
import { LoginScreen } from './screens/LoginScreen';
import { DisabledAccountScreen } from './screens/DisabledAccountScreen';
import { HomeScreen } from './screens/HomeScreen';
import { CatalogScreen } from './screens/CatalogScreen';
import { OrdersScreen } from './screens/OrdersScreen';
import { InvoiceScreen } from './screens/InvoiceScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { KpiScreen } from './screens/KpiScreen';
import { RestockScreen } from './screens/RestockScreen';
import { UsersScreen } from './screens/UsersScreen';
import { ApprovalsScreen } from './screens/ApprovalsScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function InvoiceRouteWrapper({
  orders,
  settings,
  appUrl,
  onBack,
}: {
  orders: Order[];
  settings: ShopSettings;
  appUrl: string;
  onBack: () => void;
}) {
  const { orderId } = useParams<{ orderId: string }>();
  const order = orders.find((o) => o.id === orderId) || null;
  return <InvoiceScreen order={order} settings={settings} appUrl={appUrl} onBack={onBack} />;
}

function OraBandApp() {
  const navigate = useNavigate();
  const location = useLocation();
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  // Global overlays
  const [shareOpen, setShareOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  // Firestore collections
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [preAuthorizedWorkers, setPreAuthorizedWorkers] = useState<PreAuthorizedWorker[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);

  // UI navigation & cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [catalogJump, setCatalogJump] = useState<{
    search?: string;
    category?: ProductCategory | 'All';
    productId?: string;
  }>({});
  const [restockProductId, setRestockProductId] = useState<string | undefined>(undefined);
  const [dateRange, setDateRange] = useState<DateRangeFilter>('30d');
  const [isSeeding, setIsSeeding] = useState(false);

  // Google Sheets sync state (access token held in memory ONLY)
  const [sheetsConnected, setSheetsConnected] = useState(false);
  const [sheetsSyncing, setSheetsSyncing] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const initialDataLoadedRef = useRef(false);

  const appUrl = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
  const showInstallButton = !isInstalled;

  // Test Firestore connectivity once on boot
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        clearWorkspaceAccessToken();
        setSheetsConnected(false);
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await ensureUserProfile(fbUser);
        setCurrentUser(profile);
        setAuthError(null);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load user profile.');
        setCurrentUser(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Real-time role-scoped Firestore subscriptions (strictly aligned with firestore.rules)
  useEffect(() => {
    if (!currentUser || currentUser.status === 'disabled') {
      setProducts([]);
      setOrders([]);
      setCreditNotes([]);
      setMovements([]);
      setApprovals([]);
      setUsers([]);
      setPreAuthorizedWorkers([]);
      setActivityLogs([]);
      initialDataLoadedRef.current = false;
      return;
    }

    const unsubs: (() => void)[] = [];
    const { uid, role } = currentUser;

    // 1. Settings (all signed-in active users can read)
    unsubs.push(
      onSnapshot(
        doc(db, 'Settings', 'shop'),
        (snap) => {
          if (snap.exists()) {
            setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as ShopSettings) });
          }
        },
        (err) => {
          console.warn('Settings listener warning:', err.message);
        }
      )
    );

    // 2. Products: admin gets all, worker/client MUST filter status == 'active'
    const prodQ =
      role === 'admin'
        ? query(collection(db, 'products'), limit(200))
        : query(collection(db, 'products'), where('status', '==', 'active'), limit(200));
    unsubs.push(
      onSnapshot(
        prodQ,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Product)
            .sort((a, b) => a.id.localeCompare(b.id));
          setProducts(list);
          initialDataLoadedRef.current = true;
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    // 3. Orders: admin gets all, worker/client MUST scope to createdBy == uid
    const ordersQ =
      role === 'admin'
        ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200))
        : query(collection(db, 'orders'), where('createdBy', '==', uid), limit(200));
    unsubs.push(
      onSnapshot(
        ordersQ,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Order)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setOrders(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    // 4. CreditNotes: admin/worker get all, client scoped to processedBy == uid
    const cnQ =
      role === 'admin' || role === 'worker'
        ? query(collection(db, 'creditNotes'), orderBy('createdAt', 'desc'), limit(200))
        : query(collection(db, 'creditNotes'), where('processedBy', '==', uid), limit(100));
    unsubs.push(
      onSnapshot(
        cnQ,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as CreditNote)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setCreditNotes(list);
        },
        (err) => console.warn('creditNotes listener warning:', err.message)
      )
    );

    // 5. StockMovements: admin gets all, worker scoped to requestedBy == uid
    if (role === 'admin' || role === 'worker') {
      const movQ =
        role === 'admin'
          ? query(collection(db, 'stockMovements'), orderBy('createdAt', 'desc'), limit(200))
          : query(collection(db, 'stockMovements'), where('requestedBy', '==', uid), limit(200));
      unsubs.push(
        onSnapshot(
          movQ,
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as StockMovement)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setMovements(list);
          },
          (err) => console.warn('stockMovements listener warning:', err.message)
        )
      );
    }

    // 6. Admin-only collections
    if (role === 'admin') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'approvals'), limit(200)),
          (snap) => setApprovals(snap.docs.map((d) => d.data() as Approval)),
          (err) => console.warn('approvals listener warning:', err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(200)),
          (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
          (err) => console.warn('users listener warning:', err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'preAuthorizedWorkers'), limit(200)),
          (snap) =>
            setPreAuthorizedWorkers(snap.docs.map((d) => d.data() as PreAuthorizedWorker)),
          (err) => console.warn('preAuthorizedWorkers listener warning:', err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'ActivityLog'), orderBy('createdAt', 'desc'), limit(200)),
          (snap) => setActivityLogs(snap.docs.map((d) => d.data() as ActivityLog)),
          (err) => console.warn('ActivityLog listener warning:', err.message)
        )
      );
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [currentUser?.uid, currentUser?.role, currentUser?.status]);

  // Google Sheets Sync execution
  const runSheetsSync = useCallback(
    async (explicitToken?: string) => {
      if (!currentUser || currentUser.role !== 'admin') return;
      const token = explicitToken || getWorkspaceAccessToken();
      if (!token) {
        setSheetsConnected(false);
        return;
      }
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSheetsSyncing(true);
      setSheetsError(null);

      try {
        const sheetId = await ensureSpreadsheet(token, settings.spreadsheetId || undefined);
        const payload = await fetchAllCollectionsForSync();
        const syncedAt = await syncAllTabsToSheet(token, sheetId, payload);

        if (sheetId !== settings.spreadsheetId || syncedAt !== settings.lastSyncedAt) {
          await saveShopSettings(
            {
              ...settings,
              spreadsheetId: sheetId,
              lastSyncedAt: syncedAt,
            },
            currentUser.email
          );
        }
        setSheetsConnected(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('AUTH_EXPIRED')) {
          clearWorkspaceAccessToken();
          setSheetsConnected(false);
          setSheetsError('Google Sheets session expired or permission revoked. Please reconnect.');
        } else {
          setSheetsError(msg);
        }
      } finally {
        syncInFlightRef.current = false;
        setSheetsSyncing(false);
      }
    },
    [currentUser, settings]
  );

  const handleConnectSheets = useCallback(async () => {
    setSheetsError(null);
    setSheetsSyncing(true);
    try {
      const token = await connectGoogleSheetsOAuth();
      setSheetsConnected(true);
      await runSheetsSync(token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('popup')) {
        setSheetsError('Popup was blocked or closed. Allow popups for this site and click Reconnect Google Sheet.');
      } else {
        setSheetsError(msg);
      }
      setSheetsSyncing(false);
    }
  }, [runSheetsSync]);

  const handleDisconnectSheets = useCallback(() => {
    clearWorkspaceAccessToken();
    setSheetsConnected(false);
    setSheetsError(null);
  }, []);

  // Debounced auto-sync when Admin is connected and Firestore collections change
  useEffect(() => {
    if (
      !currentUser ||
      currentUser.role !== 'admin' ||
      !sheetsConnected ||
      !getWorkspaceAccessToken() ||
      !settings.spreadsheetId ||
      !initialDataLoadedRef.current
    ) {
      return;
    }

    if (autoSyncTimerRef.current) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      void runSheetsSync();
    }, 2500);

    return () => {
      if (autoSyncTimerRef.current) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [
    products,
    orders,
    creditNotes,
    movements,
    approvals,
    users,
    activityLogs,
    sheetsConnected,
    settings.spreadsheetId,
    currentUser,
  ]);

  // Handlers
  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      // Exact error message returned by Firebase (A2)
      setAuthError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutApp();
    setCart([]);
    navigate('/');
  };

  const handleAddToCart = (productId: string, qty: number) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === productId);
      if (existing) {
        return prev.map((c) =>
          c.productId === productId
            ? { ...c, qty: Math.min(product.stock, c.qty + qty) }
            : c
        );
      }
      return [...prev, { productId, qty: Math.min(product.stock, qty) }];
    });
  };

  const handleUpdateCartQty = (productId: string, qty: number) => {
    setCart((prev) =>
      prev.map((c) => (c.productId === productId ? { ...c, qty: Math.max(1, qty) } : c))
    );
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  };

  const handlePlaceOrder = async (customer: Omit<Customer, 'id'>) => {
    if (!currentUser) return;
    await placeOrderTransaction({
      cart,
      customer,
      actor: currentUser,
      gstRate: settings.gstRate,
      approvalThreshold: settings.approvalThreshold,
      existingOrderCount: orders.length,
    });
    setCart([]);
  };

  const handleProcessReturn = async (params: {
    orderId: string;
    productId: string;
    qty: number;
    reason: ReturnReason;
    restockSellable: boolean;
  }) => {
    if (!currentUser) return;
    await processReturnTransaction({
      ...params,
      actor: currentUser,
    });
  };

  const handleSeedData = async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setIsSeeding(true);
    try {
      await seedSampleDataIdempotent(currentUser);
    } finally {
      setIsSeeding(false);
    }
  };

  // Boot loading state
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface-variant font-body text-body-md">
        Loading ORA BAND...
      </div>
    );
  }

  // Signed out -> Login screen ONLY
  if (!currentUser) {
    return (
      <>
        <LoginScreen
          onGoogleSignIn={handleGoogleSignIn}
          isSigningIn={isSigningIn}
          errorMessage={authError}
          onOpenInstall={() => setInstallOpen(true)}
          showInstallButton={showInstallButton}
        />
        <InstallAppModal
          open={installOpen}
          onClose={() => setInstallOpen(false)}
          isInstallable={isInstallable}
          isIOS={isIOS}
          onTriggerNativeInstall={install}
        />
      </>
    );
  }

  // Disabled account gate (A2)
  if (currentUser.status === 'disabled') {
    return <DisabledAccountScreen email={currentUser.email} onSignOut={handleSignOut} />;
  }

  const isAdmin = currentUser.role === 'admin';
  const isStaff = isAdmin || currentUser.role === 'worker';
  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending').length;
  const cartCount = cart.reduce((acc, c) => acc + c.qty, 0);

  // Printable Invoice route renders full-page without AppShell chrome
  if (location.pathname.startsWith('/invoice/')) {
    return (
      <Routes>
        <Route
          path="/invoice/:orderId"
          element={
            <InvoiceRouteWrapper
              orders={orders}
              settings={settings}
              appUrl={appUrl}
              onBack={() => navigate('/orders')}
            />
          }
        />
      </Routes>
    );
  }

  return (
    <>
      <AppShell
        currentPath={location.pathname}
        onNavigate={(path) => navigate(path)}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onOpenShare={() => setShareOpen(true)}
        onOpenInstall={() => setInstallOpen(true)}
        showInstallButton={showInstallButton}
        pendingApprovalsCount={pendingApprovalsCount}
        cartCount={cartCount}
        isOffline={!isOnline}
      >
        <Routes>
          <Route
            path="/"
            element={
              <HomeScreen
                products={products}
                role={currentUser.role}
                onJumpToCatalog={(opts) => {
                  setCatalogJump(opts || {});
                  navigate('/catalog');
                }}
                onJumpToRestock={(productId) => {
                  setRestockProductId(productId);
                  navigate('/restock');
                }}
                onSeedData={isAdmin ? handleSeedData : undefined}
                isSeeding={isSeeding}
              />
            }
          />
          <Route
            path="/catalog"
            element={
              <CatalogScreen
                products={products}
                cart={cart}
                role={currentUser.role}
                settings={settings}
                userEmail={currentUser.email}
                userName={currentUser.name}
                initialSearch={catalogJump.search}
                initialCategory={catalogJump.category}
                initialProductId={catalogJump.productId}
                onAddToCart={handleAddToCart}
                onUpdateCartQty={handleUpdateCartQty}
                onRemoveFromCart={handleRemoveFromCart}
                onPlaceOrder={handlePlaceOrder}
              />
            }
          />
          <Route
            path="/orders"
            element={
              <OrdersScreen
                orders={orders}
                creditNotes={creditNotes}
                role={currentUser.role}
                onViewInvoice={(orderId) => navigate(`/invoice/${orderId}`)}
                onMarkPaid={(order) => markOrderPaid(order, currentUser)}
                onProcessReturn={handleProcessReturn}
              />
            }
          />

          {/* Worker & Admin route */}
          <Route
            path="/restock"
            element={
              isStaff ? (
                <RestockScreen
                  products={products}
                  movements={movements}
                  currentUser={currentUser}
                  approvalThreshold={settings.approvalThreshold}
                  initialProductId={restockProductId}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />

          {/* Admin-only routes (forbidden routes redirect straight to role home) */}
          <Route
            path="/dashboard"
            element={
              isAdmin ? (
                <DashboardScreen
                  orders={orders}
                  creditNotes={creditNotes}
                  products={products}
                  gstRate={settings.gstRate}
                  dateRange={dateRange}
                  onChangeDateRange={setDateRange}
                  onNavigate={(path) => navigate(path)}
                  pendingApprovalsCount={pendingApprovalsCount}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route
            path="/kpi"
            element={
              isAdmin ? (
                <KpiScreen
                  orders={orders}
                  creditNotes={creditNotes}
                  products={products}
                  gstRate={settings.gstRate}
                  dateRange={dateRange}
                  onChangeDateRange={setDateRange}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route
            path="/users"
            element={
              isAdmin ? (
                <UsersScreen
                  users={users}
                  preAuthorizedWorkers={preAuthorizedWorkers}
                  currentUser={currentUser}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route
            path="/approvals"
            element={
              isAdmin ? (
                <ApprovalsScreen
                  approvals={approvals}
                  currentUser={currentUser}
                  ownerEmail={settings.ownerEmail}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route
            path="/settings"
            element={
              isAdmin ? (
                <SettingsScreen
                  settings={settings}
                  currentUser={currentUser}
                  sheetsConnected={sheetsConnected}
                  sheetsSyncing={sheetsSyncing}
                  sheetsError={sheetsError}
                  onConnectSheets={handleConnectSheets}
                  onSyncNow={() => runSheetsSync()}
                  onDisconnectSheets={handleDisconnectSheets}
                />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>

      <ShareAppModal open={shareOpen} onClose={() => setShareOpen(false)} appUrl={appUrl} />
      <InstallAppModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onTriggerNativeInstall={install}
      />
    </>
  );
}

export default function App() {
  return (
    <HashRouter>
      <OraBandApp />
    </HashRouter>
  );
}

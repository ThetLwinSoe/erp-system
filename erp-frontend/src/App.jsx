import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'

// Layout
import Layout from './components/Layout/Layout'
import PrivateRoute from './components/PrivateRoute'
import RoleRoute from './components/RoleRoute'
import { ROLES } from './utils/constants'

// Pages
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Companies from './pages/Companies'
import CompanyDetails from './pages/CompanyDetails'
import Users from './pages/Users'
import ContactsPage from './pages/ContactsPage'
import Products from './pages/Products'
import Inventory from './pages/Inventory'
import Sales from './pages/Sales'
import SaleDetails from './pages/SaleDetails'
import SalesReturns from './pages/SalesReturns'
import SalesReturnDetails from './pages/SalesReturnDetails'
import CreateSalesReturn from './pages/CreateSalesReturn'
import Purchases from './pages/Purchases'
import PurchaseDetails from './pages/PurchaseDetails'
import PurchaseReturns from './pages/PurchaseReturns'
import PurchaseReturnDetails from './pages/PurchaseReturnDetails'
import CreatePurchaseReturn from './pages/CreatePurchaseReturn'
import SalesReport from './pages/SalesReport'
import PurchasesReport from './pages/PurchasesReport'
import ProfitLossReport from './pages/ProfitLossReport'
import NotBuyingCustomersReport from './pages/NotBuyingCustomersReport'
import ExpensesReport from './pages/ExpensesReport'
import CallPlanReport from './pages/CallPlanReport'
import InventoryAdjustments from './pages/InventoryAdjustments'
import InventoryAdjustmentDetails from './pages/InventoryAdjustmentDetails'
import CreateInventoryAdjustment from './pages/CreateInventoryAdjustment'
import Payments from './pages/Payments'
import Expenses from './pages/Expenses'
import CallPlans from './pages/CallPlans'
import CreateCallPlan from './pages/CreateCallPlan'
import CallPlanDetails from './pages/CallPlanDetails'
import CallPlansMap from './pages/CallPlansMap'

function App() {
  const { isAuthenticated } = useAuth()

  return (
    <Routes>
      {/* Public routes */}
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <Login />}
      />

      {/* Protected routes */}
      <Route element={<PrivateRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route element={<RoleRoute allowedRoles={[ROLES.SUPERADMIN]} />}>
            <Route path="/companies" element={<Companies />} />
            <Route path="/companies/:id" element={<CompanyDetails />} />
          </Route>
          <Route element={<RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.SUPERADMIN]} />}>
            <Route path="/users" element={<Users />} />
          </Route>
          <Route path="/customers" element={<ContactsPage type="customer" label="Customer" labelPlural="Customers" />} />
          <Route path="/suppliers" element={<ContactsPage type="supplier" label="Supplier" labelPlural="Suppliers" />} />
          <Route path="/products" element={<Products />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/inventory-adjustments" element={<InventoryAdjustments />} />
          <Route path="/inventory-adjustments/new" element={<CreateInventoryAdjustment />} />
          <Route path="/inventory-adjustments/:id" element={<InventoryAdjustmentDetails />} />
          <Route path="/sales" element={<Sales />} />
          <Route path="/sales/:id" element={<SaleDetails />} />
          <Route path="/sales/:saleId/return" element={<CreateSalesReturn />} />
          <Route path="/sales-returns" element={<SalesReturns />} />
          <Route path="/sales-returns/:id" element={<SalesReturnDetails />} />
          <Route path="/purchases" element={<Purchases />} />
          <Route path="/purchases/:id" element={<PurchaseDetails />} />
          <Route path="/purchases/:purchaseId/return" element={<CreatePurchaseReturn />} />
          <Route path="/purchase-returns" element={<PurchaseReturns />} />
          <Route path="/purchase-returns/:id" element={<PurchaseReturnDetails />} />
          <Route path="/reports/sales" element={<SalesReport />} />
          <Route path="/reports/purchases" element={<PurchasesReport />} />
          <Route path="/reports/profit-loss" element={<ProfitLossReport />} />
          <Route path="/reports/not-buying-customers" element={<NotBuyingCustomersReport />} />
          <Route path="/reports/expenses" element={<ExpensesReport />} />
          <Route path="/reports/call-plan-performance" element={<CallPlanReport />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/call-plans" element={<CallPlans />} />
          <Route path="/call-plans/map" element={<CallPlansMap />} />
          <Route path="/call-plans/new" element={<CreateCallPlan />} />
          <Route path="/call-plans/:id/edit" element={<CreateCallPlan />} />
          <Route path="/call-plans/:id" element={<CallPlanDetails />} />
        </Route>
      </Route>

      {/* Catch all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App

const { Sequelize } = require('sequelize');
const config = require('../config/database');

const env = process.env.NODE_ENV || 'development';
const dbConfig = config[env];

const sequelize = new Sequelize(
  dbConfig.database,
  dbConfig.username,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: dbConfig.dialect,
    logging: dbConfig.logging,
    dialectOptions: dbConfig.dialectOptions,
    pool: dbConfig.pool,
  }
);

// Import models
const Company = require('./Company')(sequelize);
const User = require('./User')(sequelize);
const Customer = require('./Customer')(sequelize);
const Product = require('./Product')(sequelize);
const Inventory = require('./Inventory')(sequelize);
const Sale = require('./Sale')(sequelize);
const SaleItem = require('./SaleItem')(sequelize);
const Purchase = require('./Purchase')(sequelize);
const PurchaseItem = require('./PurchaseItem')(sequelize);
const SalesReturn = require('./SalesReturn')(sequelize);
const SalesReturnItem = require('./SalesReturnItem')(sequelize);
const PurchaseReturn = require('./PurchaseReturn')(sequelize);
const PurchaseReturnItem = require('./PurchaseReturnItem')(sequelize);
const InventoryAdjustment = require('./InventoryAdjustment')(sequelize);
const InventoryAdjustmentItem = require('./InventoryAdjustmentItem')(sequelize);
const Payment = require('./Payment')(sequelize);
const Expense = require('./Expense')(sequelize);
const CallPlan = require('./CallPlan')(sequelize);
const CallPlanVisit = require('./CallPlanVisit')(sequelize);
const CallPlanSyncLog = require('./CallPlanSyncLog')(sequelize);

// Define associations

// Company - User (One-to-Many)
Company.hasMany(User, { foreignKey: 'companyId', as: 'users' });
User.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company - Customer (One-to-Many)
Company.hasMany(Customer, { foreignKey: 'companyId', as: 'customers' });
Customer.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company - Product (One-to-Many)
Company.hasMany(Product, { foreignKey: 'companyId', as: 'products' });
Product.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company - Inventory (One-to-Many)
Company.hasMany(Inventory, { foreignKey: 'companyId', as: 'inventory' });
Inventory.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company - Sale (One-to-Many)
Company.hasMany(Sale, { foreignKey: 'companyId', as: 'sales' });
Sale.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company - Purchase (One-to-Many)
Company.hasMany(Purchase, { foreignKey: 'companyId', as: 'purchases' });
Purchase.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Product - Inventory (One-to-One)
Product.hasOne(Inventory, { foreignKey: 'productId', as: 'inventory' });
Inventory.belongsTo(Product, { foreignKey: 'productId', as: 'product' });

// Customer - Sales (One-to-Many)
Customer.hasMany(Sale, { foreignKey: 'customerId', as: 'sales', onDelete: 'RESTRICT' });
Sale.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

// User - Sales (One-to-Many)
User.hasMany(Sale, { foreignKey: 'userId', as: 'sales' });
Sale.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Sale - SaleItems (One-to-Many)
Sale.hasMany(SaleItem, { foreignKey: 'saleId', as: 'items' });
SaleItem.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });

// Product - SaleItems (One-to-Many)
Product.hasMany(SaleItem, { foreignKey: 'productId', as: 'saleItems' });
SaleItem.belongsTo(Product, { foreignKey: 'productId', as: 'product', onDelete: 'RESTRICT' });

// Customer (as Supplier) - Purchases (One-to-Many)
Customer.hasMany(Purchase, { foreignKey: 'supplierId', as: 'purchases', onDelete: 'RESTRICT' });
Purchase.belongsTo(Customer, { foreignKey: 'supplierId', as: 'supplier' });

// User - Purchases (One-to-Many)
User.hasMany(Purchase, { foreignKey: 'userId', as: 'purchases' });
Purchase.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Purchase - PurchaseItems (One-to-Many)
Purchase.hasMany(PurchaseItem, { foreignKey: 'purchaseId', as: 'items' });
PurchaseItem.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });

// Product - PurchaseItems (One-to-Many)
Product.hasMany(PurchaseItem, { foreignKey: 'productId', as: 'purchaseItems' });
PurchaseItem.belongsTo(Product, { foreignKey: 'productId', as: 'product', onDelete: 'RESTRICT' });

// Company - SalesReturn (One-to-Many)
Company.hasMany(SalesReturn, { foreignKey: 'companyId', as: 'salesReturns' });
SalesReturn.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Sale - SalesReturn (One-to-Many)
Sale.hasMany(SalesReturn, { foreignKey: 'saleId', as: 'returns' });
SalesReturn.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });

// User - SalesReturn (One-to-Many)
User.hasMany(SalesReturn, { foreignKey: 'userId', as: 'salesReturns' });
SalesReturn.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// SalesReturn - SalesReturnItem (One-to-Many)
SalesReturn.hasMany(SalesReturnItem, { foreignKey: 'salesReturnId', as: 'items' });
SalesReturnItem.belongsTo(SalesReturn, { foreignKey: 'salesReturnId', as: 'salesReturn' });

// SaleItem - SalesReturnItem (One-to-Many)
SaleItem.hasMany(SalesReturnItem, { foreignKey: 'saleItemId', as: 'returnItems' });
SalesReturnItem.belongsTo(SaleItem, { foreignKey: 'saleItemId', as: 'saleItem' });

// Product - SalesReturnItem (One-to-Many)
Product.hasMany(SalesReturnItem, { foreignKey: 'productId', as: 'salesReturnItems' });
SalesReturnItem.belongsTo(Product, { foreignKey: 'productId', as: 'product', onDelete: 'RESTRICT' });

// Company - PurchaseReturn (One-to-Many)
Company.hasMany(PurchaseReturn, { foreignKey: 'companyId', as: 'purchaseReturns' });
PurchaseReturn.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Purchase - PurchaseReturn (One-to-Many)
Purchase.hasMany(PurchaseReturn, { foreignKey: 'purchaseId', as: 'returns' });
PurchaseReturn.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });

// User - PurchaseReturn (One-to-Many)
User.hasMany(PurchaseReturn, { foreignKey: 'userId', as: 'purchaseReturns' });
PurchaseReturn.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// PurchaseReturn - PurchaseReturnItem (One-to-Many)
PurchaseReturn.hasMany(PurchaseReturnItem, { foreignKey: 'purchaseReturnId', as: 'items' });
PurchaseReturnItem.belongsTo(PurchaseReturn, { foreignKey: 'purchaseReturnId', as: 'purchaseReturn' });

// PurchaseItem - PurchaseReturnItem (One-to-Many)
PurchaseItem.hasMany(PurchaseReturnItem, { foreignKey: 'purchaseItemId', as: 'returnItems' });
PurchaseReturnItem.belongsTo(PurchaseItem, { foreignKey: 'purchaseItemId', as: 'purchaseItem' });

// Product - PurchaseReturnItem (One-to-Many)
Product.hasMany(PurchaseReturnItem, { foreignKey: 'productId', as: 'purchaseReturnItems' });
PurchaseReturnItem.belongsTo(Product, { foreignKey: 'productId', as: 'product', onDelete: 'RESTRICT' });

// Company - InventoryAdjustment (One-to-Many)
Company.hasMany(InventoryAdjustment, { foreignKey: 'companyId', as: 'inventoryAdjustments' });
InventoryAdjustment.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// User - InventoryAdjustment (One-to-Many)
User.hasMany(InventoryAdjustment, { foreignKey: 'userId', as: 'inventoryAdjustments' });
InventoryAdjustment.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// InventoryAdjustment - InventoryAdjustmentItem (One-to-Many)
InventoryAdjustment.hasMany(InventoryAdjustmentItem, { foreignKey: 'inventoryAdjustmentId', as: 'items' });
InventoryAdjustmentItem.belongsTo(InventoryAdjustment, { foreignKey: 'inventoryAdjustmentId', as: 'inventoryAdjustment' });

// Product - InventoryAdjustmentItem (One-to-Many)
Product.hasMany(InventoryAdjustmentItem, { foreignKey: 'productId', as: 'inventoryAdjustmentItems' });
InventoryAdjustmentItem.belongsTo(Product, { foreignKey: 'productId', as: 'product', onDelete: 'RESTRICT' });

// Company - Payment (One-to-Many)
Company.hasMany(Payment, { foreignKey: 'companyId', as: 'payments' });
Payment.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Customer - Payment (One-to-Many)
Customer.hasMany(Payment, { foreignKey: 'customerId', as: 'payments' });
Payment.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

// User - Payment (One-to-Many)
User.hasMany(Payment, { foreignKey: 'userId', as: 'payments' });
Payment.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Sale - Payment (One-to-Many) - payments recorded against a specific sale
Sale.hasMany(Payment, { foreignKey: 'saleId', as: 'payments' });
Payment.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });

// Purchase - Payment (One-to-Many) - payments recorded against a specific purchase
Purchase.hasMany(Payment, { foreignKey: 'purchaseId', as: 'payments' });
Payment.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });

// Company / User - Expense (One-to-Many) - operating expenses recorded by a company
// RESTRICT matches migration 010 (NO ACTION): an expense blocks deleting its company or
// recorder, instead of Sequelize's default CASCADE silently removing it.
Company.hasMany(Expense, { foreignKey: 'companyId', as: 'expenses', onDelete: 'RESTRICT' });
Expense.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
User.hasMany(Expense, { foreignKey: 'userId', as: 'expenses', onDelete: 'RESTRICT' });
Expense.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Company - CallPlan (One-to-Many)
Company.hasMany(CallPlan, { foreignKey: 'companyId', as: 'callPlans', onDelete: 'RESTRICT' });
CallPlan.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// User - CallPlan: the rep who executes it, who created it, and who approved/rejected it -
// three distinct relationships to the same model, so each needs its own alias.
User.hasMany(CallPlan, { foreignKey: 'userId', as: 'callPlans' });
CallPlan.belongsTo(User, { foreignKey: 'userId', as: 'rep' });
CallPlan.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
CallPlan.belongsTo(User, { foreignKey: 'approvedById', as: 'approvedBy' });

// CallPlan - CallPlanVisit (One-to-Many) - visits belong to the plan, deleted with it.
CallPlan.hasMany(CallPlanVisit, { foreignKey: 'callPlanId', as: 'visits', onDelete: 'CASCADE' });
CallPlanVisit.belongsTo(CallPlan, { foreignKey: 'callPlanId', as: 'callPlan' });

// Customer - CallPlanVisit (One-to-Many), RESTRICT like Sale/Purchase: a customer with visit
// history can't be deleted.
Customer.hasMany(CallPlanVisit, { foreignKey: 'customerId', as: 'callPlanVisits', onDelete: 'RESTRICT' });
CallPlanVisit.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer' });

// CallPlanVisit - Sale (One-to-Many) - a sale taken during a visit links back to it (Phase 2).
CallPlanVisit.hasMany(Sale, { foreignKey: 'callPlanVisitId', as: 'sales' });
Sale.belongsTo(CallPlanVisit, { foreignKey: 'callPlanVisitId', as: 'callPlanVisit' });

// Company - CallPlanSyncLog (One-to-Many) - offline sync idempotency records (Phase 3).
Company.hasMany(CallPlanSyncLog, { foreignKey: 'companyId', as: 'callPlanSyncLogs', onDelete: 'RESTRICT' });
CallPlanSyncLog.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
CallPlanVisit.hasMany(CallPlanSyncLog, { foreignKey: 'visitId', as: 'syncLogs' });
CallPlanSyncLog.belongsTo(CallPlanVisit, { foreignKey: 'visitId', as: 'visit' });

module.exports = {
  sequelize,
  Sequelize,
  Company,
  User,
  Customer,
  Product,
  Inventory,
  Sale,
  SaleItem,
  Purchase,
  PurchaseItem,
  SalesReturn,
  SalesReturnItem,
  PurchaseReturn,
  PurchaseReturnItem,
  InventoryAdjustment,
  InventoryAdjustmentItem,
  Payment,
  Expense,
  CallPlan,
  CallPlanVisit,
  CallPlanSyncLog,
};

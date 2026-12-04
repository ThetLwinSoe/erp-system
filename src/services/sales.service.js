const { Sale, SaleItem, Product, Customer, User, Payment, CallPlan, CallPlanVisit, sequelize } = require('../models');
const InventoryService = require('./inventory.service');
const { ORDER_STATUS, VISIT_STATUS } = require('../utils/constants');

class SalesService {
  /**
   * Create a new sale order
   */
  /**
   * options.directSale: skip Pending, Confirmed and Shipped and save the order
   * as Delivered. Stock is deducted at creation either way.
   * options.rememberChoice: save directSale as the user's default for next orders.
   * Both are decided by the controller (Sale Rep never gets directSale or a remembered choice).
   */
  static async createSale(userId, saleData, companyId, options = {}) {
    const { customerId, items, tax = 0, discountPercent = 0, notes, callPlanVisitId } = saleData;
    const { directSale = false, rememberChoice = false, requireCallPlanVisit = false } = options;

    if (requireCallPlanVisit && !callPlanVisitId) {
      const error = new Error('Check in to a customer on your call plan before creating an order');
      error.statusCode = 403;
      throw error;
    }

    // Validate customer exists and belongs to the same company
    const customer = await Customer.findOne({
      where: { id: customerId, companyId },
    });
    if (!customer) {
      const error = new Error('Customer not found');
      error.statusCode = 404;
      throw error;
    }

    // Validate products and get prices - products must belong to the same company
    const productIds = items.map((item) => item.productId);
    const products = await Product.findAll({
      where: { id: productIds, companyId },
    });

    if (products.length !== productIds.length) {
      const error = new Error('One or more products not found');
      error.statusCode = 404;
      throw error;
    }

    // Check stock availability - FOC quantity moves stock too, so it counts toward the check
    const stockMovements = items.map((item) => ({
      productId: item.productId,
      quantity: (parseInt(item.quantity) || 0) + (parseInt(item.focQuantity) || 0),
    }));
    const unavailable = await InventoryService.checkStockAvailability(stockMovements);
    if (unavailable.length > 0) {
      const error = new Error('Insufficient stock for some items');
      error.statusCode = 400;
      error.details = unavailable;
      throw error;
    }

    // Calculate totals with two-tier discount
    const productMap = new Map(products.map((p) => [p.id, p]));
    let subtotal = 0;

    const saleItems = items.map((item) => {
      const product = productMap.get(item.productId);
      const unitPrice = item.unitPrice !== undefined ? item.unitPrice : product.sellingPrice;
      const itemDiscountPercent = parseFloat(item.discountPercent || 0);

      // Calculate item subtotal and discount - FOC quantity is free, it never enters pricing
      const itemSubtotal = item.quantity * unitPrice;
      const itemDiscountAmount = itemSubtotal * (itemDiscountPercent / 100);
      const itemTotal = itemSubtotal - itemDiscountAmount;

      subtotal += itemTotal;

      return {
        productId: item.productId,
        quantity: item.quantity,
        focQuantity: parseInt(item.focQuantity) || 0,
        unitPrice,
        discountPercent: itemDiscountPercent,
        // discountAmount and total will be auto-calculated by model hook
      };
    });

    // Calculate order-level discount
    const orderDiscountPercent = parseFloat(discountPercent);
    const orderDiscountAmount = subtotal * (orderDiscountPercent / 100);
    const subtotalAfterOrderDiscount = subtotal - orderDiscountAmount;
    const total = subtotalAfterOrderDiscount + parseFloat(tax);

    // Generate order number
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    const orderNumber = `SO-${timestamp}-${random}`;

    // Create sale and items in transaction
    const result = await sequelize.transaction(async (transaction) => {
      // Taken during a Call Plan visit (Phase 2): the visit must be this user's own,
      // currently-checked-in stop for this same customer - re-checked inside the
      // transaction so a race with check-out/skip can't link a stale visit.
      if (callPlanVisitId) {
        const visit = await CallPlanVisit.findOne({
          where: { id: callPlanVisitId, companyId },
          include: [{ model: CallPlan, as: 'callPlan' }],
          transaction,
        });
        if (!visit || visit.callPlan.userId !== userId || visit.status !== VISIT_STATUS.CHECKED_IN || visit.customerId !== parseInt(customerId)) {
          const error = new Error('Invalid or mismatched call plan visit');
          error.statusCode = 400;
          throw error;
        }
      }

      const sale = await Sale.create(
        {
          customerId,
          userId,
          companyId,
          orderNumber,
          subtotal,
          discountPercent: orderDiscountPercent,
          discountAmount: orderDiscountAmount,
          tax,
          total,
          notes,
          status: directSale ? ORDER_STATUS.DELIVERED : ORDER_STATUS.PENDING,
          callPlanVisitId: callPlanVisitId || null,
        },
        { transaction }
      );

      const itemsWithSaleId = saleItems.map((item) => ({
        ...item,
        saleId: sale.id,
      }));

      await SaleItem.bulkCreate(itemsWithSaleId, { transaction, individualHooks: true });

      // Deduct inventory (paid + FOC quantity together)
      await InventoryService.deductStock(stockMovements, transaction);

      // Saved in the same transaction, so a failed order leaves the remembered choice unchanged.
      if (rememberChoice) {
        await User.update({ directSalesEnabled: directSale }, { where: { id: userId }, transaction });
      }

      return sale;
    });

    return this.getSaleById(result.id);
  }

  /**
   * Get sale by ID with all relations
   */
  static async getSaleById(id, companyFilter = {}) {
    const sale = await Sale.findOne({
      where: { id, ...companyFilter },
      include: [
        { model: Customer, as: 'customer' },
        { model: User, as: 'user', attributes: { exclude: ['password'] } },
        {
          model: SaleItem,
          as: 'items',
          include: [{ model: Product, as: 'product', attributes: ['id', 'sku', 'name'] }],
        },
        {
          model: CallPlanVisit,
          as: 'callPlanVisit',
          attributes: ['id', 'callPlanId'],
          include: [{ model: CallPlan, as: 'callPlan', attributes: ['id', 'planNumber'] }],
        },
      ],
    });

    if (!sale) {
      const error = new Error('Sale not found');
      error.statusCode = 404;
      throw error;
    }

    return sale;
  }

  /**
   * Update sale status
   */
  static async updateSaleStatus(id, status, companyFilter = {}) {
    const sale = await Sale.findOne({
      where: { id, ...companyFilter },
    });

    if (!sale) {
      const error = new Error('Sale not found');
      error.statusCode = 404;
      throw error;
    }

    // Validate status transition
    const validTransitions = {
      [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
      [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.SHIPPED, ORDER_STATUS.CANCELLED],
      [ORDER_STATUS.SHIPPED]: [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED],
      [ORDER_STATUS.DELIVERED]: [],
      [ORDER_STATUS.CANCELLED]: [],
    };

    if (!validTransitions[sale.status].includes(status)) {
      const error = new Error(`Cannot transition from ${sale.status} to ${status}`);
      error.statusCode = 400;
      throw error;
    }

    // If cancelling, restore inventory
    if (status === ORDER_STATUS.CANCELLED) {
      await sequelize.transaction(async (transaction) => {
        // Lock the order row and re-check under the lock, so a payment or a
        // status change made since the checks above can't slip through. Same
        // row lock as the payment and settlement paths, so they serialize.
        const locked = await Sale.findOne({ where: { id }, lock: transaction.LOCK.UPDATE, transaction });
        if (!validTransitions[locked.status].includes(status)) {
          const error = new Error(`Cannot transition from ${locked.status} to ${status}`);
          error.statusCode = 400;
          throw error;
        }

        // A cancelled order can't keep payments: the credit balance counts all
        // of a customer's received payments, so they'd understate the receivable.
        const paid = (await Payment.sum('amount', { where: { saleId: id }, transaction })) || 0;
        if (paid > 0) {
          const error = new Error(`Order ${sale.orderNumber} has payments of ${paid.toFixed(2)} recorded and can't be cancelled. Remove the payments first.`);
          error.statusCode = 400;
          throw error;
        }

        const items = await SaleItem.findAll({
          where: { saleId: id },
          transaction,
        });

        const stockMovements = items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity + item.focQuantity,
        }));
        await InventoryService.addStock(stockMovements, transaction);
        await sale.update({ status }, { transaction });
      });
    } else {
      await sale.update({ status });
    }

    return this.getSaleById(id, companyFilter);
  }

  /**
   * Update sale details
   */
  static async updateSale(id, updateData, companyFilter = {}) {
    const sale = await Sale.findOne({
      where: { id, ...companyFilter },
    });

    if (!sale) {
      const error = new Error('Sale not found');
      error.statusCode = 404;
      throw error;
    }

    if (sale.status !== ORDER_STATUS.PENDING) {
      const error = new Error('Can only update pending orders');
      error.statusCode = 400;
      throw error;
    }

    const allowedFields = ['notes', 'tax', 'discountPercent'];
    const updates = {};

    allowedFields.forEach((field) => {
      if (updateData[field] !== undefined) {
        updates[field] = updateData[field];
      }
    });

    // Changing tax or discount changes the total, which recorded payments
    // would no longer match. Unchanged values are fine (the client may resend them).
    const taxChanged = updates.tax !== undefined && parseFloat(updates.tax) !== parseFloat(sale.tax);
    const discountChanged = updates.discountPercent !== undefined && parseFloat(updates.discountPercent) !== parseFloat(sale.discountPercent);
    if (taxChanged || discountChanged) {
      const paid = (await Payment.sum('amount', { where: { saleId: id } })) || 0;
      if (paid > 0) {
        const error = new Error(`Order ${sale.orderNumber} has payments of ${paid.toFixed(2)} recorded, so its tax and discount can't be changed.`);
        error.statusCode = 400;
        throw error;
      }
    }

    // Recalculate totals if tax or discount changed
    if (updates.tax !== undefined || updates.discountPercent !== undefined) {
      const newTax = updates.tax !== undefined ? parseFloat(updates.tax) : parseFloat(sale.tax);
      const newDiscountPercent = updates.discountPercent !== undefined ? parseFloat(updates.discountPercent) : parseFloat(sale.discountPercent);

      const subtotal = parseFloat(sale.subtotal);
      const orderDiscountAmount = subtotal * (newDiscountPercent / 100);
      const subtotalAfterOrderDiscount = subtotal - orderDiscountAmount;

      updates.discountAmount = orderDiscountAmount;
      updates.total = subtotalAfterOrderDiscount + newTax;
    }

    await sale.update(updates);

    return this.getSaleById(id, companyFilter);
  }

  /**
   * Delete/cancel sale
   */
  static async deleteSale(id, companyFilter = {}) {
    const sale = await Sale.findOne({
      where: { id, ...companyFilter },
      include: [{ model: SaleItem, as: 'items' }],
    });

    if (!sale) {
      const error = new Error('Sale not found');
      error.statusCode = 404;
      throw error;
    }

    if (sale.status === ORDER_STATUS.DELIVERED) {
      const error = new Error('Cannot delete delivered orders');
      error.statusCode = 400;
      throw error;
    }

    await sequelize.transaction(async (transaction) => {
      // Restore inventory if not already cancelled
      if (sale.status !== ORDER_STATUS.CANCELLED) {
        const stockMovements = sale.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity + item.focQuantity,
        }));
        await InventoryService.addStock(stockMovements, transaction);
      }

      await SaleItem.destroy({ where: { saleId: id }, transaction });
      await sale.destroy({ transaction });
    });

    return { message: 'Sale deleted successfully' };
  }
}

module.exports = SalesService;

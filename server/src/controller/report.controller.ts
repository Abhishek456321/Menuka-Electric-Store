import { Request, Response, NextFunction } from "express";
import Invoice from "../models/invoice.schema";
import Purchase from "../models/purchase.schema";
import Expense from "../models/expense.schema";
import Product from "../models/product.scheme";
import Customer from "../models/customer.schema";
import Supplier from "../models/supplier.schema";

// helper — get date range
const getDateRange = (from?: string, to?: string) => {
  const filter: any = {};
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) {
      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999); // include full end day
      filter.createdAt.$lte = toDate;
    }
  }
  return filter;
};

// GET /api/reports/dashboard
// main dashboard — all key metrics in one call
export const getDashboard = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const today = new Date();
  const startOfDay = new Date(today.setHours(0, 0, 0, 0));
  const endOfDay = new Date(today.setHours(23, 59, 59, 999));

  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const endOfMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  );

  const [
    todaySales,
    monthSales,
    todayExpenses,
    monthExpenses,
    monthPurchases,
    totalCustomers,
    totalSuppliers,
    totalProducts,
    lowStockProducts,
    pendingCustomerCredit,
    pendingSupplierCredit,
    stockValue,
  ] = await Promise.all([
    // today's sales
    Invoice.aggregate([
      { $match: { createdAt: { $gte: startOfDay, $lte: endOfDay } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$grandTotal" },
          totalOrders: { $count: {} },
          totalPaid: { $sum: "$amountPaid" },
          totalCredit: { $sum: "$balanceDue" },
        },
      },
    ]),

    // this month's sales
    Invoice.aggregate([
      { $match: { createdAt: { $gte: startOfMonth, $lte: endOfMonth } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$grandTotal" },
          totalOrders: { $count: {} },
          totalPaid: { $sum: "$amountPaid" },
          totalCredit: { $sum: "$balanceDue" },
        },
      },
    ]),

    // today's expenses
    Expense.aggregate([
      { $match: { date: { $gte: startOfDay, $lte: endOfDay } } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),

    // this month's expenses
    Expense.aggregate([
      { $match: { date: { $gte: startOfMonth, $lte: endOfMonth } } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),

    // this month's purchases (cost of goods)
    Purchase.aggregate([
      { $match: { createdAt: { $gte: startOfMonth, $lte: endOfMonth } } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } },
    ]),

    // total counts
    Customer.countDocuments(),
    Supplier.countDocuments(),
    Product.countDocuments(),

    // low stock products
    Product.countDocuments({
      $expr: { $lte: ["$stock", "$lowStockThreshold"] },
    }),

    // total pending credit from customers
    Customer.aggregate([
      { $group: { _id: null, total: { $sum: "$totalCredit" } } },
    ]),

    // total credit owed to suppliers
    Supplier.aggregate([
      { $group: { _id: null, total: { $sum: "$totalCredit" } } },
    ]),

    // current stock value (stock * buyingPrice)
    Product.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: { $multiply: ["$stock", "$buyingPrice"] } },
        },
      },
    ]),
  ]);

  const monthRevenue = monthSales[0]?.totalRevenue || 0;
  const monthExpenseTotal = monthExpenses[0]?.total || 0;
  const monthPurchaseTotal = monthPurchases[0]?.total || 0;
  const monthProfit = monthRevenue - monthExpenseTotal - monthPurchaseTotal;

  res.json({
    success: true,
    data: {
      today: {
        revenue: todaySales[0]?.totalRevenue || 0,
        orders: todaySales[0]?.totalOrders || 0,
        paid: todaySales[0]?.totalPaid || 0,
        credit: todaySales[0]?.totalCredit || 0,
        expenses: todayExpenses[0]?.total || 0,
      },
      thisMonth: {
        revenue: monthRevenue,
        orders: monthSales[0]?.totalOrders || 0,
        expenses: monthExpenseTotal,
        purchases: monthPurchaseTotal,
        profit: parseFloat(monthProfit.toFixed(2)),
      },
      totals: {
        customers: totalCustomers,
        suppliers: totalSuppliers,
        products: totalProducts,
        lowStockProducts,
        pendingCustomerCredit: pendingCustomerCredit[0]?.total || 0,
        pendingSupplierCredit: pendingSupplierCredit[0]?.total || 0,
        stockValue: stockValue[0]?.total || 0,
      },
    },
  });
};

// GET /api/reports/sales
// sales report with date range
export const getSalesReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { from, to, groupBy = "day" } = req.query;
  const dateFilter = getDateRange(from as string, to as string);

  // group by day, week or month
  const groupFormat =
    groupBy === "month"
      ? { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } }
      : groupBy === "week"
        ? { year: { $year: "$createdAt" }, week: { $week: "$createdAt" } }
        : {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" },
            day: { $dayOfMonth: "$createdAt" },
          };

  const [salesOverTime, paymentBreakdown, summary] = await Promise.all([
    // sales grouped by time period
    Invoice.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: groupFormat,
          revenue: { $sum: "$grandTotal" },
          orders: { $count: {} },
          paid: { $sum: "$amountPaid" },
          credit: { $sum: "$balanceDue" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
    ]),

    // payment type breakdown
    Invoice.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: "$paymentType",
          count: { $count: {} },
          total: { $sum: "$grandTotal" },
        },
      },
    ]),

    // overall summary
    Invoice.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$grandTotal" },
          totalOrders: { $count: {} },
          totalPaid: { $sum: "$amountPaid" },
          totalCredit: { $sum: "$balanceDue" },
          totalDiscount: { $sum: "$discount" },
          avgOrderValue: { $avg: "$grandTotal" },
        },
      },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      salesOverTime,
      paymentBreakdown,
      summary: summary[0] || {
        totalRevenue: 0,
        totalOrders: 0,
        totalPaid: 0,
        totalCredit: 0,
        totalDiscount: 0,
        avgOrderValue: 0,
      },
    },
  });
};

// GET /api/reports/profit
// profit = revenue - purchase costs - expenses
export const getProfitReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { from, to, groupBy = "month" } = req.query;
  const dateFilter = getDateRange(from as string, to as string);

  const groupFormat =
    groupBy === "month"
      ? { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } }
      : {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
          day: { $dayOfMonth: "$createdAt" },
        };

  const expenseDateFilter = dateFilter.createdAt
    ? { date: { ...dateFilter.createdAt } }
    : {};

  const expenseGroupFormat =
    groupBy === "month"
      ? { year: { $year: "$date" }, month: { $month: "$date" } }
      : {
          year: { $year: "$date" },
          month: { $month: "$date" },
          day: { $dayOfMonth: "$date" },
        };

  const [
    revenueByPeriod,
    purchasesByPeriod,
    expensesByPeriod,
    expenseByCategory,
  ] = await Promise.all([
    Invoice.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: groupFormat,
          revenue: { $sum: "$grandTotal" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),

    Purchase.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: groupFormat,
          cost: { $sum: "$totalAmount" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),

    Expense.aggregate([
      { $match: expenseDateFilter },
      {
        $group: {
          _id: expenseGroupFormat,
          expenses: { $sum: "$amount" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),

    // expense breakdown by category
    Expense.aggregate([
      { $match: expenseDateFilter },
      {
        $group: {
          _id: "$category",
          total: { $sum: "$amount" },
          count: { $count: {} },
        },
      },
      { $sort: { total: -1 } },
    ]),
  ]);

  // merge revenue, purchases and expenses by period
  const periodMap: Record<string, any> = {};

  revenueByPeriod.forEach((r) => {
    const key = JSON.stringify(r._id);
    periodMap[key] = {
      period: r._id,
      revenue: r.revenue,
      cost: 0,
      expenses: 0,
    };
  });

  purchasesByPeriod.forEach((p) => {
    const key = JSON.stringify(p._id);
    if (periodMap[key]) periodMap[key].cost = p.cost;
    else
      periodMap[key] = { period: p._id, revenue: 0, cost: p.cost, expenses: 0 };
  });

  expensesByPeriod.forEach((e) => {
    const key = JSON.stringify(e._id);
    if (periodMap[key]) periodMap[key].expenses = e.expenses;
    else
      periodMap[key] = {
        period: e._id,
        revenue: 0,
        cost: 0,
        expenses: e.expenses,
      };
  });

  const profitByPeriod = Object.values(periodMap).map((p: any) => ({
    period: p.period,
    revenue: parseFloat(p.revenue.toFixed(2)),
    cost: parseFloat(p.cost.toFixed(2)),
    expenses: parseFloat(p.expenses.toFixed(2)),
    profit: parseFloat((p.revenue - p.cost - p.expenses).toFixed(2)),
  }));

  // overall totals
  const totalRevenue = revenueByPeriod.reduce((s, r) => s + r.revenue, 0);
  const totalCost = purchasesByPeriod.reduce((s, p) => s + p.cost, 0);
  const totalExpenses = expensesByPeriod.reduce((s, e) => s + e.expenses, 0);

  res.json({
    success: true,
    data: {
      profitByPeriod,
      expenseByCategory,
      summary: {
        totalRevenue: parseFloat(totalRevenue.toFixed(2)),
        totalCost: parseFloat(totalCost.toFixed(2)),
        totalExpenses: parseFloat(totalExpenses.toFixed(2)),
        totalProfit: parseFloat(
          (totalRevenue - totalCost - totalExpenses).toFixed(2),
        ),
      },
    },
  });
};

// GET /api/reports/top-products
export const getTopProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { from, to, limit = "10" } = req.query;
  const dateFilter = getDateRange(from as string, to as string);

  const [topBySales, topByRevenue, topByProfit] = await Promise.all([
    // top products by quantity sold
    Invoice.aggregate([
      { $match: dateFilter },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          productName: { $first: "$items.productName" },
          totalQtySold: { $sum: "$items.qty" },
          totalRevenue: { $sum: "$items.total" },
        },
      },
      { $sort: { totalQtySold: -1 } },
      { $limit: parseInt(limit as string) },
    ]),

    // top products by revenue
    Invoice.aggregate([
      { $match: dateFilter },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          productName: { $first: "$items.productName" },
          totalQtySold: { $sum: "$items.qty" },
          totalRevenue: { $sum: "$items.total" },
        },
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: parseInt(limit as string) },
    ]),

    // top products by profit (revenue - buying cost)
    Invoice.aggregate([
      { $match: dateFilter },
      { $unwind: "$items" },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "productInfo",
        },
      },
      {
        $group: {
          _id: "$items.product",
          productName: { $first: "$items.productName" },
          totalQtySold: { $sum: "$items.qty" },
          totalRevenue: { $sum: "$items.total" },
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "productInfo",
        },
      },
      {
        $addFields: {
          buyingPrice: { $arrayElemAt: ["$productInfo.buyingPrice", 0] },
        },
      },
      {
        $addFields: {
          totalCost: { $multiply: ["$buyingPrice", "$totalQtySold"] },
          profit: {
            $subtract: [
              "$totalRevenue",
              { $multiply: ["$buyingPrice", "$totalQtySold"] },
            ],
          },
        },
      },
      { $sort: { profit: -1 } },
      { $limit: parseInt(limit as string) },
      {
        $project: {
          productName: 1,
          totalQtySold: 1,
          totalRevenue: 1,
          totalCost: 1,
          profit: 1,
        },
      },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      topBySales,
      topByRevenue,
      topByProfit,
    },
  });
};

// GET /api/reports/inventory
export const getInventoryReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const [inventorySummary, categoryBreakdown, lowStockItems] =
    await Promise.all([
      // overall inventory value
      Product.aggregate([
        {
          $group: {
            _id: null,
            totalProducts: { $count: {} },
            totalStockValue: {
              $sum: { $multiply: ["$stock", "$buyingPrice"] },
            },
            totalSellingValue: {
              $sum: { $multiply: ["$stock", "$sellingPrice"] },
            },
            totalUnits: { $sum: "$stock" },
          },
        },
      ]),

      // breakdown by category
      Product.aggregate([
        {
          $group: {
            _id: "$category",
            productCount: { $count: {} },
            totalUnits: { $sum: "$stock" },
            stockValue: {
              $sum: { $multiply: ["$stock", "$buyingPrice"] },
            },
          },
        },
        { $sort: { stockValue: -1 } },
      ]),

      // low stock items
      Product.find({
        $expr: { $lte: ["$stock", "$lowStockThreshold"] },
      })
        .select("name category stock lowStockThreshold unit")
        .sort({ stock: 1 }),
    ]);

  res.json({
    success: true,
    data: {
      summary: inventorySummary[0] || {
        totalProducts: 0,
        totalStockValue: 0,
        totalSellingValue: 0,
        totalUnits: 0,
      },
      categoryBreakdown,
      lowStockItems,
    },
  });
};

// GET /api/reports/customers
export const getCustomerReport = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { from, to, limit = "10" } = req.query;
  const dateFilter = getDateRange(from as string, to as string);

  const [topCustomers, creditSummary, newCustomersOverTime] = await Promise.all(
    [
      // top customers by purchase value
      Invoice.aggregate([
        { $match: { ...dateFilter, customer: { $exists: true } } },
        {
          $group: {
            _id: "$customer",
            customerName: { $first: "$customerName" },
            totalOrders: { $count: {} },
            totalSpent: { $sum: "$grandTotal" },
            totalPaid: { $sum: "$amountPaid" },
            totalCredit: { $sum: "$balanceDue" },
          },
        },
        { $sort: { totalSpent: -1 } },
        { $limit: parseInt(limit as string) },
      ]),

      // credit summary
      Customer.aggregate([
        {
          $group: {
            _id: null,
            totalCustomers: { $count: {} },
            customersWithCredit: {
              $sum: { $cond: [{ $gt: ["$totalCredit", 0] }, 1, 0] },
            },
            totalCreditAmount: { $sum: "$totalCredit" },
          },
        },
      ]),

      // new customers over time
      Customer.aggregate([
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            count: { $count: {} },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
        { $limit: 12 },
      ]),
    ],
  );

  res.json({
    success: true,
    data: {
      topCustomers,
      creditSummary: creditSummary[0] || {
        totalCustomers: 0,
        customersWithCredit: 0,
        totalCreditAmount: 0,
      },
      newCustomersOverTime,
    },
  });
};

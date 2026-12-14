import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-store";
import { database } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get("afribusiness_session")?.value);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const companyId = user.companyId;
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const row = await database.prepare(`
    SELECT
      COALESCE((SELECT SUM(total) FROM sales
        WHERE company_id = ? AND substr(CAST(created_at AS TEXT),1,10) = ?), 0) AS revenue_today,
      COALESCE((SELECT SUM(total) FROM sales
        WHERE company_id = ? AND substr(CAST(created_at AS TEXT),1,7) = ?), 0) AS revenue_month,
      COALESCE((SELECT COUNT(*) FROM sales
        WHERE company_id = ? AND substr(CAST(created_at AS TEXT),1,7) = ?), 0) AS sales_count_month,
      COALESCE((SELECT SUM(amount) FROM expenses
        WHERE company_id = ? AND substr(CAST(expense_date AS TEXT),1,7) = ?), 0) AS expenses_month,
      COALESCE((SELECT SUM(i.unit_cost * i.quantity) FROM sale_items i
        JOIN sales s ON s.id = i.sale_id
        WHERE s.company_id = ? AND substr(CAST(s.created_at AS TEXT),1,7) = ?), 0) AS cogs_month,
      COALESCE((SELECT SUM(stock * purchase_price) FROM products
        WHERE company_id = ? AND active = 1), 0) AS stock_value,
      COALESCE((SELECT COUNT(*) FROM products
        WHERE company_id = ? AND active = 1 AND stock <= low_stock_threshold), 0) AS low_stock_count,
      COALESCE((SELECT COUNT(*) FROM customers WHERE company_id = ?), 0) AS customer_count
  `).get(
    companyId, today, companyId, month, companyId, month, companyId, month,
    companyId, month, companyId, companyId, companyId,
  ) as {
    revenue_today: number;
    revenue_month: number;
    sales_count_month: number;
    expenses_month: number;
    cogs_month: number;
    stock_value: number;
    low_stock_count: number;
    customer_count: number;
  };

  return NextResponse.json({
    summary: {
      revenueToday: row.revenue_today,
      revenueMonth: row.revenue_month,
      salesCountMonth: row.sales_count_month,
      expensesMonth: row.expenses_month,
      costOfGoodsMonth: row.cogs_month,
      estimatedProfitMonth: row.revenue_month - row.cogs_month - row.expenses_month,
      stockValue: row.stock_value,
      lowStockCount: row.low_stock_count,
      customerCount: row.customer_count,
    },
  });
}

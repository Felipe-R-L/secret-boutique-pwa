'use client';

import { formatCents } from '@/lib/money';
import {
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Percent,
  Trophy,
  BarChart3,
} from 'lucide-react';
import type { DashboardMetrics } from '@/lib/actions/inventory';

interface DashboardPanelProps {
  metrics: DashboardMetrics;
}

export function DashboardPanel({ metrics }: DashboardPanelProps) {
  const kpiCards = [
    {
      title: 'Ticket Médio',
      value: formatCents(metrics.avgTicketCents),
      detail: `${metrics.totalOrders} pedido${metrics.totalOrders !== 1 ? 's' : ''} processado${metrics.totalOrders !== 1 ? 's' : ''}`,
      icon: ShoppingCart,
    },
    {
      title: 'Faturamento Total',
      value: formatCents(metrics.totalRevenueCents),
      detail: 'Pedidos pagos, em preparo e prontos para retirada',
      icon: DollarSign,
    },
    {
      title: 'Lucro Total',
      value: formatCents(metrics.totalProfitCents),
      detail: 'Estimado com base nos custos médios cadastrados',
      icon: TrendingUp,
    },
    {
      title: 'Faturamento do Estoque',
      value: formatCents(metrics.projectedInventoryRevenueCents),
      detail: 'Venda potencial do estoque atual pelo preco de tabela',
      icon: DollarSign,
    },
    {
      title: 'Lucro do Estoque',
      value: formatCents(metrics.projectedInventoryProfitCents),
      detail: 'Lucro potencial do estoque atual pelo custo medio',
      icon: BarChart3,
    },
    {
      title: 'Margem Média',
      value: `${metrics.avgProfitMarginPct}%`,
      detail: 'Margem de lucro média entre produtos com custo',
      icon: Percent,
    },
    {
      title: 'Total Investido',
      value: formatCents(metrics.totalCostInvestedCents),
      detail: 'Entradas de estoque registradas para revenda',
      icon: TrendingUp,
    },
  ] as const;

  return (
    <div className='space-y-8'>
      {/* KPI Cards */}
      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        {kpiCards.map(card => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className='min-w-0 space-y-2 rounded-2xl border border-border bg-card p-4 sm:p-5'
            >
              <div className='flex items-center gap-2 text-brand'>
                <Icon className='size-5 shrink-0' aria-hidden />
                <span className='text-xs font-semibold uppercase tracking-wide'>
                  {card.title}
                </span>
              </div>
              <p className='text-2xl font-semibold tabular-nums text-foreground'>
                {card.value}
              </p>
              <p className='text-xs text-muted-foreground'>{card.detail}</p>
            </div>
          );
        })}
      </div>

      {/* Rankings */}
      <div className='grid grid-cols-1 gap-6 lg:grid-cols-2'>
        {/* Most Sold */}
        <section className='min-w-0 space-y-4 rounded-2xl border border-border p-4 sm:p-5'>
          <div className='flex items-center gap-2'>
            <Trophy className='size-5 text-warning' aria-hidden />
            <h3 className='text-base font-semibold'>Mais Vendidos</h3>
          </div>

          {metrics.productRankBySales.length === 0 ? (
            <p className='text-sm text-muted-foreground'>
              Nenhuma venda registrada ainda.
            </p>
          ) : (
            <div className='space-y-2'>
              {metrics.productRankBySales.map((item, index) => (
                <div
                  key={item.product_id}
                  className='flex items-center gap-3 rounded-xl bg-muted-surface px-3 py-2.5'
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      index < 3
                        ? 'bg-warning-surface text-warning'
                        : 'bg-muted-surface text-muted-foreground'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className='flex-1 min-w-0'>
                    <p className='text-sm font-medium truncate'>
                      {item.product_name}
                    </p>
                    <p className='text-xs text-muted-foreground'>
                      {item.total_sold} vendido
                      {item.total_sold !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <span className='shrink-0 text-sm font-semibold tabular-nums'>
                    {formatCents(item.total_revenue_cents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Most Profitable */}
        <section className='min-w-0 space-y-4 rounded-2xl border border-border p-4 sm:p-5'>
          <div className='flex items-center gap-2'>
            <BarChart3 className='size-5 text-success' aria-hidden />
            <h3 className='text-base font-semibold'>Mais Lucrativos</h3>
          </div>
          <p className='text-xs text-muted-foreground'>
            Ordenado por margem de lucro, com desempate por lucro realizado.
          </p>

          {metrics.productRankByProfit.length === 0 ? (
            <p className='text-sm text-muted-foreground'>
              Cadastre custos para ver a margem de lucro.
            </p>
          ) : (
            <div className='space-y-2'>
              {metrics.productRankByProfit.map((item, index) => (
                <div
                  key={item.product_id}
                  className='flex items-center gap-3 rounded-xl bg-muted-surface px-3 py-2.5'
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      index < 3
                        ? 'bg-success-surface text-success'
                        : 'bg-muted-surface text-muted-foreground'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className='flex-1 min-w-0'>
                    <p className='text-sm font-medium truncate'>
                      {item.product_name}
                    </p>
                    <div className='flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground'>
                      <span>
                        Custo: {formatCents(item.weighted_avg_cost_cents)}
                      </span>
                      <span>→</span>
                      <span>Venda: {formatCents(item.sell_price_cents)}</span>
                    </div>
                  </div>
                  <div className='shrink-0 text-right'>
                    <p className='text-sm font-semibold text-success'>
                      {item.profit_margin_pct}% margem
                    </p>
                    <p className='text-xs tabular-nums text-muted-foreground'>
                      Lucro: {formatCents(item.total_profit_cents)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Cost per Product Table */}
      {metrics.costSummaries.length > 0 && (
        <section className='min-w-0 space-y-4'>
          <h3 className='text-base font-semibold'>Custo por Produto</h3>
          <div className='overflow-x-auto rounded-xl border border-border'>
            <table className='w-full text-sm'>
              <thead>
                <tr className='border-b border-border bg-muted/50'>
                  <th className='px-4 py-3 text-left font-medium text-muted-foreground'>
                    Produto
                  </th>
                  <th className='px-4 py-3 text-right font-medium text-muted-foreground'>
                    Preço Venda
                  </th>
                  <th className='px-4 py-3 text-right font-medium text-muted-foreground'>
                    Custo Médio
                  </th>
                  <th className='px-4 py-3 text-right font-medium text-muted-foreground'>
                    Margem
                  </th>
                  <th className='px-4 py-3 text-right font-medium text-muted-foreground'>
                    Estoque
                  </th>
                  <th className='px-4 py-3 text-right font-medium text-muted-foreground'>
                    Total Investido
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.costSummaries.map(item => (
                  <tr
                    key={item.product_id}
                    className='border-b border-border last:border-0'
                  >
                    <td className='px-4 py-3 font-medium'>
                      {item.product_name}
                    </td>
                    <td className='px-4 py-3 text-right tabular-nums'>
                      {formatCents(item.product_price_cents)}
                    </td>
                    <td className='px-4 py-3 text-right tabular-nums'>
                      {formatCents(item.weighted_avg_cost_cents)}
                    </td>
                    <td className='px-4 py-3 text-right'>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          item.profit_margin_pct >= 50
                            ? 'bg-success-surface text-success'
                            : item.profit_margin_pct >= 20
                              ? 'bg-warning-surface text-warning'
                              : 'bg-danger-surface text-danger'
                        }`}
                      >
                        {item.profit_margin_pct}%
                      </span>
                    </td>
                    <td className='px-4 py-3 text-right tabular-nums'>
                      {item.stock_quantity} un.
                    </td>
                    <td className='px-4 py-3 text-right tabular-nums text-muted-foreground'>
                      {formatCents(item.total_invested_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * The forecast block's words (Step163): one line per stock with its balance,
 * the stock/countdown line under it, and the hover that explains the row.
 */

export function forecastRowLine(name: string, produced: number, consumed: number): string {
  return `${name} +${produced}/-${consumed} par tick`;
}

export function forecastStockLine(stock: number, netText: string, remaining: string): string {
  return `stock ${stock} · net ${netText}${remaining}`;
}

export function forecastRowTitle(): string {
  return "Clic : montrer les bâtiments contributeurs";
}

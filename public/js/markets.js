// Synthetic markets RippleFX offers. Digit contracts settle on the last digit of these prices.
export const MARKETS = [
  { symbol: '1HZ100V', name: 'Volatility 100 (1s)', note: 'A tick every second, most movement' },
  { symbol: '1HZ75V', name: 'Volatility 75 (1s)', note: 'A tick every second' },
  { symbol: '1HZ50V', name: 'Volatility 50 (1s)', note: 'A tick every second' },
  { symbol: '1HZ25V', name: 'Volatility 25 (1s)', note: 'A tick every second' },
  { symbol: '1HZ10V', name: 'Volatility 10 (1s)', note: 'A tick every second, calmest' },
  { symbol: 'R_100', name: 'Volatility 100', note: 'A tick every 2 seconds' },
  { symbol: 'R_75', name: 'Volatility 75', note: 'A tick every 2 seconds' },
  { symbol: 'R_50', name: 'Volatility 50', note: 'A tick every 2 seconds' },
  { symbol: 'R_25', name: 'Volatility 25', note: 'A tick every 2 seconds' },
  { symbol: 'R_10', name: 'Volatility 10', note: 'A tick every 2 seconds' },
];
export const marketName = (sym) => {
  const m = MARKETS.find((x) => x.symbol === sym);
  return m ? m.name.replace('Volatility', 'Vol') : sym;
};

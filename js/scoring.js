// 点数と表示文言の計算（DOM・Google APIに依存しない）

export function scoreFor(km) {
  if (km <= 0.05) return 5000;
  return Math.round(5000 * Math.exp(-km / 7.2));
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)}m`;
  return `${km.toFixed(1)}km`;
}

export function resultMessage(total) {
  if (total >= 20000) return '川内村マスター！';
  if (total >= 12000) return 'なかなかの川内村通';
  if (total >= 5000) return 'もう少し！また挑戦してね';
  return 'また川内村に遊びに来てね';
}

// Choose an available Aim from the original engines only. The caller keeps
// Caliper, Power and Spin attached to the Excel result.
export function selectBaselineAim(excel, c, preferred) {
  const fromExcel = !excel.error && Number.isFinite(excel.aim?.aimDegrees)
    ? {engine:'excel',aim:excel.aim.aimDegrees,side:excel.aim.side,source:excel.source} : null;
  const fromC = c && !c.error && Number.isFinite(c.aim) ? {...c,engine:'c'} : null;
  return preferred==='c' ? fromC ?? fromExcel : fromExcel ?? fromC;
}

// Integer inputs express audience counts, basis point rates and minor currency units.
export function projectRevenue(input) {
  const limits = {
    players:100000000,conversionBps:10000,adParticipationBps:10000,purchasesPerPayer:1000,
    impressionsPerAdPlayer:10000,purchaseMinorUnits:100000000,bidPerThousandMinorUnits:100000000,
    storeFeeBps:10000,adFeeBps:10000,expensesMinorUnits:1000000000000
  };
  if (!input || typeof input.currency !== 'string' || !/^[A-Z]{3}$/.test(input.currency))
    throw Error('Specify a single three-letter currency for the scenario.');
  for (const [key,max] of Object.entries(limits)) {
    if (!Number.isSafeInteger(input[key]) || input[key] < 0 || input[key] > max) throw Error('Invalid projection input: '+key+'.');
  }
  const n = key=>BigInt(input[key]);
  const rate = 10000n;
  // Both streams use one denominator for fees and rounding.
  const denominator = rate*rate*1000n;
  const purchase = n('players')*n('conversionBps')*n('purchasesPerPayer')*n('purchaseMinorUnits')*1000n;
  const ads = n('players')*n('adParticipationBps')*n('impressionsPerAdPlayer')*n('bidPerThousandMinorUnits');
  const gross = (purchase+ads)*rate;
  const fees = purchase*n('storeFeeBps')+ads*n('adFeeBps');
  const net = gross-fees-n('expensesMinorUnits')*denominator;
  const rounded = numerator=>{
    const roundedAbsolute = ((numerator < 0n ? -numerator : numerator)+denominator/2n)/denominator;
    const amount = numerator < 0n ? -roundedAbsolute : roundedAbsolute;
    if (amount > BigInt(Number.MAX_SAFE_INTEGER) || amount < BigInt(Number.MIN_SAFE_INTEGER)) throw Error('Projection exceeds safe output range.');
    return Number(amount);
  };
  return {kind:'hypothetical projection',currency:input.currency,purchaseGrossMinorUnits:rounded(purchase*rate),
    advertisingGrossMinorUnits:rounded(ads*rate),grossMinorUnits:rounded(gross),
    estimatedFeesMinorUnits:rounded(fees),expensesMinorUnits:input.expensesMinorUnits,netMinorUnits:rounded(net)};
}

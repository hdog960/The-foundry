// Reference transition for non-commercial rewards. Only the game may decide which
// claims are eligible. Persist the returned state and receipt together before acknowledgement.
export function applyGameplayReward(state, { claimId, itemId, amount }, inventoryLimit) {
  const id = value=>typeof value === 'string' && /^[a-z][a-z0-9.-]{0,79}$/.test(value);
  const amountValid = value=>Number.isSafeInteger(value) && value>0;
  if (!id(claimId)||!id(itemId)||!amountValid(amount)||!amountValid(inventoryLimit) ||
      !state || !Array.isArray(state.receipts) || !Array.isArray(state.items))
    throw Error('Invalid gameplay reward request or state.');
  const receipts = new Map(), items = new Map();
  for (const receipt of state.receipts) {
    if (!id(receipt.claimId) || !id(receipt.itemId) || !amountValid(receipt.amount) || receipts.has(receipt.claimId))
      throw Error('Invalid gameplay reward receipt.');
    receipts.set(receipt.claimId,receipt);
  }
  for (const item of state.items) {
    if (!id(item.id) || !amountValid(item.amount) || items.has(item.id)) throw Error('Invalid inventory item.');
    items.set(item.id,item.amount);
  }
  const receipt = receipts.get(claimId);
  if (receipt) {
    if (receipt.itemId!==itemId || receipt.amount!==amount) throw Error('Conflicting retry for gameplay reward.');
    return {status:'already-claimed',state};
  }
  let remaining = inventoryLimit-amount;
  for (const quantity of items.values()) remaining -= quantity;
  if (remaining<0) return {status:'inventory-full',state};
  items.set(itemId,(items.get(itemId) ?? 0)+amount);
  return {status:'awarded',state:{...state,
    items:[...items].map(([id,amount])=>({id,amount})),receipts:[...state.receipts,{claimId,itemId,amount}]}};
}

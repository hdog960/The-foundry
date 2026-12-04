import { randomUUID } from 'node:crypto';
import { identifier } from './purchases.mjs';

const completionStates = new Set(['completed','cancelled','skipped','failed']);
const dayMs = 86400000;

export function rewardedSessions({mode = 'disabled', app, account, slots, verify, now = Date.now}) {
  if (!identifier(app) || !identifier(account) || !['disabled','sandbox'].includes(mode) ||
      !Array.isArray(slots) || slots.length > 100) throw Error('Invalid rewarded configuration.');
  if (mode === 'sandbox' && typeof verify !== 'function') throw Error('Sandbox rewards require a verifier.');
  const policies = new Map(), sessions = new Map(), awards = new Map();
  for (const policy of slots) {
    if (!identifier(policy?.id) || !identifier(policy.reward) || policies.has(policy.id) ||
        !Number.isInteger(policy.dailyCap) || policy.dailyCap < 1 || policy.dailyCap > 100 ||
        !Number.isInteger(policy.timeoutMs) || policy.timeoutMs < 1000 || policy.timeoutMs > 600000)
      throw Error('Invalid rewarded placement.');
    const {id,reward,dailyCap,timeoutMs} = policy;
    policies.set(id,{reward,dailyCap,timeoutMs});
  }
  let highWater = 0;
  function trustedTime() {
    const time = now();
    if (!Number.isSafeInteger(time) || time < highWater || time < 0) return null;
    highWater = time;
    return time;
  }
  function remaining(policy, slot, timestamp) {
    const key = slot+'\0'+Math.floor(timestamp/dayMs);
    return {key,count:Math.max(0,policy.dailyCap-(awards.get(key) ?? 0))};
  }
  function preview(slot) {
    const policy = policies.get(slot);
    if (!policy) throw Error('Unknown rewarded placement.');
    return {slot,reward:policy.reward,enabled:mode === 'sandbox',dailyCap:policy.dailyCap};
  }

  function begin(slot, {playerInitiated,consent,available} = {}) {
    if (mode === 'disabled') return {result:'disabled'};
    const policy = policies.get(slot);
    if (!policy) throw Error('Unknown rewarded placement.');
    if (playerInitiated !== true || consent !== true) return {result:'permission-required'};
    if (available !== true) return {result:'unavailable'};
    const issuedAt = trustedTime();
    if (issuedAt === null) return {result:'invalid-clock'};
    if (!remaining(policy,slot,issuedAt).count) return {result:'daily-cap'};
    if (issuedAt > Number.MAX_SAFE_INTEGER-policy.timeoutMs) return {result:'invalid-clock'};
    const request = randomUUID();
    sessions.set(request,{slot,status:'pending',expiresAt:issuedAt+policy.timeoutMs});
    return {result:'started',request,reward:policy.reward,expiresAt:issuedAt+policy.timeoutMs};
  }

  async function complete(request, assertion) {
    if (mode === 'disabled') return {result:'disabled'};
    const session = sessions.get(request);
    if (!session) return {result:'unknown-request'};
    if (session.status !== 'pending') return {result:'duplicate',status:session.status};
    let claim;
    try { claim = await verify(assertion); } catch { return {result:'verification-failed'}; }
    if (!claim || claim.request !== request || claim.account !== account || claim.app !== app ||
      claim.slot !== session.slot || claim.environment !== 'sandbox' || !completionStates.has(claim.status))
      return {result:'verification-failed'};
    if (session.status !== 'pending') return {result:'duplicate',status:session.status};
    const time = trustedTime();
    if (time === null) return {result:'invalid-clock'};
    if (time >= session.expiresAt) session.status = 'timed-out';
    else if (claim.status !== 'completed') session.status = claim.status;
    else {
      const policy = policies.get(session.slot);
      const bucket = remaining(policy,session.slot,time);
      if (!bucket.count) session.status = 'daily-cap';
      else {
        session.status = 'awarded';
        awards.set(bucket.key,(awards.get(bucket.key) ?? 0)+1);
        session.receipt = {request,reward:policy.reward,grantedAt:time};
      }
    }
    return {result:session.status,receipt:session.receipt ? {...session.receipt} : undefined};
  }
  return {preview,begin,complete,recover:request=>sessions.has(request) && sessions.get(request).receipt ?
    {...sessions.get(request).receipt} : null};
}

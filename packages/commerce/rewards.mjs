import { randomUUID } from 'node:crypto';
import { identifier } from './purchases.mjs';
import { commerceState, trustedTimestamp } from './state.mjs';

const completionStates = new Set(['completed','cancelled','skipped','failed']);
const dayMs = 86400000;

export function rewardedSessions({mode = 'disabled', app, account, slots, verify, now = Date.now, store}) {
  if (!identifier(app) || !identifier(account) || !['disabled','sandbox'].includes(mode) ||
      !Array.isArray(slots) || slots.length > 100) throw Error('Invalid rewarded configuration.');
  if (mode === 'sandbox' && typeof verify !== 'function') throw Error('Sandbox rewards require a verifier.');
  const policies = new Map();
  const state = commerceState(store,['rewarded',app,account],{sessions:{},awards:{},highWater:null});
  for (const policy of slots) {
    if (!identifier(policy?.id) || !identifier(policy.reward) || policies.has(policy.id) ||
        !Number.isInteger(policy.dailyCap) || policy.dailyCap < 1 || policy.dailyCap > 100 ||
        !Number.isInteger(policy.timeoutMs) || policy.timeoutMs < 1000 || policy.timeoutMs > 600000)
      throw Error('Invalid rewarded placement.');
    const {id,reward,dailyCap,timeoutMs} = policy;
    policies.set(id,{reward,dailyCap,timeoutMs});
  }
  const clock = draft=>trustedTimestamp(draft,now(),0,Number.MAX_SAFE_INTEGER);
  function remaining(draft, policy, slot, timestamp) {
    const key = slot+'\0'+Math.floor(timestamp/dayMs);
    return {key,count:Math.max(0,policy.dailyCap-(draft.awards[key] ?? 0))};
  }
  function sessionFor(draft, request) {
    return typeof request === 'string' && Object.hasOwn(draft.sessions,request) ? draft.sessions[request] : null;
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
    return state.update(draft=>{
      const issuedAt = clock(draft);
      if (issuedAt === null || issuedAt > Number.MAX_SAFE_INTEGER-policy.timeoutMs) return {result:'invalid-clock'};
      if (!remaining(draft,policy,slot,issuedAt).count) return {result:'daily-cap'};
      const request = randomUUID();
      const expiresAt = issuedAt+policy.timeoutMs;
      draft.sessions[request] = {slot,status:'pending',expiresAt};
      return {result:'started',request,reward:policy.reward,expiresAt};
    });
  }

  async function complete(request, assertion) {
    if (mode === 'disabled') return {result:'disabled'};
    const session = sessionFor(state.read(),request);
    if (!session) return {result:'unknown-request'};
    if (session.status !== 'pending') return {result:'duplicate',status:session.status};
    let claim;
    try { claim = await verify(assertion); } catch { return {result:'verification-failed'}; }
    if (!claim || claim.request !== request || claim.account !== account || claim.app !== app ||
      claim.slot !== session.slot || claim.environment !== 'sandbox' || !completionStates.has(claim.status))
      return {result:'verification-failed'};
    return state.update(draft=>{
      const current = sessionFor(draft,request);
      if (current.status !== 'pending') return {result:'duplicate',status:current.status};
      const time = clock(draft);
      if (time === null) return {result:'invalid-clock'};
      if (time >= current.expiresAt) current.status = 'timed-out';
      else if (claim.status !== 'completed') current.status = claim.status;
      else {
        const policy = policies.get(current.slot);
        if (!policy) return {result:'unavailable'};
        const bucket = remaining(draft,policy,current.slot,time);
        if (!bucket.count) current.status = 'daily-cap';
        else {
          current.status = 'awarded';
          draft.awards[bucket.key] = (draft.awards[bucket.key] ?? 0)+1;
          current.receipt = {request,reward:policy.reward,grantedAt:time};
        }
      }
      return {result:current.status,receipt:current.receipt ? {...current.receipt} : undefined};
    });
  }
  return {preview,begin,complete,recover(request) {
    return mode === 'sandbox' ? sessionFor(state.read(),request)?.receipt ?? null : null;
  }};
}

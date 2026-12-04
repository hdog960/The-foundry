import { identifier } from './purchases.mjs';
import { commerceState, trustedTimestamp } from './state.mjs';

const dayMs = 86400000;
const monthPattern = /^(?:19|20|21)\d\d-(?:0[1-9]|1[0-2])$/;

function monthAt(first, offset) {
  const [year,month] = first.split('-').map(Number);
  return new Date(Date.UTC(year,month-1+offset,1)).toISOString().slice(0,7);
}

function timezoneFormatter(zone) {
  if (typeof zone !== 'string' || !/^[A-Za-z][A-Za-z0-9_+/-]{0,63}$/.test(zone))
    throw Error('Schedule requires an IANA time zone.');
  return new Intl.DateTimeFormat('en-ca',{timeZone:zone,calendar:'gregory',numberingSystem:'latn',
    year:'numeric',month:'2-digit',day:'2-digit'});
}

function localDate(formatter, epochMs) {
  const date = Object.fromEntries(formatter.formatToParts(epochMs).map(p=>[p.type,p.value]));
  return date.year+'-'+date.month+'-'+date.day;
}

function firstLocalInstant(date, formatter) {
  const middle = Date.parse(date+'T00:00:00Z');
  let lo = middle - 2*dayMs, hi = middle + 2*dayMs;
  while (lo < hi) {
    const candidate = Math.floor((lo+hi)/2);
    if (localDate(formatter,candidate) < date) lo = candidate+1;
    else hi = candidate;
  }
  if (localDate(formatter,lo) !== date) throw Error('Release date does not exist in the configured time zone.');
  return lo;
}

export function compileSeasons(input) {
  if (!input || typeof input.firstMonth !== 'string' || !monthPattern.test(input.firstMonth) ||
      !Array.isArray(input.releases) || input.releases.length < 24 || input.releases.length > 120 ||
      typeof input.archiveClaims !== 'boolean') throw Error('Specify 24–120 contiguous monthly releases and an explicit archive-claim policy.');
  const formatter = timezoneFormatter(input.timeZone);
  const ids = new Set();
  const releases = input.releases.map((release,index)=>{
    const month = monthAt(input.firstMonth,index);
    const maxDay = new Date(Date.parse(monthAt(month,1)+'-01T00:00:00Z')-dayMs).getUTCDate();
    if (release?.month !== month || !Number.isInteger(release.day) || release.day < 1 || release.day > maxDay ||
        !identifier(release.id) || ids.has(release.id) || !Array.isArray(release.free) || !release.free.length ||
        !Array.isArray(release.premium) || (release.premium.length > 0 && !identifier(release.premiumEntitlement)))
      throw Error('Invalid or missing release for '+month+'.');
    ids.add(release.id);
    const rewards = new Map();
    for (const track of ['free','premium']) {
      if (release[track].length > 100) throw Error('Too many rewards on a release track.');
      let previousXp = -1;
      for (const milestone of release[track]) {
        if (!identifier(milestone?.id) || rewards.has(milestone.id) ||
            !Number.isSafeInteger(milestone.xp) || milestone.xp <= previousXp ||
            !identifier(milestone.reward)) throw Error('Invalid reward milestone for '+month+'.');
        previousXp = milestone.xp;
        rewards.set(milestone.id,{xp:milestone.xp,reward:milestone.reward,track});
      }
    }
    const releaseDate = month+'-'+String(release.day).padStart(2,'0');
    return {id:release.id,month,releaseDate,opensAt:firstLocalInstant(releaseDate,formatter),rewards,
      premiumEntitlement:release.premiumEntitlement};
  });
  const endsAt = firstLocalInstant(monthAt(input.firstMonth,releases.length)+'-01',formatter);
  return {releases,endsAt,timeZone:input.timeZone,archiveClaims:input.archiveClaims};
}

export function viewSeason(schedule, epochMs) {
  if (!Number.isSafeInteger(epochMs) || Math.abs(epochMs) > 8640000000000000) throw Error('Expected a trusted UTC timestamp in milliseconds.');
  const available = schedule.releases.filter(release=>release.opensAt <= epochMs);
  const active = epochMs < schedule.endsAt ? available.at(-1)?.id ?? null : null;
  return {active,archived: available.filter(release=>release.id !== active).map(release=>release.id)};
}

export function simulateSeasons(input) {
  const schedule = compileSeasons(input);
  const checks = schedule.releases.map((release,index)=>{
    const before = viewSeason(schedule,release.opensAt-1), after = viewSeason(schedule,release.opensAt);
    const pass = before.active === (schedule.releases[index-1]?.id ?? null) &&
      after.active === release.id && after.archived.length === index;
    return {id:release.id,opensAt:new Date(release.opensAt).toISOString(),localDate:release.releaseDate,pass};
  });
  const closing = viewSeason(schedule,schedule.endsAt);
  return {mode:'offline calendar fixture',pass:checks.every(c=>c.pass) && closing.active === null &&
    closing.archived.length === checks.length,timeZone:schedule.timeZone,checks,closing};
}

// Progress and entitlement lookup belong to the host, independently of gameplay save imports.
export function seasonClaims(schedule, {now, progress, owns, store, app, account}) {
  if ([now,progress,owns].some(value=>typeof value !== 'function')) throw Error('Season claims require trusted clock, progress and ownership sources.');
  if (store && (!identifier(app) || !identifier(account))) throw Error('Stored season claims require an app and account.');
  const state = commerceState(store,['seasons',app,account],{receipts:{},highWater:null});
  const clock = draft=>trustedTimestamp(draft,now(),-8640000000000000,8640000000000000);
  async function claim(seasonId,milestoneId) {
    const season = schedule.releases.find(release=>release.id === seasonId);
    const milestone = season?.rewards.get(milestoneId);
    if (!milestone) return {result:'unknown-milestone'};
    const key = seasonId+'\0'+milestoneId;
    const previous = state.read().receipts[key];
    if (previous) return {result:'duplicate',receipt:{...previous}};
    const start = state.update(clock);
    if (start === null) return {result:'clock-unavailable'};
    const xp = await progress(seasonId);
    if (!Number.isSafeInteger(xp) || xp < milestone.xp) return {result:'progress-required'};
    if (milestone.track === 'premium' && await owns(season.premiumEntitlement) !== true) return {result:'entitlement-required'};
    return state.update(draft=>{
      const concurrent = draft.receipts[key];
      if (concurrent) return {result:'duplicate',receipt:{...concurrent}};
      const at = clock(draft);
      if (at === null) return {result:'clock-unavailable'};
      const view = viewSeason(schedule,at);
      if (view.active !== seasonId && !(schedule.archiveClaims && view.archived.includes(seasonId)))
        return {result:'season-unavailable'};
      const receipt = {seasonId,milestoneId,reward:milestone.reward,grantedAt:at};
      draft.receipts[key] = receipt;
      return {result:'awarded',receipt:{...receipt}};
    });
  }
  return {
    claim,
    view(){
      return state.update(draft=>{
        const at = clock(draft);
        if (draft.highWater === null) return {active:null,archived:[],readOnly:true};
        return {...viewSeason(schedule,at ?? draft.highWater),readOnly:at === null};
      });
    }
  };
}

const requiredGates = Object.freeze({
  'physical-android':'Physical Android device qualification',
  'physical-ios':'Physical iPhone qualification',
  'storekit-sandbox':'App Store Connect StoreKit sandbox',
  'play-billing-sandbox':'Google Play Billing licensed tester',
  'rewarded-ad-provider':'Designated rewarded-ad provider and server verification'
});

export function assessExternalQualification(record) {
  const ids = Object.keys(requiredGates);
  if (record?.formatVersion !== 1 || !Array.isArray(record.gates) ||
      record.gates.length !== ids.length || new Set(record.gates.map(gate=>gate?.id)).size !== ids.length)
    throw Error('External qualification records are missing or duplicated.');
  const gates = record.gates.map(entry=>{
    if (!entry || !Object.hasOwn(requiredGates,entry.id) || !['blocked','pending','accepted'].includes(entry.status))
      throw Error('Unknown external qualification record.');
    if (entry.status === 'accepted' && (!Array.isArray(entry.evidence) || !entry.evidence.some(value=>
      typeof value === 'string' && value.trim().length > 0))) throw Error('Accepted external qualification requires evidence.');
    return {id:entry.id,name:requiredGates[entry.id],status:entry.status};
  });
  return {scope:'game-deployment',pass:gates.every(gate=>gate.status==='accepted'),gates};
}

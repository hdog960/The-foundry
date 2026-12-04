// Delta debugging removes optional actions while preserving one exact failure.
export async function reduceReplay(actions, execute, {maxAttempts = 12} = {}) {
  if (!Array.isArray(actions) || actions.length > 64 || !Number.isInteger(maxAttempts) || maxAttempts < 2)
    throw Error('Invalid replay reduction budget.');
  const attempts = [];
  const run = async steps => {
    const result = await execute(steps);
    const signature = result.pass === false && !result.setupError && result.runtimeErrors === 0 && !result.rejectedPromises ?
      JSON.stringify([result.expected,result.actual]) : null;
    attempts.push({steps:[...steps],pass:result.pass,signature,elapsedMs:result.elapsedMs});
    return {result,signature};
  };
  const baseline = await run(actions);
  if (baseline.signature === null) return {reproduced:false,attempts,initial:baseline.result};
  let retained = [...actions], chunks = 2;
  while (retained.length && attempts.length < maxAttempts-1) {
    const size = Math.ceil(retained.length/chunks);
    let changed = false;
    for (let at=0;at<retained.length && attempts.length<maxAttempts-1;at+=size) {
      const candidate = retained.slice(0,at).concat(retained.slice(at+size));
      if ((await run(candidate)).signature !== baseline.signature) continue;
      retained = candidate;
      chunks = Math.max(2,chunks-1);
      changed = true;
      break;
    }
    if (changed) continue;
    if (chunks >= retained.length) break;
    chunks = Math.min(retained.length,chunks*2);
  }
  const final = await run(retained);
  return {reproduced:final.signature === baseline.signature,originalActions:actions,retainedActions:retained,
    removed:actions.length-retained.length,attempts,result:final.result};
}

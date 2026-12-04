import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assessExternalQualification } from '../packages/command/external-qualification.mjs';

const releaseRecord = JSON.parse(readFileSync(new URL('../docs/RELEASE_QUALIFICATION.json', import.meta.url)));
test('representative toolkit qualification leaves independent external release gates intact',()=>{
  const record = {...releaseRecord, gates:releaseRecord.gates.map(gate => ({...gate, status:'blocked'}))};
  const external = assessExternalQualification(record);
  assert.equal(external.scope,'game-deployment');
  assert.equal(external.pass,false);
  assert.equal(external.gates.length,5);
  assert.throws(()=>assessExternalQualification({...record,gates:record.gates.slice(1)}),/missing/);
  const accepted = record.gates.map(gate=>({...gate,status:'accepted'}));
  assert.throws(()=>assessExternalQualification({...record,gates:accepted}),/requires evidence/);
  assert.equal(assessExternalQualification({...record,gates:accepted.map(gate=>
    ({...gate,evidence:['verified fixture receipt']}))}).pass,true);
});

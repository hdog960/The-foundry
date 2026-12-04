import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as cli from '../packages/content/cli.mjs';
import {inspectDialogue} from '../packages/content/dialogue.mjs';
import {readFileSync} from 'node:fs';

const path = new URL('../examples/content/branching-dialogue.json',import.meta.url);
const source = JSON.parse(readFileSync(path,'utf8'));

test('dialogue checks all available paths through flag changes, optional retries and terminal outcomes',async()=>{
  const result = await cli.run(['dialogue',path]);
  assert.equal(result.pass,true);
  assert.deepEqual(result.reachableOutcomes,['ending:declined','ending:helped']);
  assert.equal(result.visitedStates,4);
  assert.equal(result.localization.entries['line.retry'],'You can make this right.');
  assert.equal(result.localization.locale,'en');
});

test('dialogue identifies impossible conditional choices, missing strings and branches with no exit',async()=>{
  const broken = structuredClone(source);
  const retry = broken.nodes.find(node=>node.id === 'retry');
  retry.choices[0].when = {all:['trusted'],none:[]};
  retry.line = 'line.missing';
  const result = inspectDialogue(broken);
  assert.equal(result.pass,false);
  assert.ok(result.issues.some(issue=>issue.code === 'missing-text' && issue.target === 'line.missing'));
  assert.ok(result.issues.some(issue=>issue.code === 'trapped-state' && issue.id === 'retry'));
  assert.ok(result.issues.some(issue=>issue.code === 'unreachable-choice' && issue.id === 'retry'));
  assert.ok(result.issues.some(issue=>issue.code === 'unreachable-required-outcome' && issue.id === 'ending:helped'));
});

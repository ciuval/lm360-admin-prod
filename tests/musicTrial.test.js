import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { changeChoice, choices, emptyRoom, groups, labels, makeReply, questions, address } from "../src/features/musicTrial/trial.js";
import { qualityTone, melodyNotes } from "../src/lib/stanza360Melody.js";

test("the public trial uses the twenty real qualities with two separate voices", () => {
  assert.equal(choices.length, 20);
  assert.equal(new Set(choices.map(id=>labels[id])).size, 20);
  for (const id of choices) for (const group of groups) assert.ok(qualityTone(group,id)>0);
});

test("no more than five per group, no duplicates, and no edits to an earlier state", () => {
  const initial = emptyRoom();
  let room = initial;
  for (const group of groups) for (const id of choices) room=changeChoice(room,group,id);
  assert.deepEqual(initial, emptyRoom());
  for(const group of groups) assert.deepEqual(room[group], choices.slice(0,5));
  assert.equal(melodyNotes(room).length,10);
  assert.equal(changeChoice(room,"private","calmo"),room);
  assert.equal(changeChoice(room,groups[0],"unknown"),room);
});

test("changing order modifies only the corresponding part of the melody", () => {
  let room = emptyRoom();
  for(const group of groups) for (const id of choices.slice(0,5)) room=changeChoice(room,group,id);
  const old=melodyNotes(room);
  const reduced=changeChoice(room,groups[0],choices[0]);
  assert.deepEqual(melodyNotes(reduced),[]);
  const updated=melodyNotes(changeChoice(reduced,groups[0],choices[0]));
  assert.notDeepEqual(updated.slice(0,5),old.slice(0,5));
  assert.deepEqual(updated.slice(5),old.slice(5));
});

test("no mail draft without at least one valid answer", () => {
  for(const a of [null, [], [9,-2], ["0","free text"], [undefined,{},true]]) assert.equal(makeReply(a),null);
});

test("each single answer yields one correctly encoded Italian question and answer", () => {
  for(const [i,[q,opts]] of questions.entries()) for(const [j,label] of opts.entries()){
    const data=[];data[i]=j;
    const draft=makeReply(data);
    const url=new URL(draft.href);
    assert.equal(url.protocol,"mailto:");
    assert.equal(url.pathname,address);
    assert.deepEqual([...url.searchParams.keys()],["subject","body"]);
    assert.equal(url.searchParams.get("body"),draft.body);
    assert.equal(url.searchParams.get("subject"),draft.subject);
    assert.ok(draft.body.includes(q+" "+label));
    assert.equal(questions.filter(([line])=>draft.body.includes(line)).length,1);
  }
});

test("only fixed feedback options reach email, never the chosen qualities or extra fields", () => {
  const draft=makeReply([2,0,1,"extra"]);
  assert.equal(questions.filter(([q])=>draft.body.includes(q)).length,3);
  assert.ok(!draft.body.includes("extra"));
  assert.ok(!draft.body.includes("http"));
  assert.equal(makeReply([2,0,1,{}]).href,draft.href);
  assert.equal(makeReply([1,"not an option\r\ncc=test",0]).href,makeReply([1,null,0]).href);
});

test("the musical and feedback components have no storage or backend integration", () => {
  for(const name of ["trial.js","MusicTrial.jsx","Feedback.jsx","Sky.jsx"]) {
    const source=readFileSync(new URL("../src/features/musicTrial/"+name,import.meta.url),"utf8");
    assert.doesNotMatch(source,/console\.|supabase|localStorage|sessionStorage|document\.cookie|fetch\(|sendBeacon|analytics|XMLHttpRequest|track\(/i);
  }
});

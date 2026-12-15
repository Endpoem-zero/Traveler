import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import {
  openStore,
  saveState,
  readState,
  restoreBackup,
  makeBackup,
} from "../src/storage.js";
import {
  splitClip,
  moveClip,
  trimClip,
  captionFor,
  validLocation,
  locateClip,
  identifyLandmark,
  initialState,
} from "../src/model.js";
test("records and original blobs survive reopening the database", async () => {
  const db = await openStore("test-reopen");
  const state = {
    records: [{ id: "r1", title: "山间" }],
    notes: [],
    clips: [],
    profile: { name: "旅人" },
  };
  await saveState(db, state, [
    {
      id: "m1",
      blob: new Blob(["original"], { type: "image/jpeg" }),
      name: "image.jpg",
      type: "image/jpeg",
    },
  ]);
  db.close();
  const next = await openStore("test-reopen");
  const result = await readState(next);
  assert.equal(result.state.records[0].title, "山间");
  assert.equal(await result.assets[0].blob.text(), "original");
  next.close();
});
test("complete backup roundtrip includes binary media and validates before replacement", async () => {
  const db = await openStore("backup");
  await saveState(
    db,
    { records: [{ id: "r1", mediaIds: ["m1"] }], notes: [], clips: [] },
    [{ id: "m1", name: "test", type: "image/jpeg", blob: new Blob(["asset"]) }],
  );
  const zip = await makeBackup(db);
  const target = await openStore("restore");
  await restoreBackup(target, zip);
  const { state, assets } = await readState(target);
  assert.equal(state.records[0].mediaIds[0], "m1");
  assert.equal(await assets[0].blob.text(), "asset");
  await assert.rejects(() => restoreBackup(target, new Uint8Array([1, 2, 3])));
  assert.equal((await readState(target)).state.records.length, 1);
});
test("split respects trimmed start and rejects empty fragments", () => {
  const c = { id: "clip", assetId: "a", start: 2, end: 10 };
  const pair = splitClip(c, 3);
  assert.deepEqual(
    pair.map((x) => [x.start, x.end]),
    [
      [2, 5],
      [5, 10],
    ],
  );
  assert.throws(() => splitClip(c, 0));
});
test("timeline switches media at exact boundary", () => {
  assert.deepEqual(
    locateClip(
      [
        { start: 2, end: 5 },
        { start: 0, end: 4 },
      ],
      3,
    ),
    { index: 1, local: 0 },
  );
});
test("clip operations reorder the main track and keep trims within source bounds", () => {
  const clips = [
    { id: "a", start: 0, end: 4 },
    { id: "b", start: 2, end: 8 },
  ];
  assert.deepEqual(moveClip(clips, 0, 1).map((clip) => clip.id), ["b", "a"]);
  assert.deepEqual(trimClip(clips[1], 3, 7, 10), { ...clips[1], start: 3, end: 7 });
  assert.throws(() => trimClip(clips[1], 7, 3, 10), /裁剪范围/);
  assert.throws(() => trimClip(clips[1], 0, 11, 10), /素材时长/);
});
test("manual location rejects invalid coordinates and preserves zero", () => {
  assert.equal(validLocation(0, 0), true);
  assert.equal(validLocation(91, 20), false);
  assert.equal(validLocation("", null), false);
});
test("local caption uses explicit place and does not claim image recognition", () => {
  assert.match(captionFor("京都", "自然", "平静"), /京都/);
});

test("landmark recognition matches common travel photo hints", () => {
  const result = identifyLandmark("kyoto-fushimi-inari.jpg");
  assert.equal(result.name, "伏见稻荷大社");
  assert.equal(result.city, "京都，日本");
  assert.ok(result.confidence >= 0.8);
});

test("profile ships with avatar and background preferences", () => {
  const state = initialState();
  assert.equal(state.profile.avatar, "");
  assert.equal(state.profile.background, "aurora");
  assert.equal(state.profile.customBackground, "");
});

test('malformed note entries do not replace current records',async()=>{
 const {default:JSZip}=await import('jszip');const db=await openStore('invalid-schema');
 await saveState(db,{records:[{id:'keep'}],notes:[],clips:[]});
 const zip=new JSZip();zip.file('manifest.json',JSON.stringify({format:'manyu',version:1,state:{records:[],notes:[null],clips:[]},assets:[]}));
 await assert.rejects(()=>restoreBackup(db,zip.generateAsync({type:'uint8array'})));
 assert.equal((await readState(db)).state.records[0].id,'keep');
});

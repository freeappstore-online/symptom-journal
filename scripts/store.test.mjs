import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyDiary,
  mergeDiaryBackup,
  loadDiary,
  saveDiary,
  validateDiary,
  profileEntries,
  STORAGE_KEY,
} from "../web/src/store.ts";
const profile = { id: "alice", name: "Alice", age: 28, sex: "female" };
const entry = {
  id: "e1",
  profileId: "alice",
  symptom: "Aching",
  severity: 4,
  occurredAt: "2026-11-03T08:00:00Z",
  duration: "45 minutes",
  notes: "After work",
  location: {
    region: "Left shoulder",
    illustration: "adult-female",
    view: "front",
    mode: "both",
    center: { x: 50, y: 40 },
    spot: { x: 60, y: 50 },
    width: 25,
    height: 30,
  },
};
const diary = () =>
  structuredClone({
    version: 1,
    profiles: [profile, { ...profile, id: "bob", name: "Bob" }],
    entries: [entry, { ...entry, id: "e2", profileId: "bob" }],
  });
function memory() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
}
test("profiles and complete location geometry survive reload", () => {
  const s = memory();
  assert.deepEqual(loadDiary(s).diary, emptyDiary());
  saveDiary(s, diary(), null);
  assert.deepEqual(loadDiary(s).diary, diary());
});
test("histories remain isolated by immutable profile ID", () => {
  assert.deepEqual(profileEntries(diary(), "alice"), [entry]);
  const edited = diary();
  edited.profiles[0].name = "Renamed";
  assert.deepEqual(profileEntries(edited, "alice"), [entry]);
});
test("corrupt or unsupported data is rejected without erasing it", () => {
  const s = memory();
  s.setItem(STORAGE_KEY, "broken");
  assert.throws(() => loadDiary(s));
  assert.equal(s.getItem(STORAGE_KEY), "broken");
  assert.throws(() => validateDiary({ ...diary(), version: 2 }));
});
test("quota errors propagate rather than claiming a successful save", () => {
  const s = {
    getItem: () => null,
    setItem: () => {
      throw Error("QuotaExceededError");
    },
  };
  assert.throws(() => saveDiary(s, diary(), null), /Quota/);
});
test("stale tabs cannot overwrite a diary", () => {
  const s = memory();
  const raw = saveDiary(s, diary(), null);
  assert.throws(() => saveDiary(s, emptyDiary(), null), /another tab/);
  assert.equal(s.getItem(STORAGE_KEY), raw);
});
test("imports reject duplicate IDs, orphan entries, invalid ratings and malformed maps", () => {
  for (const mutate of [
    (d) => d.profiles.push({ ...profile }),
    (d) => (d.entries[0].profileId = "missing"),
    (d) => (d.entries[0].severity = 11),
    (d) => (d.entries[0].location.spot.x = 101),
    (d) => (d.entries[0].location.mode = "unknown"),
  ]) {
    const d = diary();
    mutate(d);
    assert.throws(() => validateDiary(d));
  }
});
test("zero severity and symptoms without a location are valid", () => {
  const d = diary();
  d.entries[0] = { ...d.entries[0], severity: 0, location: null };
  assert.equal(validateDiary(d).entries[0].severity, 0);
});
test("backups drop unexpected imported fields", () => {
  const d = diary();
  d.profiles[0].unexpected = "ignored";
  assert.equal(validateDiary(d).profiles[0].unexpected, undefined);
});

test("changing profile demographics preserves the recorded illustration", () => {
  const d = diary();
  d.profiles[0].sex = "male";
  d.profiles[0].age = 40;
  assert.equal(
    validateDiary(d).entries[0].location.illustration,
    "adult-female",
  );
});

test('backup rejects coerced profile identifiers and enums', () => {
  for (const mutate of [
    d => { d.entries[0].profileId = ['alice']; },
    d => { d.profiles[0].sex = ['female']; },
    d => { d.entries[0].kind = ['symptom']; },
    d => { d.entries[0].location.view = ['front']; },
  ]) { const d = diary(); mutate(d); assert.throws(() => validateDiary(d), /supported Symptom Journal backup/); }
});
test('malformed location metadata fails with the supported backup error', () => {
  for (const surface3d of [null, {regionId:123}, {regionId:'constructor'}]) {
    const d=diary(); d.entries[0].location.detail='Nose'; d.entries[0].location.surface3d=surface3d;
    assert.throws(()=>validateDiary(d), /supported Symptom Journal backup/);
  }
  const d=diary(); d.entries[0].location.region='constructor'; d.entries[0].location.detail='Nose';
  assert.throws(()=>validateDiary(d), /supported Symptom Journal backup/);
});

test("backup import is repeatable and preserves locally edited entries", () => {
  const current = { ...emptyDiary(), profiles: [profile], entries: [{ ...entry, notes: "Edited locally" }] };
  const backup = { ...emptyDiary(), profiles: [{ ...profile, name: "Old name" }], entries: [entry, { ...entry, id: "another-entry" }] };
  const merged = mergeDiaryBackup(current, backup);
  assert.deepEqual(merged.profiles, [profile]);
  assert.deepEqual(merged.entries, [current.entries[0], backup.entries[1]]);
  assert.deepEqual(mergeDiaryBackup(merged, backup), merged);
  assert.deepEqual(mergeDiaryBackup(emptyDiary(), backup), backup);
});

test("period and metric records preserve readings through backup validation and reject malformed data", () => {
  const base = { ...entry, location: null, severity: undefined };
  const entries = [
    { ...base, id: "pressure", category: "bloodPressure", bloodPressure: { systolic: 118, diastolic: 76 } },
    { ...base, id: "glucose", category: "bloodGlucose", bloodGlucose: { value: 5.4, unit: "mmol/L", context: "Fasting" } },
    { ...base, id: "period", category: "period", period: { flow: "Light flow" } },
    {
      ...base,
      id: "sleep",
      category: "sleep",
      occurredAt: "2026-11-05T06:30:00.000Z",
      sleep: { bedtime: "2026-11-04T22:00:00.000Z", quality: "Good" },
    },
  ];
  const diary = { ...emptyDiary(), profiles: [profile], entries };
  const saved = validateDiary(JSON.parse(JSON.stringify(diary)));
  for (const record of entries) {
    assert.deepEqual(saved.entries.find(item => item.id === record.id)[record.category], record[record.category]);
  }
  assert.throws(() => validateDiary({ ...diary, entries: [{ ...entries[0], bloodPressure: { systolic: 118 } }] }));
  assert.throws(() => validateDiary({ ...diary, entries: [{ ...entries[1], bloodGlucose: { ...entries[1].bloodGlucose, unit: "g" } }] }));
  assert.throws(() => validateDiary({ ...diary, entries: [{ ...entries[2], severity: 5 }] }));
  assert.throws(() => validateDiary({
    ...diary,
    entries: [{ ...entries[3], sleep: { bedtime: "2026-11-05T07:00:00.000Z", quality: "Good" } }],
  }));
});


test("monitoring updates round-trip and reject mismatched symptom names", () => {
  const d = diary();
  d.entries[0].monitoring = {
    status: "active",
    updates: [
      {
        id: "u1",
        occurredAt: "2026-11-04T09:00:00Z",
        severity: 6,
        notes: "Still aching",
      },
    ],
  };
  const saved = validateDiary(d);
  assert.equal(saved.entries[0].monitoring.status, "active");
  assert.equal(saved.entries[0].monitoring.updates[0].severity, 6);
  const bad = diary();
  bad.entries[0].monitoring = {
    status: "active",
    updates: [
      {
        id: "u1",
        occurredAt: "2026-11-04T09:00:00Z",
        symptoms: [{ name: "Different", severity: 3 }],
        notes: "",
      },
    ],
  };
  assert.throws(() => validateDiary(bad));
});

test("profileEntries sort by latest monitoring activity", () => {
  const d = diary();
  d.entries.push({
    ...entry,
    id: "e3",
    occurredAt: "2026-11-01T08:00:00Z",
    monitoring: {
      status: "active",
      updates: [
        {
          id: "u-late",
          occurredAt: "2026-11-10T12:00:00Z",
          severity: 2,
          notes: "",
        },
      ],
    },
  });
  assert.equal(profileEntries(d, "alice")[0].id, "e3");
});

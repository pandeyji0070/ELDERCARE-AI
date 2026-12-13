import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, beforeEach, test } from "node:test";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-eldercare-ai";
const CIRCLE_ID = "circle_main";

const USERS = {
  owner: { uid: "owner_01", email: "owner@example.test" },
  caretaker: { uid: "caretaker_01", email: "caretaker@example.test" },
  family: { uid: "family_01", email: "family@example.test" },
  elderly: { uid: "elderly_01", email: "elderly@example.test" },
  outsider: { uid: "outsider_01", email: "outsider@example.test" },
};

const MEMBER_UIDS = [
  USERS.owner.uid,
  USERS.caretaker.uid,
  USERS.family.uid,
  USERS.elderly.uid,
];

const MEDICATION_ID = "med_primary";
const MISSED_DOSE_ID = "dose_missed";
const now = () => Timestamp.now();

let testEnv;

function signedIn(user, emailVerified = true) {
  return testEnv.authenticatedContext(user.uid, {
    email: user.email,
    email_verified: emailVerified,
  }).firestore();
}

function circleRef(db) {
  return doc(db, "careCircles", CIRCLE_ID);
}

function memberRef(db, uid) {
  return doc(db, "careCircles", CIRCLE_ID, "members", uid);
}

function medicationRef(db, medicationId = MEDICATION_ID) {
  return doc(db, "careCircles", CIRCLE_ID, "medications", medicationId);
}

function doseRef(db, doseId) {
  return doc(db, "careCircles", CIRCLE_ID, "doseLogs", doseId);
}

function sosRef(db, sosId) {
  return doc(db, "careCircles", CIRCLE_ID, "sosEvents", sosId);
}

function medicationData(createdBy = USERS.caretaker.uid) {
  return {
    circleId: CIRCLE_ID,
    ownerId: USERS.owner.uid,
    name: "Test medication",
    dosage: "1 tablet",
    scheduleTime: "08:00",
    timeSlot: "morning",
    withFood: false,
    instructions: "Test fixture only",
    stockCount: 30,
    active: true,
    createdBy,
    memberUids: MEMBER_UIDS,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function doseData(status, loggedBy = USERS.elderly.uid) {
  return {
    circleId: CIRCLE_ID,
    ownerId: USERS.owner.uid,
    medicationId: MEDICATION_ID,
    medicationName: "Test medication",
    dosage: "1 tablet",
    scheduledDate: "2026-12-13",
    scheduledTime: "08:00",
    timeSlot: "morning",
    status,
    loggedBy,
    note: "Test fixture only",
    alertAcknowledged: false,
    memberUids: MEMBER_UIDS,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sosData(status = "active_demo", triggeredByUid = USERS.elderly.uid) {
  const triggeredBy = Object.values(USERS).find((user) => user.uid === triggeredByUid);
  return {
    circleId: CIRCLE_ID,
    ownerId: USERS.owner.uid,
    triggeredByUid,
    triggeredByName: triggeredBy?.uid || "Test resident",
    status,
    note: "Emulator test event",
    demoOnlyConfirmed: true,
    memberUids: MEMBER_UIDS,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function seedBaseData() {
  const timestamp = now();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(circleRef(db), {
      ownerId: USERS.owner.uid,
      elderName: "Test Resident",
      elderAge: 76,
      elderPhone: "+1-555-0100",
      bloodType: "O+",
      allergies: "None recorded",
      emergencyContactName: "Primary Contact",
      emergencyContactPhone: "+1-555-0199",
      notificationEmail: "care@example.test",
      emailAlertsEnabled: true,
      missedDoseThresholdMinutes: 30,
      memberUids: MEMBER_UIDS,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    for (const [key, role] of [
      ["caretaker", "caretaker"],
      ["family", "family"],
      ["elderly", "elderly"],
    ]) {
      const user = USERS[key];
      await setDoc(memberRef(db, user.uid), {
        uid: user.uid,
        circleId: CIRCLE_ID,
        ownerId: USERS.owner.uid,
        displayName: key,
        role,
        addedBy: USERS.owner.uid,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await setDoc(medicationRef(db), {
      circleId: CIRCLE_ID,
      ownerId: USERS.owner.uid,
      name: "Test medication",
      dosage: "1 tablet",
      scheduleTime: "08:00",
      timeSlot: "morning",
      withFood: false,
      instructions: "Test fixture only",
      stockCount: 30,
      active: true,
      createdBy: USERS.owner.uid,
      memberUids: MEMBER_UIDS,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await setDoc(doseRef(db, MISSED_DOSE_ID), {
      circleId: CIRCLE_ID,
      ownerId: USERS.owner.uid,
      medicationId: MEDICATION_ID,
      medicationName: "Test medication",
      dosage: "1 tablet",
      scheduledDate: "2026-12-13",
      scheduledTime: "08:00",
      timeSlot: "morning",
      status: "missed",
      loggedBy: USERS.caretaker.uid,
      note: "Seeded missed dose",
      alertAcknowledged: false,
      memberUids: MEMBER_UIDS,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await setDoc(doc(db, "users", USERS.owner.uid), {
      uid: USERS.owner.uid,
      displayName: "Test Owner",
      email: USERS.owner.email,
      activeRole: "elderly",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  });
}

async function seedInvite(inviteCode = "INVITE123") {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const timestamp = now();
    await setDoc(doc(db, "circleInvites", inviteCode), {
      inviteCode,
      circleId: CIRCLE_ID,
      ownerId: USERS.owner.uid,
      elderName: "Test Resident",
      invitedRole: "family",
      invitedEmail: "new.family@example.test",
      status: "pending",
      createdBy: USERS.owner.uid,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  });
}

before(async () => {
  const rulesPath = path.resolve(__dirname, "..", "firestore.rules");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: fs.readFileSync(rulesPath, "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seedBaseData();
});

after(async () => {
  await testEnv?.cleanup();
});

test("unauthenticated and unverified users cannot read a Care Circle", async () => {
  const anonymousDb = testEnv.unauthenticatedContext().firestore();
  const unverifiedDb = signedIn(USERS.outsider, false);

  await assertFails(getDoc(circleRef(anonymousDb)));
  await assertFails(getDoc(circleRef(unverifiedDb)));
});

test("a verified user can read only their own private profile", async () => {
  const ownerDb = signedIn(USERS.owner);
  const familyDb = signedIn(USERS.family);

  await assertSucceeds(getDoc(doc(ownerDb, "users", USERS.owner.uid)));
  await assertFails(getDoc(doc(familyDb, "users", USERS.owner.uid)));
  await assertFails(getDoc(doc(familyDb, "users", USERS.outsider.uid)));
});

test("Care Circle members can read shared medication, but outsiders cannot", async () => {
  const familyDb = signedIn(USERS.family);
  const outsiderDb = signedIn(USERS.outsider);

  await assertSucceeds(getDoc(medicationRef(familyDb)));
  await assertFails(getDoc(medicationRef(outsiderDb)));
});

test("caretakers can create medication; family members cannot create or modify it", async () => {
  const caretakerDb = signedIn(USERS.caretaker);
  const familyDb = signedIn(USERS.family);

  await assertSucceeds(setDoc(medicationRef(caretakerDb, "med_created_by_caretaker"), medicationData()));
  await assertFails(setDoc(medicationRef(familyDb, "med_created_by_family"), medicationData(USERS.family.uid)));
  await assertFails(updateDoc(medicationRef(familyDb), {
    dosage: "2 tablets",
    updatedAt: serverTimestamp(),
  }));
});

test("elderly users can adjust their own medication stock by one only", async () => {
  const elderlyDb = signedIn(USERS.elderly);

  await assertSucceeds(updateDoc(medicationRef(elderlyDb), {
    stockCount: 29,
    updatedAt: serverTimestamp(),
  }));

  await assertFails(updateDoc(medicationRef(elderlyDb), {
    stockCount: 24,
    updatedAt: serverTimestamp(),
  }));
});

test("elderly users can log pending doses but cannot create missed-dose records", async () => {
  const elderlyDb = signedIn(USERS.elderly);

  await assertSucceeds(setDoc(doseRef(elderlyDb, "dose_pending_by_elderly"), doseData("pending")));
  await assertSucceeds(setDoc(doseRef(elderlyDb, "dose_taken_by_elderly"), doseData("taken")));
  await assertFails(setDoc(doseRef(elderlyDb, "dose_missed_by_elderly"), doseData("missed")));
});

test("elderly users cannot overwrite a missed-dose log", async () => {
  const elderlyDb = signedIn(USERS.elderly);

  await assertFails(updateDoc(doseRef(elderlyDb, MISSED_DOSE_ID), {
    status: "pending",
    loggedBy: USERS.elderly.uid,
    updatedAt: serverTimestamp(),
  }));
});

test("family can update permitted contact settings but not clinical demographics", async () => {
  const familyDb = signedIn(USERS.family);

  await assertSucceeds(updateDoc(circleRef(familyDb), {
    emergencyContactName: "Updated Contact",
    emergencyContactPhone: "+1-555-0123",
    notificationEmail: "family-alerts@example.test",
    updatedAt: serverTimestamp(),
  }));

  await assertFails(updateDoc(circleRef(familyDb), {
    elderAge: 60,
    updatedAt: serverTimestamp(),
  }));

  await assertFails(updateDoc(circleRef(familyDb), {
    allergies: "Updated by unauthorised family member",
    updatedAt: serverTimestamp(),
  }));
});

test("elderly users may create a confirmed Demo SOS event only", async () => {
  const elderlyDb = signedIn(USERS.elderly);

  await assertSucceeds(setDoc(sosRef(elderlyDb, "sos_confirmed"), sosData()));

  await assertFails(setDoc(sosRef(elderlyDb, "sos_unconfirmed"), {
    ...sosData(),
    demoOnlyConfirmed: false,
  }));
});

test("family can acknowledge an active Demo SOS; a resolved event cannot be reopened", async () => {
  const familyDb = signedIn(USERS.family);

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(sosRef(db, "sos_active"), {
      ...sosData("active_demo"),
      triggeredByUid: USERS.elderly.uid,
      acknowledgedBy: "",
    });
    await setDoc(sosRef(db, "sos_resolved"), {
      ...sosData("resolved"),
      triggeredByUid: USERS.elderly.uid,
      acknowledgedBy: "Caretaker",
    });
  });

  await assertSucceeds(updateDoc(sosRef(familyDb, "sos_active"), {
    status: "acknowledged",
    acknowledgedBy: "Family member",
    updatedAt: serverTimestamp(),
  }));

  await assertFails(updateDoc(sosRef(familyDb, "sos_resolved"), {
    status: "active_demo",
    updatedAt: serverTimestamp(),
  }));
});

async function redeemInvite(role, uid = "new_family_01") {
  const db = testEnv.authenticatedContext(uid, {
    email: "new.family@example.test",
    email_verified: true,
  }).firestore();

  const inviteCode = "INVITE123";
  const batch = writeBatch(db);
  const timestamp = serverTimestamp();

  batch.set(doc(db, "careCircles", CIRCLE_ID, "members", uid), {
    uid,
    circleId: CIRCLE_ID,
    ownerId: USERS.owner.uid,
    displayName: "New Family Member",
    role,
    addedBy: USERS.owner.uid,
    inviteCode,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  batch.update(doc(db, "circleInvites", inviteCode), {
    status: "accepted",
    acceptedByUid: uid,
    acceptedByEmail: "new.family@example.test",
    updatedAt: timestamp,
  });

  batch.update(circleRef(db), {
    memberUids: [...MEMBER_UIDS, uid],
    updatedAt: timestamp,
  });

  return batch.commit();
}

test("invite redemption cannot escalate a family invite to caretaker", async () => {
  await seedInvite();
  await assertFails(redeemInvite("caretaker"));
});

test("a verified invitee can join with the exact role granted by the invite", async () => {
  await seedInvite();
  await assertSucceeds(redeemInvite("family"));

  const invitedDb = testEnv.authenticatedContext("new_family_01", {
    email: "new.family@example.test",
    email_verified: true,
  }).firestore();

  await assertSucceeds(getDoc(memberRef(invitedDb, "new_family_01")));
});

test("members cannot list private user profiles", async () => {
  const ownerDb = signedIn(USERS.owner);
  await assertFails(getDocs(collection(ownerDb, "users")));
});

test("pending invitations are visible only to the invited email or the Care Circle owner", async () => {
  await seedInvite();

  const invitedDb = testEnv.authenticatedContext("new_family_01", {
    email: "new.family@example.test",
    email_verified: true,
  }).firestore();
  const unrelatedDb = signedIn(USERS.outsider);
  const inviteRef = doc(invitedDb, "circleInvites", "INVITE123");

  await assertSucceeds(getDoc(inviteRef));
  await assertFails(getDoc(doc(unrelatedDb, "circleInvites", "INVITE123")));
});


const LIFECYCLE_CIRCLE_ID = "circle_lifecycle";
const LIFECYCLE_INVITE_CODE = "JOINFLOW1";
const INVITEE = {
  uid: "lifecycle_family_01",
  email: "lifecycle.family@example.test",
};

function lifecycleCircleRef(db, circleId = LIFECYCLE_CIRCLE_ID) {
  return doc(db, "careCircles", circleId);
}

function lifecycleMemberRef(db, uid, circleId = LIFECYCLE_CIRCLE_ID) {
  return doc(db, "careCircles", circleId, "members", uid);
}

function lifecycleCircleData(ownerUid = USERS.owner.uid) {
  return {
    ownerId: ownerUid,
    elderName: "Lifecycle Resident",
    elderAge: 74,
    elderPhone: "+1-555-0130",
    bloodType: "O+",
    allergies: "None recorded",
    emergencyContactName: "Lifecycle Owner",
    emergencyContactPhone: "+1-555-0131",
    notificationEmail: "lifecycle@example.test",
    emailAlertsEnabled: true,
    missedDoseThresholdMinutes: 30,
    memberUids: [ownerUid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function createLifecycleCircle(ownerDb) {
  await setDoc(lifecycleCircleRef(ownerDb), lifecycleCircleData());

  await setDoc(lifecycleMemberRef(ownerDb, USERS.owner.uid), {
    uid: USERS.owner.uid,
    circleId: LIFECYCLE_CIRCLE_ID,
    ownerId: USERS.owner.uid,
    displayName: "Lifecycle Owner",
    role: "caretaker",
    addedBy: USERS.owner.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function lifecycleInviteData() {
  return {
    inviteCode: LIFECYCLE_INVITE_CODE,
    circleId: LIFECYCLE_CIRCLE_ID,
    ownerId: USERS.owner.uid,
    elderName: "Lifecycle Resident",
    invitedRole: "family",
    invitedEmail: INVITEE.email,
    status: "pending",
    createdBy: USERS.owner.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

test("Care Circle onboarding creates an owner-only circle and owner membership", async () => {
  const ownerDb = signedIn(USERS.owner);
  const outsiderDb = signedIn(USERS.outsider);

  await assertSucceeds(setDoc(
    lifecycleCircleRef(ownerDb),
    lifecycleCircleData()
  ));
  await assertSucceeds(setDoc(
    lifecycleMemberRef(ownerDb, USERS.owner.uid),
    {
      uid: USERS.owner.uid,
      circleId: LIFECYCLE_CIRCLE_ID,
      ownerId: USERS.owner.uid,
      displayName: "Lifecycle Owner",
      role: "caretaker",
      addedBy: USERS.owner.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  ));

  const circleSnapshot = await getDoc(lifecycleCircleRef(ownerDb));
  const memberSnapshot = await getDoc(lifecycleMemberRef(ownerDb, USERS.owner.uid));

  assert.equal(circleSnapshot.data()?.ownerId, USERS.owner.uid);
  assert.deepEqual(circleSnapshot.data()?.memberUids, [USERS.owner.uid]);
  assert.equal(memberSnapshot.data()?.role, "caretaker");

  await assertFails(setDoc(
    lifecycleCircleRef(outsiderDb, "circle_poisoned"),
    {
      ...lifecycleCircleData(USERS.outsider.uid),
      memberUids: [USERS.outsider.uid, USERS.owner.uid],
    }
  ));
});

test("Care Circle lifecycle creates an email-bound invite, joins, links the profile, and enforces family access", async () => {
  const ownerDb = signedIn(USERS.owner);
  const outsiderDb = signedIn(USERS.outsider);
  const inviteeDb = testEnv.authenticatedContext(INVITEE.uid, {
    email: INVITEE.email,
    email_verified: true,
  }).firestore();
  const inviteRef = doc(ownerDb, "circleInvites", LIFECYCLE_INVITE_CODE);
  const memberRef = lifecycleMemberRef(inviteeDb, INVITEE.uid);

  await createLifecycleCircle(ownerDb);

  await assertSucceeds(setDoc(inviteRef, lifecycleInviteData()));
  await assertFails(getDoc(doc(outsiderDb, "circleInvites", LIFECYCLE_INVITE_CODE)));
  await assertSucceeds(getDoc(doc(inviteeDb, "circleInvites", LIFECYCLE_INVITE_CODE)));
  await assertFails(getDoc(memberRef));

  await assertSucceeds(setDoc(doc(inviteeDb, "users", INVITEE.uid), {
    uid: INVITEE.uid,
    displayName: "Lifecycle Family",
    email: INVITEE.email,
    activeRole: "elderly",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  const batch = writeBatch(inviteeDb);
  batch.update(doc(inviteeDb, "circleInvites", LIFECYCLE_INVITE_CODE), {
    status: "accepted",
    acceptedByUid: INVITEE.uid,
    acceptedByEmail: INVITEE.email,
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef, {
    uid: INVITEE.uid,
    circleId: LIFECYCLE_CIRCLE_ID,
    ownerId: USERS.owner.uid,
    displayName: "Lifecycle Family",
    role: "family",
    addedBy: USERS.owner.uid,
    inviteCode: LIFECYCLE_INVITE_CODE,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await assertSucceeds(batch.commit());

  await assertSucceeds(updateDoc(doc(inviteeDb, "users", INVITEE.uid), {
    defaultCircleId: LIFECYCLE_CIRCLE_ID,
    activeRole: "family",
    updatedAt: serverTimestamp(),
  }));

  await assertSucceeds(updateDoc(lifecycleCircleRef(inviteeDb), {
    memberUids: [USERS.owner.uid, INVITEE.uid],
    updatedAt: serverTimestamp(),
  }));

  const joinedMember = await getDoc(memberRef);
  const joinedProfile = await getDoc(doc(inviteeDb, "users", INVITEE.uid));
  const joinedInvite = await getDoc(doc(inviteeDb, "circleInvites", LIFECYCLE_INVITE_CODE));
  const joinedCircle = await getDoc(lifecycleCircleRef(inviteeDb));

  assert.equal(joinedMember.data()?.role, "family");
  assert.equal(joinedProfile.data()?.defaultCircleId, LIFECYCLE_CIRCLE_ID);
  assert.equal(joinedProfile.data()?.activeRole, "family");
  assert.equal(joinedInvite.data()?.status, "accepted");
  assert.deepEqual(joinedCircle.data()?.memberUids, [USERS.owner.uid, INVITEE.uid]);

  const medication = doc(
    ownerDb,
    "careCircles",
    LIFECYCLE_CIRCLE_ID,
    "medications",
    "lifecycle_medication"
  );
  await assertSucceeds(setDoc(medication, {
    circleId: LIFECYCLE_CIRCLE_ID,
    ownerId: USERS.owner.uid,
    name: "Lifecycle medication",
    dosage: "1 tablet",
    scheduleTime: "08:00",
    timeSlot: "morning",
    withFood: false,
    stockCount: 12,
    active: true,
    createdBy: USERS.owner.uid,
    memberUids: [USERS.owner.uid, INVITEE.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertSucceeds(getDoc(doc(
    inviteeDb,
    "careCircles",
    LIFECYCLE_CIRCLE_ID,
    "medications",
    "lifecycle_medication"
  )));
  await assertFails(updateDoc(doc(
    inviteeDb,
    "careCircles",
    LIFECYCLE_CIRCLE_ID,
    "medications",
    "lifecycle_medication"
  ), {
    dosage: "2 tablets",
    updatedAt: serverTimestamp(),
  }));
});

test("revoked Care Circle invitations cannot be redeemed or replayed", async () => {
  const ownerDb = signedIn(USERS.owner);
  const inviteeDb = testEnv.authenticatedContext(INVITEE.uid, {
    email: INVITEE.email,
    email_verified: true,
  }).firestore();
  const inviteRef = doc(ownerDb, "circleInvites", LIFECYCLE_INVITE_CODE);

  await createLifecycleCircle(ownerDb);
  await assertSucceeds(setDoc(inviteRef, lifecycleInviteData()));
  await assertSucceeds(updateDoc(inviteRef, {
    status: "revoked",
    updatedAt: serverTimestamp(),
  }));

  await assertFails(getDoc(doc(inviteeDb, "circleInvites", LIFECYCLE_INVITE_CODE)));

  const batch = writeBatch(inviteeDb);
  batch.update(doc(inviteeDb, "circleInvites", LIFECYCLE_INVITE_CODE), {
    status: "accepted",
    acceptedByUid: INVITEE.uid,
    acceptedByEmail: INVITEE.email,
    updatedAt: serverTimestamp(),
  });
  batch.set(lifecycleMemberRef(inviteeDb, INVITEE.uid), {
    uid: INVITEE.uid,
    circleId: LIFECYCLE_CIRCLE_ID,
    ownerId: USERS.owner.uid,
    displayName: "Lifecycle Family",
    role: "family",
    addedBy: USERS.owner.uid,
    inviteCode: LIFECYCLE_INVITE_CODE,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await assertFails(batch.commit());
});

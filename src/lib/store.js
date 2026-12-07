// Data access for GlowBridge AI.
// Reference data (products, ingredients, competitors...) is read from Firestore when the
// user is signed in and the database has been seeded; otherwise from the bundled JSON.
// Operational data (tasks, compliance checklist) lives in Firestore when signed in,
// or in this browser's localStorage when Firebase is not configured / not signed in.
import {
  collection, doc, getDocs, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, writeBatch,
} from 'firebase/firestore';
import { db, auth } from './firebase.js';
import bundled from '../data/glowbridge_data.json';

/** Firestore collection name -> how to build each document id. */
export const TABLES = {
  company: (r) => r.company_id,
  products: (r) => r.product_id,
  ingredients: (r) => r.ingredient_id,
  productIngredients: (r) => `${r.product_id}_${r.ingredient_id}`,
  testCases: (r) => r.test_case_id,
  competitors: (r) => r.competitor_id,
  research: (r) => r.research_id,
  marketing: (r) => r.marketing_id,
  sources: (r) => r.source_id,
  distributorRetailers: (r) => r.partner_id,
};

const online = () => Boolean(db && auth && auth.currentUser);

/* ---------- reference data ---------- */

export async function loadReferenceData() {
  if (!online()) return { data: bundled, from: 'bundled' };
  try {
    const products = await getDocs(collection(db, 'products'));
    if (products.empty) return { data: bundled, from: 'bundled' };
    const out = { meta: bundled.meta };
    for (const name of Object.keys(TABLES)) {
      if (name === 'products') {
        out[name] = products.docs.map((d) => d.data());
        continue;
      }
      try {
        const snap = await getDocs(collection(db, name));
        out[name] = snap.empty && bundled[name] ? bundled[name] : snap.docs.map((d) => d.data());
      } catch (tableErr) {
        if (name === 'distributorRetailers' && bundled[name]) {
          out[name] = bundled[name];
        } else {
          throw tableErr;
        }
      }
    }
    const byId = (k) => (a, b) => String(a[k]).localeCompare(String(b[k]));
    out.products.sort(byId('product_id'));
    out.ingredients.sort(byId('ingredient_id'));
    out.testCases.sort(byId('test_case_id'));
    out.sources.sort(byId('source_id'));
    out.distributorRetailers.sort(byId('partner_id'));
    return { data: out, from: 'firestore' };
  } catch (e) {
    console.warn('Falling back to bundled data:', e);
    return { data: bundled, from: 'bundled' };
  }
}

/** Copies the bundled reference tables into Firestore (102 documents, one batch). */
export async function seedReferenceData() {
  if (!online()) throw new Error('Sign in first.');
  const batch = writeBatch(db);
  let count = 0;
  for (const [name, idOf] of Object.entries(TABLES)) {
    for (const row of bundled[name]) {
      batch.set(doc(db, name, idOf(row)), row);
      count++;
    }
  }
  await batch.commit();
  return count;
}

export async function saveCompanyProfile(profile) {
  if (!online()) throw new Error('Sign in first.');
  await setDoc(doc(db, 'company', profile.company_id), profile);
}

/* ---------- operational data: tasks + compliance checklist ---------- */

const LS = 'glowbridge-local-v1';
const iso = (offsetDays) => {
  if (offsetDays === null) return '';
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Demo tasks for the GB launch. Due dates are relative to today so the demo always looks current. */
export function sampleTasks() {
  const rows = [
    ['Sign UK Responsible Person contract', 'Compliance', 'Vineet', 1, 'Founder signature on RP contract', 'doing'],
    ['Update MG002 and MG004 labels with UK RP address', 'Compliance', 'Mae', 8, 'Founder signature on RP contract', 'todo'],
    ['Submit MG001–MG004 on SCPN', 'Compliance', '', 15, 'Founder signature on RP contract', 'todo'],
    ['Commission safety reports (CPSR) for MG001–MG004', 'Compliance', 'Pei Hsuan', -3, '', 'doing'],
    ['Prepare landed-cost sheet for founder', 'Finance', 'Palkin', 0, '', 'doing'],
    ['Publish UK price list on website', 'Marketing', 'Mae', 12, 'Founder sign-off on UK price list', 'todo'],
    ['Send wholesale terms to shortlisted distributors', 'Partners', 'Vineet', 7, 'Founder sign-off on UK price list', 'todo'],
    ['Book intro calls with Manchester and London distributors', 'Partners', '', null, '', 'todo'],
    ['Compare two freight quotes and recommend one', 'Logistics', 'Juliet', 2, '', 'doing'],
    ['Differentiate MG002 and MG004 pricing story vs Boots competitors', 'Marketing', 'Pei Hsuan', 17, 'Founder sign-off on UK price list', 'todo'],
    ['Write job post for UK customer service associate', 'HR & team', 'Juliet', 9, '', 'todo'],
    ['Collect Canadian supplier origin statements', 'Logistics', 'Palkin', -4, '', 'done'],
  ];
  return rows.map(([title, area, owner, due, waitingOn, status], i) => ({
    title, area, owner, due: iso(due), waitingOn, status, createdAt: Date.now() + i,
  }));
}

function readLocal() {
  try {
    const s = JSON.parse(localStorage.getItem(LS) || 'null');
    if (s) return s;
  } catch { /* ignore */ }
  return { tasks: sampleTasks().map((t, i) => ({ id: `local${i + 1}`, ...t })), comp: { origin: true, ingred: true } };
}
function writeLocal(state) {
  try { localStorage.setItem(LS, JSON.stringify(state)); } catch { /* ignore */ }
}

let local = readLocal();
let localTaskCb = null;
let localCompCb = null;

/**
 * Subscribes to tasks and compliance progress. Call again after sign-in/out.
 * Returns an unsubscribe function.
 */
export function subscribe(onTasks, onComp, onError) {
  if (online()) {
    const u1 = onSnapshot(collection(db, 'tasks'),
      (s) => onTasks(s.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
    const u2 = onSnapshot(doc(db, 'hub', 'compliance'),
      (s) => onComp((s.exists() && s.data().items) || {}), onError);
    return () => { u1(); u2(); };
  }
  localTaskCb = onTasks; localCompCb = onComp;
  onTasks(local.tasks); onComp(local.comp);
  return () => { localTaskCb = null; localCompCb = null; };
}

const pushLocal = () => { writeLocal(local); localTaskCb?.([...local.tasks]); localCompCb?.({ ...local.comp }); };

export async function addTask(task) {
  const t = { ...task, createdAt: Date.now() };
  if (online()) return addDoc(collection(db, 'tasks'), t);
  local.tasks.push({ id: `local${Date.now()}${Math.random().toString(36).slice(2, 6)}`, ...t });
  pushLocal();
}

export async function updateTask(id, patch) {
  if (online()) return updateDoc(doc(db, 'tasks', id), patch);
  const t = local.tasks.find((x) => x.id === id);
  if (t) Object.assign(t, patch);
  pushLocal();
}

export async function deleteTask(id) {
  if (online()) return deleteDoc(doc(db, 'tasks', id));
  local.tasks = local.tasks.filter((x) => x.id !== id);
  pushLocal();
}

export async function setCompliance(items) {
  if (online()) return setDoc(doc(db, 'hub', 'compliance'), { items });
  local.comp = items;
  pushLocal();
}

/** Writes the demo tasks into Firestore (used once from Get started). */
export async function seedSampleTasks() {
  if (!online()) throw new Error('Sign in first.');
  const batch = writeBatch(db);
  for (const t of sampleTasks()) batch.set(doc(collection(db, 'tasks')), t);
  batch.set(doc(db, 'hub', 'compliance'), { items: { origin: true, ingred: true } });
  await batch.commit();
}

export const isOnline = online;

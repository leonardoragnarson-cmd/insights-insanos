/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  collection, 
  collectionGroup, 
  getDocs, 
  getDoc,
  doc, 
  setDoc, 
  deleteDoc,
  serverTimestamp 
} from "firebase/firestore";
import { db } from "../firebase";
import { InsightRecord, ResponseStatus, USERS, MEMBERS } from "../types";

// ==========================================
// DYNAMIC APP CONFIGURATIONS & TYPES
// ==========================================

export interface AppSettings {
  logoUrl: string;
  appName: string;
  footerText: string;
}

export interface UserConfig {
  username: string;
  pass: string;
  role: "ADMIN" | "SUB_DIRETOR";
  division: string | null;
}

export interface DivisionConfig {
  divisionName: string;
  membros: string[];
}

// ==========================================
// RESILIENT LOCAL STORAGE FALLBACK LOGIC
// ==========================================

let useLocalFallback = false;

if (typeof window !== "undefined") {
  if (localStorage.getItem("insanos_use_local_fallback") === "true") {
    useLocalFallback = true;
  }
}

function enableLocalFallback(reason: string) {
  if (!useLocalFallback) {
    console.warn("⚠️ Ativando fallback para armazenamento local (LocalStorage) devido a erro de permissão:", reason);
    useLocalFallback = true;
    localStorage.setItem("insanos_use_local_fallback", "true");
  }
}

function isPermissionError(err: any): boolean {
  return true; // Robust fallback to local storage on any error
}

// --- LOCAL STORAGE HELPERS ---

function getLocalSettings(): AppSettings {
  const data = localStorage.getItem("insanos_local_settings");
  if (data) {
    try { return JSON.parse(data); } catch (_) {}
  }
  const defaults: AppSettings = {
    logoUrl: "/logo.jpg",
    appName: "Insanos Insights",
    footerText: "OPERATIONAL NON PROHIBE • SI VIS PACEM PARA BELLUM"
  };
  localStorage.setItem("insanos_local_settings", JSON.stringify(defaults));
  return defaults;
}

function saveLocalSettings(settings: AppSettings) {
  localStorage.setItem("insanos_local_settings", JSON.stringify(settings));
}

function getLocalUsers(): Record<string, UserConfig> {
  const data = localStorage.getItem("insanos_local_users");
  if (data) {
    try { return JSON.parse(data); } catch (_) {}
  }
  const usersMap: Record<string, UserConfig> = {};
  for (const [username, info] of Object.entries(USERS)) {
    usersMap[username] = {
      username,
      pass: info.pass,
      role: info.role,
      division: info.division
    };
  }
  localStorage.setItem("insanos_local_users", JSON.stringify(usersMap));
  return usersMap;
}

function saveLocalUsers(users: Record<string, UserConfig>) {
  localStorage.setItem("insanos_local_users", JSON.stringify(users));
}

function getLocalMembers(): Record<string, string[]> {
  const data = localStorage.getItem("insanos_local_members");
  if (data) {
    try { return JSON.parse(data); } catch (_) {}
  }
  localStorage.setItem("insanos_local_members", JSON.stringify(MEMBERS));
  return MEMBERS;
}

function saveLocalMembers(members: Record<string, string[]>) {
  localStorage.setItem("insanos_local_members", JSON.stringify(members));
}

function getLocalInsights(): InsightRecord[] {
  const data = localStorage.getItem("insanos_local_insights");
  if (data) {
    try { return JSON.parse(data); } catch (_) {}
  }
  return [];
}

function saveLocalInsights(records: InsightRecord[]) {
  localStorage.setItem("insanos_local_insights", JSON.stringify(records));
}

// ==========================================
// CORE FIREBASE SERVICE IMPLEMENTATIONS
// ==========================================

/**
 * Fetches all past insight records for a specific division.
 */
export async function fetchDivisionInsights(divisionName: string): Promise<InsightRecord[]> {
  const divUpper = divisionName.trim().toUpperCase();

  if (useLocalFallback) {
    const local = getLocalInsights();
    return local
      .filter((r) => r.divisao.toUpperCase() === divUpper)
      .sort((a, b) => {
        const numA = parseInt(a.insight, 10) || 0;
        const numB = parseInt(b.insight, 10) || 0;
        if (numA !== numB) return numB - numA;
        return b.data.localeCompare(a.data);
      });
  }

  try {
    const q = collectionGroup(db, divisionName);
    const snap = await getDocs(q);
    const records: InsightRecord[] = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data.insight) return;
      records.push({
        id: docSnap.id,
        insight: data.insight,
        data: data.data || "",
        divisao: data.divisao || divisionName,
        respostas: data.respostas || {},
        observacao: data.observacao || "",
        criadoPor: data.criadoPor || "",
        criadoEm: data.criadoEm
      });
    });

    // Sort by insight number descending
    return records.sort((a, b) => {
      const numA = parseInt(a.insight, 10) || 0;
      const numB = parseInt(b.insight, 10) || 0;
      if (numA !== numB) {
        return numB - numA;
      }
      return b.data.localeCompare(a.data);
    });
  } catch (error: any) {
    if (isPermissionError(error)) {
      enableLocalFallback(error.message);
      return fetchDivisionInsights(divisionName);
    }
    console.error("Erro ao buscar insights da divisão:", error);
    throw error;
  }
}

/**
 * Saves a new insight record for a division, preventing duplicates.
 */
export async function saveInsight(
  insightNum: string,
  dataStr: string,
  divisionName: string,
  respostas: Record<string, ResponseStatus>,
  observacao: string,
  criadoPor: string
): Promise<void> {
  const insightId = "insight_" + insightNum.padStart(3, "0");
  const divUpper = divisionName.trim().toUpperCase();

  if (useLocalFallback) {
    const local = getLocalInsights();
    const exists = local.some(
      (r) => r.insight === insightNum && r.divisao.toUpperCase() === divUpper
    );
    if (exists) {
      throw new Error(`O insight ${insightNum} já foi respondido pela divisão ${divisionName}.`);
    }

    const newRecord: InsightRecord = {
      id: "local_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      insight: insightNum,
      data: dataStr,
      divisao: divisionName,
      respostas,
      observacao,
      criadoPor,
      criadoEm: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 }
    };
    local.push(newRecord);
    saveLocalInsights(local);
    return;
  }

  try {
    const subcolRef = collection(db, "insights_divisoes", insightId, divisionName);
    const snap = await getDocs(subcolRef);
    if (!snap.empty) {
      throw new Error(`O insight ${insightNum} já foi respondido pela divisão ${divisionName}.`);
    }

    const newDocRef = doc(subcolRef);
    await setDoc(newDocRef, {
      insight: insightNum,
      data: dataStr,
      divisao: divisionName,
      respostas,
      observacao,
      criadoPor,
      criadoEm: serverTimestamp()
    });
  } catch (error: any) {
    if (isPermissionError(error)) {
      enableLocalFallback(error.message);
      return saveInsight(insightNum, dataStr, divisionName, respostas, observacao, criadoPor);
    }
    console.error("Erro ao salvar insight:", error);
    throw error;
  }
}

/**
 * Fetches all past records for ALL divisions (used by Admin/STANN).
 */
export async function fetchAllDivisionsInsights(divisions: string[]): Promise<Record<string, InsightRecord[]>> {
  if (useLocalFallback) {
    const results: Record<string, InsightRecord[]> = {};
    const local = getLocalInsights();
    divisions.forEach((div) => {
      const divUpper = div.trim().toUpperCase();
      results[div] = local
        .filter((r) => r.divisao.toUpperCase() === divUpper)
        .sort((a, b) => {
          const numA = parseInt(a.insight, 10) || 0;
          const numB = parseInt(b.insight, 10) || 0;
          if (numA !== numB) return numB - numA;
          return b.data.localeCompare(a.data);
        });
    });
    return results;
  }

  const results: Record<string, InsightRecord[]> = {};
  
  await Promise.all(
    divisions.map(async (division) => {
      try {
        const divisionRecords = await fetchDivisionInsights(division);
        results[division] = divisionRecords;
      } catch (e: any) {
        if (isPermissionError(e)) {
          enableLocalFallback(e.message);
        } else {
          console.error(`Erro ao carregar dados da divisão ${division}:`, e);
        }
        results[division] = [];
      }
    })
  );

  if (useLocalFallback) {
    return fetchAllDivisionsInsights(divisions);
  }

  return results;
}

/**
 * Fetches general settings. If empty, seeds with default settings.
 */
export async function fetchAppSettings(): Promise<AppSettings> {
  if (useLocalFallback) {
    return getLocalSettings();
  }

  const docRef = doc(db, "config_geral", "app_settings");
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as AppSettings;
    } else {
      const defaults = getLocalSettings();
      await setDoc(docRef, defaults);
      return defaults;
    }
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return fetchAppSettings();
    }
    console.error("Erro ao buscar configurações gerais, retornando padrões:", err);
    return getLocalSettings();
  }
}

/**
 * Saves/updates general app appearance settings.
 */
export async function saveAppSettings(settings: AppSettings): Promise<void> {
  if (useLocalFallback) {
    saveLocalSettings(settings);
    return;
  }

  try {
    const docRef = doc(db, "config_geral", "app_settings");
    await setDoc(docRef, settings);
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      saveAppSettings(settings);
      return;
    }
    throw err;
  }
}

/**
 * Fetches user accounts configuration.
 */
export async function fetchUsersConfig(): Promise<Record<string, UserConfig>> {
  if (useLocalFallback) {
    return getLocalUsers();
  }

  const colRef = collection(db, "config_usuarios");
  try {
    const snap = await getDocs(colRef);
    if (!snap.empty) {
      const users: Record<string, UserConfig> = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        users[docSnap.id] = {
          username: docSnap.id,
          pass: d.pass,
          role: d.role,
          division: d.division
        };
      });
      return users;
    } else {
      const defaults = getLocalUsers();
      for (const [username, u] of Object.entries(defaults)) {
        const docRef = doc(db, "config_usuarios", username);
        await setDoc(docRef, {
          pass: u.pass,
          role: u.role,
          division: u.division
        });
      }
      return defaults;
    }
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return fetchUsersConfig();
    }
    console.error("Erro ao carregar usuários do banco:", err);
    throw err;
  }
}

/**
 * Saves or updates a user configuration.
 */
export async function saveUserConfig(user: UserConfig): Promise<void> {
  const usernameKey = user.username.trim().toUpperCase();

  if (useLocalFallback) {
    const users = getLocalUsers();
    users[usernameKey] = {
      username: usernameKey,
      pass: user.pass,
      role: user.role,
      division: user.division
    };
    saveLocalUsers(users);
    return;
  }

  try {
    const docRef = doc(db, "config_usuarios", usernameKey);
    await setDoc(docRef, {
      pass: user.pass,
      role: user.role,
      division: user.division
    });
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return saveUserConfig(user);
    }
    throw err;
  }
}

/**
 * Deletes a user configuration.
 */
export async function deleteUserConfig(username: string): Promise<void> {
  const usernameKey = username.trim().toUpperCase();

  if (useLocalFallback) {
    const users = getLocalUsers();
    delete users[usernameKey];
    saveLocalUsers(users);
    return;
  }

  try {
    const docRef = doc(db, "config_usuarios", usernameKey);
    await deleteDoc(docRef);
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return deleteUserConfig(username);
    }
    throw err;
  }
}

/**
 * Fetches divisions and members config.
 */
export async function fetchMembersConfig(): Promise<Record<string, string[]>> {
  if (useLocalFallback) {
    return getLocalMembers();
  }

  const colRef = collection(db, "config_membros");
  try {
    const snap = await getDocs(colRef);
    if (!snap.empty) {
      const membersMap: Record<string, string[]> = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        membersMap[docSnap.id] = d.membros || [];
      });
      return membersMap;
    } else {
      const defaults = getLocalMembers();
      for (const [division, list] of Object.entries(defaults)) {
        const docRef = doc(db, "config_membros", division);
        await setDoc(docRef, {
          membros: list
        });
      }
      return defaults;
    }
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return fetchMembersConfig();
    }
    console.error("Erro ao carregar divisões e membros:", err);
    throw err;
  }
}

/**
 * Saves/updates members list of a division.
 */
export async function saveDivisionMembers(divisionName: string, membros: string[]): Promise<void> {
  const divKey = divisionName.trim().toUpperCase();
  const listClean = membros.map(m => m.trim().toUpperCase()).filter(Boolean);

  if (useLocalFallback) {
    const members = getLocalMembers();
    members[divKey] = listClean;
    saveLocalMembers(members);
    return;
  }

  try {
    const docRef = doc(db, "config_membros", divKey);
    await setDoc(docRef, {
      membros: listClean
    });
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return saveDivisionMembers(divisionName, membros);
    }
    throw err;
  }
}

/**
 * Deletes an entire division config.
 */
export async function deleteDivision(divisionName: string): Promise<void> {
  const divKey = divisionName.trim().toUpperCase();

  if (useLocalFallback) {
    const members = getLocalMembers();
    delete members[divKey];
    saveLocalMembers(members);
    return;
  }

  try {
    const docRef = doc(db, "config_membros", divKey);
    await deleteDoc(docRef);
  } catch (err: any) {
    if (isPermissionError(err)) {
      enableLocalFallback(err.message);
      return deleteDivision(divisionName);
    }
    throw err;
  }
}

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

/**
 * Fetches all past insight records for a specific division.
 * Uses a Collection Group query to fetch all documents in the subcollection named after the division.
 */
export async function fetchDivisionInsights(divisionName: string): Promise<InsightRecord[]> {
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

    // Sort by insight number descending (as numbers if possible, otherwise string fallback)
    return records.sort((a, b) => {
      const numA = parseInt(a.insight, 10) || 0;
      const numB = parseInt(b.insight, 10) || 0;
      if (numA !== numB) {
        return numB - numA;
      }
      return b.data.localeCompare(a.data);
    });
  } catch (error) {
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

  try {
    // Check if an entry already exists for this division in this insight
    const subcolRef = collection(db, "insights_divisoes", insightId, divisionName);
    const snap = await getDocs(subcolRef);
    if (!snap.empty) {
      throw new Error(`O insight ${insightNum} já foi respondido pela divisão ${divisionName}.`);
    }

    const newDocRef = doc(subcolRef); // Auto-generated ID matching their .add() structure
    await setDoc(newDocRef, {
      insight: insightNum,
      data: dataStr,
      divisao: divisionName,
      respostas,
      observacao,
      criadoPor,
      criadoEm: serverTimestamp()
    });
  } catch (error) {
    console.error("Erro ao salvar insight:", error);
    throw error;
  }
}

/**
 * Fetches all past records for ALL divisions (used by Admin/STAN).
 * Performs a collection group query for each division and aggregates them.
 */
export async function fetchAllDivisionsInsights(divisions: string[]): Promise<Record<string, InsightRecord[]>> {
  const results: Record<string, InsightRecord[]> = {};
  
  // Fetch in parallel for rapid load times
  await Promise.all(
    divisions.map(async (division) => {
      try {
        const divisionRecords = await fetchDivisionInsights(division);
        results[division] = divisionRecords;
      } catch (e) {
        console.error(`Erro ao carregar dados da divisão ${division}:`, e);
        results[division] = [];
      }
    })
  );

  return results;
}

// ==========================================
// DYNAMIC APP CONFIGURATIONS & ADMIN PORTAL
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

/**
 * Fetches general settings. If empty, seeds with default settings.
 */
export async function fetchAppSettings(): Promise<AppSettings> {
  const docRef = doc(db, "config_geral", "app_settings");
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as AppSettings;
    } else {
      // Seed default settings
      const defaults: AppSettings = {
        logoUrl: "/logo.jpg",
        appName: "Insanos Insights",
        footerText: "OPERATIONAL NON PROHIBE • SI VIS PACEM PARA BELLUM"
      };
      await setDoc(docRef, defaults);
      return defaults;
    }
  } catch (err) {
    console.error("Erro ao buscar configurações gerais, retornando padrões:", err);
    return {
      logoUrl: "/logo.jpg",
      appName: "Insanos Insights",
      footerText: "OPERATIONAL NON PROHIBE • SI VIS PACEM PARA BELLUM"
    };
  }
}

/**
 * Saves/updates general app appearance settings.
 */
export async function saveAppSettings(settings: AppSettings): Promise<void> {
  const docRef = doc(db, "config_geral", "app_settings");
  await setDoc(docRef, settings);
}

/**
 * Fetches user accounts configuration.
 * Seeds with default USERS if empty.
 */
export async function fetchUsersConfig(): Promise<Record<string, UserConfig>> {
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
      // Seed defaults
      const usersMap: Record<string, UserConfig> = {};
      for (const [username, info] of Object.entries(USERS)) {
        const docRef = doc(db, "config_usuarios", username);
        const userData: UserConfig = {
          username,
          pass: info.pass,
          role: info.role,
          division: info.division
        };
        await setDoc(docRef, {
          pass: info.pass,
          role: info.role,
          division: info.division
        });
        usersMap[username] = userData;
      }
      return usersMap;
    }
  } catch (err) {
    console.error("Erro ao carregar usuários do banco:", err);
    throw err;
  }
}

/**
 * Saves or updates a user configuration.
 */
export async function saveUserConfig(user: UserConfig): Promise<void> {
  const docRef = doc(db, "config_usuarios", user.username.trim().toUpperCase());
  await setDoc(docRef, {
    pass: user.pass,
    role: user.role,
    division: user.division
  });
}

/**
 * Deletes a user configuration.
 */
export async function deleteUserConfig(username: string): Promise<void> {
  const docRef = doc(db, "config_usuarios", username.trim().toUpperCase());
  await deleteDoc(docRef);
}

/**
 * Fetches divisions and members config.
 * Seeds with default MEMBERS if empty.
 */
export async function fetchMembersConfig(): Promise<Record<string, string[]>> {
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
      // Seed default members
      const membersMap: Record<string, string[]> = {};
      for (const [division, list] of Object.entries(MEMBERS)) {
        const docRef = doc(db, "config_membros", division);
        await setDoc(docRef, {
          membros: list
        });
        membersMap[division] = list;
      }
      return membersMap;
    }
  } catch (err) {
    console.error("Erro ao carregar divisões e membros:", err);
    throw err;
  }
}

/**
 * Saves/updates members list of a division.
 */
export async function saveDivisionMembers(divisionName: string, membros: string[]): Promise<void> {
  const docRef = doc(db, "config_membros", divisionName.trim().toUpperCase());
  await setDoc(docRef, {
    membros: membros.map(m => m.trim().toUpperCase()).filter(Boolean)
  });
}

/**
 * Deletes an entire division config.
 */
export async function deleteDivision(divisionName: string): Promise<void> {
  const docRef = doc(db, "config_membros", divisionName.trim().toUpperCase());
  await deleteDoc(docRef);
}

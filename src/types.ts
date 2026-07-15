/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ResponseStatus = "SIM" | "ERROU" | "NAO_RESPONDEU";

export interface InsightRecord {
  id?: string;
  insight: string;
  data: string; // YYYY-MM-DD
  divisao: string;
  respostas: Record<string, ResponseStatus>;
  observacao: string;
  criadoPor: string;
  criadoEm?: any;
}

export interface UserProfile {
  username: string;
  role: "ADMIN" | "SUB_DIRETOR";
  division: string | null;
}

export const USERS: Record<string, { pass: string; division: string | null; role: "ADMIN" | "SUB_DIRETOR" }> = {
  "STANN": { pass: "stan26!", division: null, role: "ADMIN" },
  "PINHAIS NORTE": { pass: "pnorte23!", division: "PINHAIS NORTE", role: "SUB_DIRETOR" },
  "COLOMBO": { pass: "colombo29!", division: "COLOMBO", role: "SUB_DIRETOR" },
  "PINHAIS SUL": { pass: "psul22!", division: "PINHAIS SUL", role: "SUB_DIRETOR" },
  "PIRAQUARA": { pass: "pira20!", division: "PIRAQUARA", role: "SUB_DIRETOR" },
  "EXTREMO LESTE": { pass: "extrem22!", division: "EXTREMO LESTE", role: "SUB_DIRETOR" },
  "QUATRO BARRAS": { pass: "quatro33!", division: "QUATRO BARRAS", role: "SUB_DIRETOR" },
  "BOCAIÚVA DO SUL": { pass: "boca09!", division: "BOCAIÚVA DO SUL", role: "SUB_DIRETOR" }
};

export const MEMBERS: Record<string, string[]> = {
  "PINHAIS NORTE": ["BASILIO", "BIOR", "QUAGGIO", "ARANHA", "CHINA"],
  "COLOMBO": ["BONSAI", "TIÃO", "BRUXO", "DEMBICKI", "CORDEIRO", "SKULL", "FRANK", "FERREIRA", "PINDUCA", "CARMO", "MILICO", "BALADAO", "MAMUTE"],
  "PINHAIS SUL": ["BRANDÃO", "VAL", "TOCACH", "SIZANOSKI", "MURARO", "GRINGO"],
  "PIRAQUARA": ["BARBEIRO", "CACHORRAO", "DANONE", "LUCIANO"],
  "EXTREMO LESTE": ["ANNES", "MELLO", "ELIAZ", "MACHADO", "RUSSEL", "YISUS", "DOC", "MINEIRO", "LUIS"],
  "QUATRO BARRAS": ["PRESTE", "WOOD", "PEZÃO", "GULIN", "DKSON", "AQUILES", "SMANIOTO"],
  "BOCAIÚVA DO SUL": ["MEIRA"]
};

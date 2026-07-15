/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  Skull, 
  Flame, 
  Download, 
  Printer, 
  Calendar, 
  LogOut, 
  Plus, 
  Users, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  BarChart3, 
  Loader2, 
  Lock,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Settings,
  UserPlus,
  ShieldAlert,
  Trash2,
  Edit2,
  Image as ImageIcon,
  Palette
} from "lucide-react";
import { db } from "./firebase";
import { 
  ResponseStatus, 
  InsightRecord, 
  UserProfile 
} from "./types";
import { 
  fetchDivisionInsights, 
  saveInsight, 
  fetchAllDivisionsInsights,
  fetchAppSettings,
  saveAppSettings,
  fetchUsersConfig,
  saveUserConfig,
  deleteUserConfig,
  fetchMembersConfig,
  saveDivisionMembers,
  deleteDivision,
  AppSettings,
  UserConfig
} from "./utils/firebaseService";
import { 
  exportDivisionToExcel, 
  exportAdminToExcel 
} from "./utils/excelService";

export default function App() {
  // Session authentication state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");

  // App settings & dynamic databases
  const [appSettings, setAppSettings] = useState<AppSettings>({
    logoUrl: "/logo.jpg",
    appName: "Insanos Insights",
    footerText: "OPERATIONAL NON PROHIBE • SI VIS PACEM PARA BELLUM"
  });
  const [dynamicUsers, setDynamicUsers] = useState<Record<string, UserConfig>>({});
  const [dynamicMembers, setDynamicMembers] = useState<Record<string, string[]>>({});

  // Loading state
  const [loading, setLoading] = useState(true);
  const [loadingData, setLoadingData] = useState(false);

  // Common filters state
  const [dateFilter, setDateFilter] = useState("15"); // "7", "15", "30", "todos", "custom"
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 15);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split("T")[0]);

  // Subdirector-specific state
  const [insightNum, setInsightNum] = useState("");
  const [insightDate, setInsightDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [memberStatuses, setMemberStatuses] = useState<Record<string, ResponseStatus>>({});
  const [observation, setObservation] = useState("");
  const [subRecords, setSubRecords] = useState<InsightRecord[]>([]);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  // Admin-specific state
  const [adminRecords, setAdminRecords] = useState<Record<string, InsightRecord[]>>({});
  const [collapsedDivisions, setCollapsedDivisions] = useState<Record<string, boolean>>({});
  
  // Admin dynamic administration tabs
  const [adminActiveTab, setAdminActiveTab] = useState<"insights" | "users" | "divisions" | "appearance">("insights");

  // Admin CRUD states
  // 1. Users CRUD
  const [editingUser, setEditingUser] = useState<UserConfig | null>(null);
  const [userFormUsername, setUserFormUsername] = useState("");
  const [userFormPass, setUserFormPass] = useState("");
  const [userFormRole, setUserFormRole] = useState<"ADMIN" | "SUB_DIRETOR">("SUB_DIRETOR");
  const [userFormDivision, setUserFormDivision] = useState("");
  const [userFormError, setUserFormError] = useState("");
  const [userFormSuccess, setUserFormSuccess] = useState("");

  // 2. Divisions & Members CRUD
  const [selectedDivisionForMembers, setSelectedDivisionForMembers] = useState<string | null>(null);
  const [newDivisionName, setNewDivisionName] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const [divisionError, setDivisionError] = useState("");
  const [divisionSuccess, setDivisionSuccess] = useState("");

  // 3. Appearance state
  const [appearanceLogo, setAppearanceLogo] = useState("");
  const [appearanceTitle, setAppearanceTitle] = useState("");
  const [appearanceFooter, setAppearanceFooter] = useState("");
  const [appearanceSuccess, setAppearanceSuccess] = useState("");

  // 4. Subdirector Member Management state & Local mode state
  const [newSubMemberName, setNewSubMemberName] = useState("");
  const [isLocalMode, setIsLocalMode] = useState(false);

  // INITIAL BOOTSTRAP AND DATA LOAD
  useEffect(() => {
    const bootstrapApp = async () => {
      setLoading(true);
      try {
        // Load settings and configs from Firestore (seeds automatically if empty)
        const settings = await fetchAppSettings();
        setAppSettings(settings);
        setAppearanceLogo(settings.logoUrl);
        setAppearanceTitle(settings.appName);
        setAppearanceFooter(settings.footerText);

        const users = await fetchUsersConfig();
        setDynamicUsers(users);

        const members = await fetchMembersConfig();
        setDynamicMembers(members);

        // Check if we are running in Local Storage Fallback mode
        setIsLocalMode(localStorage.getItem("insanos_use_local_fallback") === "true");

        // Auto-login from local storage if valid against dynamic database
        const savedUser = localStorage.getItem("perfil");
        if (savedUser && users[savedUser]) {
          const u = users[savedUser];
          setUser({
            username: savedUser,
            role: u.role,
            division: u.division
          });
        }
      } catch (err) {
        console.warn("Erro durante o carregamento inicial:", err);
      } finally {
        setLoading(false);
      }
    };

    bootstrapApp();
  }, []);

  // Sync date filter helpers
  useEffect(() => {
    if (dateFilter !== "custom") {
      const today = new Date();
      const prior = new Date();
      if (dateFilter === "7") {
        prior.setDate(today.getDate() - 7);
      } else if (dateFilter === "15") {
        prior.setDate(today.getDate() - 15);
      } else if (dateFilter === "30") {
        prior.setDate(today.getDate() - 30);
      } else if (dateFilter === "todos") {
        setStartDate("");
        setEndDate("");
        return;
      }
      setStartDate(prior.toISOString().split("T")[0]);
      setEndDate(today.toISOString().split("T")[0]);
    }
  }, [dateFilter]);

  // Fetch insights data dynamically depending on logged in user and filter
  useEffect(() => {
    if (!user) return;

    const loadInsights = async () => {
      setLoadingData(true);
      try {
        if (user.role === "SUB_DIRETOR" && user.division) {
          const recs = await fetchDivisionInsights(user.division);
          setSubRecords(recs);
          
          // Pre-populate default statuses for active division members
          const defaultStatuses: Record<string, ResponseStatus> = {};
          (dynamicMembers[user.division] || []).forEach(m => {
            defaultStatuses[m] = "NAO_RESPONDEU";
          });
          setMemberStatuses(defaultStatuses);
        } else if (user.role === "ADMIN") {
          const divisionsList = Object.keys(dynamicMembers);
          const recsMap = await fetchAllDivisionsInsights(divisionsList);
          setAdminRecords(recsMap);
        }
      } catch (err) {
        console.warn("Erro ao carregar registros de insights:", err);
      } finally {
        setLoadingData(false);
      }
    };

    loadInsights();
  }, [user, dynamicMembers]);

  // Handle user login
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    const usernameUpper = loginUser.trim().toUpperCase();
    const matchedUser = dynamicUsers[usernameUpper];

    if (matchedUser && matchedUser.pass === loginPass) {
      localStorage.setItem("perfil", usernameUpper);
      setUser({
        username: usernameUpper,
        role: matchedUser.role,
        division: matchedUser.division
      });
      setLoginUser("");
      setLoginPass("");
    } else {
      setLoginError("Usuário ou senha inválidos.");
    }
  };

  // Handle user logout
  const handleLogout = () => {
    localStorage.removeItem("perfil");
    setUser(null);
    setSubRecords([]);
    setAdminRecords({});
  };

  // Check if a record date is in the selected filter range
  const isDateInSelectedRange = (dateStr: string) => {
    if (!dateStr) return false;
    const [y, m, d] = dateStr.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateObj.setHours(0, 0, 0, 0);

    if (dateFilter === "todos") return true;

    if (startDate) {
      const [sy, sm, sd] = startDate.split("-").map(Number);
      const start = new Date(sy, sm - 1, sd);
      start.setHours(0, 0, 0, 0);
      if (dateObj < start) return false;
    }

    if (endDate) {
      const [ey, em, ed] = endDate.split("-").map(Number);
      const end = new Date(ey, em - 1, ed);
      end.setHours(23, 59, 59, 999);
      if (dateObj > end) return false;
    }

    return true;
  };

  // Handle submitting new Insight registration (Subdirector)
  const handleSaveInsight = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");

    if (!insightNum.trim()) {
      setFormError("Informe o número do insight!");
      return;
    }
    if (!insightDate) {
      setFormError("Informe a data!");
      return;
    }
    if (!user || !user.division) return;

    setLoadingData(true);
    try {
      await saveInsight(
        insightNum.trim(),
        insightDate,
        user.division,
        memberStatuses,
        observation,
        user.username
      );

      setFormSuccess(`Insight Nº ${insightNum} gravado com sucesso!`);
      setInsightNum("");
      setObservation("");

      // Re-fetch past history for this division
      const recs = await fetchDivisionInsights(user.division);
      setSubRecords(recs);

      // Reset statuses
      const defaultStatuses: Record<string, ResponseStatus> = {};
      (dynamicMembers[user.division] || []).forEach(m => {
        defaultStatuses[m] = "NAO_RESPONDEU";
      });
      setMemberStatuses(defaultStatuses);
    } catch (err: any) {
      setFormError(err.message || "Erro desconhecido ao salvar os dados.");
    } finally {
      setLoadingData(false);
    }
  };

  // Format date helper for localized BR format
  const formatBrDate = (dateStr: string) => {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  };

  // Calculate stats for a single division over the selected period
  const calculateDivisionStats = (divisionName: string, records: InsightRecord[]) => {
    const filteredRecords = records.filter(r => isDateInSelectedRange(r.data));
    const membersList = dynamicMembers[divisionName] || [];
    
    let totalConfirmations = 0;
    let totalErrors = 0;

    filteredRecords.forEach(rec => {
      membersList.forEach(member => {
        const res = rec.respostas?.[member];
        if (res === "SIM") totalConfirmations++;
        else if (res === "ERROU") totalErrors++;
      });
    });

    const possibleParticipations = filteredRecords.length * membersList.length;
    const rate = possibleParticipations > 0 ? (totalConfirmations / possibleParticipations) * 100 : 0;

    return {
      recordCount: filteredRecords.length,
      activeCount: totalConfirmations,
      errorCount: totalErrors,
      possibleCount: possibleParticipations,
      rate
    };
  };

  // Trigger Excel export for Subdirector
  const handleExportSubExcel = () => {
    if (!user || !user.division) return;
    const filtered = subRecords.filter(r => isDateInSelectedRange(r.data));
    exportDivisionToExcel(user.division, filtered, dynamicMembers[user.division] || []);
  };

  // Trigger Excel export for Admin
  const handleExportAdminExcel = () => {
    const summaryData = Object.keys(dynamicMembers).map(div => {
      const stats = calculateDivisionStats(div, adminRecords[div] || []);
      return {
        division: div,
        memberCount: (dynamicMembers[div] || []).length,
        activeCount: stats.activeCount,
        rate: stats.rate
      };
    });

    // Create a dictionary of filtered records per division
    const filteredRecordsMap: Record<string, InsightRecord[]> = {};
    Object.keys(dynamicMembers).forEach(div => {
      filteredRecordsMap[div] = (adminRecords[div] || []).filter(r => isDateInSelectedRange(r.data));
    });

    const dateRangeLabel = dateFilter === "todos" 
      ? "Todo_o_Periodo" 
      : `${startDate}_a_${endDate}`;

    exportAdminToExcel(summaryData, filteredRecordsMap, dynamicMembers, dateRangeLabel);
  };

  // --- ADMIN ACTIONS: USERS CONFIG ---
  const handleSaveUserForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError("");
    setUserFormSuccess("");

    const usernameClean = userFormUsername.trim().toUpperCase();
    if (!usernameClean) {
      setUserFormError("O nome de usuário é obrigatório.");
      return;
    }
    if (!userFormPass.trim()) {
      setUserFormError("A senha é obrigatória.");
      return;
    }

    setLoadingData(true);
    try {
      const newUserObj: UserConfig = {
        username: usernameClean,
        pass: userFormPass,
        role: userFormRole,
        division: userFormRole === "ADMIN" ? null : userFormDivision || null
      };

      await saveUserConfig(newUserObj);

      // Reload users from db
      const users = await fetchUsersConfig();
      setDynamicUsers(users);

      setUserFormSuccess(`Usuário ${usernameClean} gravado com sucesso!`);
      
      // Reset form
      setUserFormUsername("");
      setUserFormPass("");
      setUserFormRole("SUB_DIRETOR");
      setUserFormDivision("");
      setEditingUser(null);
    } catch (err: any) {
      setUserFormError(err.message || "Erro ao salvar usuário.");
    } finally {
      setLoadingData(false);
    }
  };

  const handleEditUserClick = (u: UserConfig) => {
    setEditingUser(u);
    setUserFormUsername(u.username);
    setUserFormPass(u.pass);
    setUserFormRole(u.role);
    setUserFormDivision(u.division || "");
    setUserFormError("");
    setUserFormSuccess("");
  };

  const handleDeleteUserClick = async (username: string) => {
    if (username === user?.username) {
      alert("Você não pode deletar sua própria conta ativa.");
      return;
    }
    if (!confirm(`Tem certeza de que deseja excluir permanentemente o usuário ${username}?`)) {
      return;
    }

    setLoadingData(true);
    try {
      await deleteUserConfig(username);
      const users = await fetchUsersConfig();
      setDynamicUsers(users);
      alert(`Usuário ${username} removido com sucesso.`);
    } catch (err: any) {
      alert("Erro ao remover usuário: " + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  // --- ADMIN ACTIONS: DIVISIONS AND MEMBERS ---
  const handleCreateDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    setDivisionError("");
    setDivisionSuccess("");

    const divClean = newDivisionName.trim().toUpperCase();
    if (!divClean) {
      setDivisionError("Informe um nome para a divisão.");
      return;
    }

    if (dynamicMembers[divClean]) {
      setDivisionError("Esta divisão já existe.");
      return;
    }

    setLoadingData(true);
    try {
      await saveDivisionMembers(divClean, []);
      const members = await fetchMembersConfig();
      setDynamicMembers(members);
      setDivisionSuccess(`Divisão ${divClean} criada!`);
      setNewDivisionName("");
      setSelectedDivisionForMembers(divClean);
    } catch (err: any) {
      setDivisionError(err.message || "Erro ao criar divisão.");
    } finally {
      setLoadingData(false);
    }
  };

  const handleDeleteDivisionClick = async (divName: string) => {
    if (!confirm(`⚠️ ALERTA: Excluir a divisão ${divName} apagará seus integrantes do painel de controle. Deseja prosseguir?`)) {
      return;
    }

    setLoadingData(true);
    try {
      await deleteDivision(divName);
      const members = await fetchMembersConfig();
      setDynamicMembers(members);
      if (selectedDivisionForMembers === divName) {
        setSelectedDivisionForMembers(null);
      }
      alert(`Divisão ${divName} excluída com sucesso.`);
    } catch (err: any) {
      alert("Erro ao excluir divisão: " + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDivisionForMembers) return;
    setDivisionError("");
    setDivisionSuccess("");

    const memberClean = newMemberName.trim().toUpperCase();
    if (!memberClean) {
      setDivisionError("Digite o nome do integrante.");
      return;
    }

    const currentList = dynamicMembers[selectedDivisionForMembers] || [];
    if (currentList.includes(memberClean)) {
      setDivisionError("Este integrante já está nesta divisão.");
      return;
    }

    const updatedList = [...currentList, memberClean];
    setLoadingData(true);
    try {
      await saveDivisionMembers(selectedDivisionForMembers, updatedList);
      const members = await fetchMembersConfig();
      setDynamicMembers(members);
      setDivisionSuccess(`Integrante ${memberClean} adicionado a ${selectedDivisionForMembers}!`);
      setNewMemberName("");
    } catch (err: any) {
      setDivisionError(err.message || "Erro ao adicionar integrante.");
    } finally {
      setLoadingData(false);
    }
  };

  const handleRemoveMember = async (divName: string, memberToRemove: string) => {
    if (!confirm(`Deseja remover o integrante ${memberToRemove} da divisão ${divName}?`)) {
      return;
    }

    const currentList = dynamicMembers[divName] || [];
    const updatedList = currentList.filter(m => m !== memberToRemove);

    setLoadingData(true);
    try {
      await saveDivisionMembers(divName, updatedList);
      const members = await fetchMembersConfig();
      setDynamicMembers(members);
    } catch (err: any) {
      alert("Erro ao remover integrante: " + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  // --- SUB_DIRETOR ACTIONS: MANAGE MEMBERS ---
  const handleSubAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.division) return;
    const memberClean = newSubMemberName.trim().toUpperCase();
    if (!memberClean) return;

    const currentList = dynamicMembers[user.division] || [];
    if (currentList.includes(memberClean)) {
      alert("Este integrante já está nesta divisão.");
      return;
    }

    const updatedList = [...currentList, memberClean];
    setLoadingData(true);
    try {
      await saveDivisionMembers(user.division, updatedList);
      const members = await fetchMembersConfig();
      setDynamicMembers(members);
      setNewSubMemberName("");

      // Update local storage status
      setIsLocalMode(localStorage.getItem("insanos_use_local_fallback") === "true");

      // Set default status for form check-in list
      setMemberStatuses(prev => ({
        ...prev,
        [memberClean]: "NAO_RESPONDEU"
      }));
    } catch (err: any) {
      alert("Erro ao adicionar integrante: " + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  const handleSubRemoveMember = async (memberToRemove: string) => {
    if (!user || !user.division) return;
    if (!confirm(`Deseja realmente remover o integrante ${memberToRemove} de sua divisão?`)) {
      return;
    }

    const currentList = dynamicMembers[user.division] || [];
    const updatedList = currentList.filter(m => m !== memberToRemove);

    setLoadingData(true);
    try {
      await saveDivisionMembers(user.division, updatedList);
      const members = await fetchMembersConfig();
      setDynamicMembers(members);

      // Update local storage status
      setIsLocalMode(localStorage.getItem("insanos_use_local_fallback") === "true");

      // Delete from active form status mapping
      setMemberStatuses(prev => {
        const copy = { ...prev };
        delete copy[memberToRemove];
        return copy;
      });
    } catch (err: any) {
      alert("Erro ao remover integrante: " + err.message);
    } finally {
      setLoadingData(false);
    }
  };

  // --- ADMIN ACTIONS: APPEARANCE CONFIG ---
  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppearanceSuccess("");

    if (!appearanceTitle.trim()) {
      alert("O título do aplicativo não pode estar vazio.");
      return;
    }

    setLoadingData(true);
    try {
      const updatedSettings: AppSettings = {
        logoUrl: appearanceLogo.trim() || "/logo.jpg",
        appName: appearanceTitle.trim(),
        footerText: appearanceFooter.trim() || "OPERATIONAL NON PROHIBE • SI VIS PACEM PARA BELLUM"
      };

      await saveAppSettings(updatedSettings);
      setAppSettings(updatedSettings);
      setAppearanceSuccess("Configurações de aparência aplicadas com sucesso!");
    } catch (err: any) {
      alert("Erro ao salvar aparência: " + err.message);
    } finally {
      setLoadingData(false);
    }
  };


  // LOADING INITIAL STATE
  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="animate-spin text-red-500" size={48} />
          <h2 className="text-sm font-mono text-neutral-400 uppercase tracking-widest animate-pulse">
            Carregando configurações...
          </h2>
        </div>
      </div>
    );
  }

  // --- LOGIN PANEL (IF NOT LOGGED IN) ---
  if (!user) {
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col justify-between font-sans relative overflow-hidden">
        {/* Ambient background decoration */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-red-950/10 blur-3xl pointer-events-none rounded-full" />

        <div className="flex-1 flex flex-col items-center justify-center p-6 relative z-10">
          <div className="w-full max-w-md bg-neutral-900/90 backdrop-blur border border-neutral-800 rounded-2xl shadow-2xl p-8 relative overflow-hidden">
            {/* Red accent ribbon at top */}
            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-red-600 via-neutral-900 to-red-600" />

            <div className="flex flex-col items-center mb-8">
              {/* Logo with clean default fallback */}
              <div className="relative mb-4 flex items-center justify-center">
                <img 
                  src={appSettings.logoUrl} 
                  alt="Logo" 
                  className="max-h-36 w-auto rounded-lg shadow-lg border border-neutral-800 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
                {/* Fallback avatar icon if logo doesn't load */}
                <div className="hidden absolute inset-0 bg-neutral-800 border border-neutral-700 rounded-full flex items-center justify-center text-neutral-400">
                  <Skull size={40} className="text-red-500" />
                </div>
              </div>

              <h1 className="text-2xl font-bold font-display tracking-wider text-center text-red-500 uppercase">
                {appSettings.appName}
              </h1>
              <p className="text-neutral-400 text-3xs mt-1 uppercase font-mono tracking-widest">
                Painel de Lançamento de Insights
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1.5">
                  Usuário / Divisão
                </label>
                <input 
                  type="text" 
                  className="w-full px-4 py-2.5 bg-neutral-950/80 border border-neutral-800 rounded-lg text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-medium transition"
                  placeholder="EX: COLOMBO, STANN"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1.5">
                  Senha Secreta
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-neutral-500">
                    <Lock size={15} />
                  </span>
                  <input 
                    type="password" 
                    className="w-full pl-10 pr-4 py-2.5 bg-neutral-950/80 border border-neutral-800 rounded-lg text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-medium transition"
                    placeholder="Sua senha"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    required
                  />
                </div>
              </div>

              {loginError && (
                <div className="p-3 bg-red-950/40 border border-red-900 rounded-lg text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <button 
                type="submit" 
                className="w-full py-3 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold uppercase tracking-wider text-xs rounded-lg transition-all flex items-center justify-center gap-2 border border-red-500 shadow-lg shadow-red-950/50 cursor-pointer"
              >
                <Flame size={16} />
                Entrar no Sistema
              </button>
            </form>
          </div>
        </div>

        <footer className="py-6 text-center text-xs text-neutral-600 font-mono select-none px-4">
          {appSettings.footerText}
        </footer>
      </div>
    );
  }

  // --- PERIOD FILTERS HEADER RENDERING ---
  const renderPeriodSelector = () => {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 no-print shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-neutral-400 font-mono text-xs uppercase mr-2 flex items-center gap-1">
            <Calendar size={14} className="text-red-500" />
            Filtrar Dias:
          </span>
          <button 
            type="button"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition ${dateFilter === "7" ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
            onClick={() => setDateFilter("7")}
          >
            Últimos 7 Dias
          </button>
          <button 
            type="button"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition ${dateFilter === "15" ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
            onClick={() => setDateFilter("15")}
          >
            Últimos 15 Dias
          </button>
          <button 
            type="button"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition ${dateFilter === "30" ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
            onClick={() => setDateFilter("30")}
          >
            Últimos 30 Dias
          </button>
          <button 
            type="button"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition ${dateFilter === "todos" ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
            onClick={() => setDateFilter("todos")}
          >
            Total Geral
          </button>
          <button 
            type="button"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition ${dateFilter === "custom" ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}
            onClick={() => setDateFilter("custom")}
          >
            Período Livre
          </button>
        </div>

        {dateFilter === "custom" && (
          <div className="flex items-center gap-2">
            <input 
              type="date"
              className="px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:border-red-600"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <span className="text-neutral-500 font-mono text-xs">até</span>
            <input 
              type="date"
              className="px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:border-red-600"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        )}

        <div className="text-xs text-neutral-400 font-mono bg-neutral-950 px-3 py-1.5 rounded-lg border border-neutral-800">
          Vigência: {dateFilter === "todos" ? "Histórico Completo" : `${formatBrDate(startDate)} a ${formatBrDate(endDate)}`}
        </div>
      </div>
    );
  };


  // --- SUBDIRECTOR PANEL VIEW ---
  if (user.role === "SUB_DIRETOR" && user.division) {
    const divisionMembers = dynamicMembers[user.division] || [];
    const stats = calculateDivisionStats(user.division, subRecords);
    const filteredSubRecords = subRecords.filter(r => isDateInSelectedRange(r.data));

    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans relative">
        {/* Header decoration */}
        <div className="absolute top-0 left-0 w-full h-1 bg-red-600 no-print" />

        {/* Global Loading Overlay */}
        {loadingData && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 no-print">
            <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl flex flex-col items-center gap-3">
              <Loader2 className="animate-spin text-red-500" size={32} />
              <p className="text-sm font-mono text-neutral-300 uppercase tracking-wider">Gravando alterações no banco...</p>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="bg-neutral-900/60 backdrop-blur border-b border-neutral-800 py-4 px-6 sticky top-0 z-30 flex items-center justify-between no-print shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-neutral-800 border border-red-600 rounded-full flex items-center justify-center text-red-500">
              <Skull size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold font-display uppercase tracking-wide text-red-500 flex items-center gap-2">
                <span>{user.division}</span>
                <span className="text-neutral-500 text-xs font-normal lowercase tracking-normal">({appSettings.appName})</span>
              </h2>
              <p className="text-3xs text-neutral-400 font-mono uppercase tracking-widest">Painel de Lançamento – Subdiretoria</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Visual indication of logo thumbnail */}
            <img src={appSettings.logoUrl} className="w-8 h-8 rounded border border-neutral-800 object-contain" alt="mini logo" onError={(e) => {e.currentTarget.style.display="none";}} />
            
            <button 
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 bg-neutral-800 hover:bg-neutral-700 hover:text-red-400 rounded-lg text-xs font-bold uppercase transition cursor-pointer"
            >
              <LogOut size={14} />
              Sair
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
          
          {isLocalMode && (
            <div className="bg-yellow-950/40 border border-yellow-900/60 p-4 rounded-xl text-yellow-400 text-xs flex items-center gap-3 font-mono no-print">
              <ShieldAlert size={20} className="shrink-0 text-yellow-500 animate-pulse" />
              <div>
                <p className="font-bold uppercase tracking-wider">Modo de Contingência Local Ativo</p>
                <p className="text-3xs text-neutral-400 mt-0.5">Detectamos limitações de permissão na sua conta externa do Firebase. O sistema ativou o armazenamento local seguro (LocalStorage) para que você possa continuar registrando, inserindo membros e extraindo relatórios normalmente sem qualquer perda de dados nesta sessão.</p>
              </div>
            </div>
          )}

          {/* Section: Period filter bar first */}
          {renderPeriodSelector()}

          {/* Metrics section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
            <div className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex items-center gap-4 shadow">
              <div className="p-3 bg-red-950/40 text-red-500 rounded-lg border border-red-900/50">
                <Users size={20} />
              </div>
              <div>
                <p className="text-3xs text-neutral-400 font-mono uppercase tracking-wider">Integrantes Cadastrados</p>
                <p className="text-2xl font-bold font-display">{divisionMembers.length}</p>
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex items-center gap-4 shadow">
              <div className="p-3 bg-red-950/40 text-red-500 rounded-lg border border-red-900/50">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <p className="text-3xs text-neutral-400 font-mono uppercase tracking-wider">Respostas Confirmadas</p>
                <p className="text-2xl font-bold font-display">{stats.activeCount}</p>
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex items-center gap-4 shadow">
              <div className="p-3 bg-red-950/40 text-red-500 rounded-lg border border-red-900/50">
                <BarChart3 size={20} />
              </div>
              <div className="flex-1">
                <p className="text-3xs text-neutral-400 font-mono uppercase tracking-wider">Aproveitamento (Vigência)</p>
                <div className="flex items-center gap-3">
                  <p className="text-2xl font-bold font-display">{stats.rate.toFixed(1)}%</p>
                  <div className="flex-1 h-2 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
                    <div className="h-full bg-red-600 rounded-full" style={{ width: `${Math.min(100, stats.rate)}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Form and History Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left Column: Form to submit insights & Member manager */}
            <div className="lg:col-span-5 space-y-6 no-print">
              
              {/* Card: Registrar Novo Lançamento */}
              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                <div className="border-b border-neutral-800 pb-3 flex items-center gap-2">
                  <Plus size={16} className="text-red-500" />
                  <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                    Registrar Novo Lançamento
                  </h3>
                </div>

                {divisionMembers.length === 0 ? (
                  <div className="p-4 text-center bg-neutral-950 border border-neutral-800 rounded-lg">
                    <AlertCircle size={24} className="mx-auto text-yellow-500 mb-2" />
                    <p className="text-xs text-neutral-400 uppercase font-mono tracking-wider">Sem Integrantes</p>
                    <p className="text-3xs text-neutral-500 mt-1">Por favor, cadastre novos integrantes para sua divisão no painel abaixo para realizar os lançamentos.</p>
                  </div>
                ) : (
                  <form onSubmit={handleSaveInsight} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                          Insight Nº
                        </label>
                        <input 
                          type="number" 
                          placeholder="Ex: 66"
                          className="w-full px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-mono"
                          value={insightNum}
                          onChange={(e) => setInsightNum(e.target.value)}
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                          Data Lançamento
                        </label>
                        <input 
                          type="date" 
                          className="w-full px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-mono"
                          value={insightDate}
                          onChange={(e) => setInsightDate(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    {/* Members Selection List */}
                    <div>
                      <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1.5">
                        Check-In de Participação
                      </label>
                      <div className="bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden max-h-60 overflow-y-auto no-scrollbar">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-neutral-900 text-neutral-400 border-b border-neutral-800 uppercase font-mono text-3xs tracking-widest sticky top-0">
                            <tr>
                              <th className="p-2 pl-3">Integrante</th>
                              <th className="p-2 pr-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-900">
                            {divisionMembers.map(member => (
                              <tr key={member} className="hover:bg-neutral-900/40">
                                <td className="p-2.5 pl-3 font-medium text-neutral-300 uppercase font-mono text-xs">{member}</td>
                                <td className="p-2 pr-3 text-right">
                                  <select 
                                    className={`text-3xs font-bold uppercase py-1 px-2.5 rounded-md border focus:outline-none cursor-pointer ${
                                      memberStatuses[member] === "SIM" 
                                        ? "bg-green-950/60 text-green-400 border-green-800" 
                                        : memberStatuses[member] === "ERROU"
                                        ? "bg-red-950/60 text-red-400 border-red-800"
                                        : "bg-neutral-800 text-neutral-400 border-neutral-700"
                                    }`}
                                    value={memberStatuses[member] || "NAO_RESPONDEU"}
                                    onChange={(e) => setMemberStatuses({
                                      ...memberStatuses,
                                      [member]: e.target.value as ResponseStatus
                                    })}
                                  >
                                    <option value="NAO_RESPONDEU">Não Respondeu</option>
                                    <option value="SIM">Respondeu (SIM)</option>
                                    <option value="ERROU">Errou</option>
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                        Observações da Divisão
                      </label>
                      <textarea 
                        className="w-full px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600"
                        placeholder="Alguma anotação interna..."
                        rows={2}
                        value={observation}
                        onChange={(e) => setObservation(e.target.value)}
                      />
                    </div>

                    {formError && (
                      <div className="p-3 bg-red-950/40 border border-red-900 rounded-lg text-red-400 text-xs flex items-center gap-2 font-mono">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    {formSuccess && (
                      <div className="p-3 bg-green-950/40 border border-green-900 rounded-lg text-green-400 text-xs flex items-center gap-2 font-mono">
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>{formSuccess}</span>
                      </div>
                    )}

                    <button 
                      type="submit"
                      className="w-full py-2.5 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all border border-red-500 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Plus size={16} />
                      Salvar Registro no Banco
                    </button>
                  </form>
                )}
              </section>

              {/* Card: Gerenciar Integrantes da Divisão */}
              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                <div className="border-b border-neutral-800 pb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users size={16} className="text-red-500" />
                    <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                      Gerenciar Integrantes
                    </h3>
                  </div>
                  <span className="text-neutral-500 text-3xs font-mono font-bold uppercase bg-neutral-950 border border-neutral-800 px-2.5 py-0.5 rounded-full">
                    {divisionMembers.length} Ativos
                  </span>
                </div>

                {/* Add member form */}
                <form onSubmit={handleSubAddMember} className="flex gap-2">
                  <input 
                    type="text"
                    placeholder="NOME DO INTEGRANTE"
                    className="flex-1 px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-mono font-bold uppercase"
                    value={newSubMemberName}
                    onChange={(e) => setNewSubMemberName(e.target.value)}
                    required
                  />
                  <button 
                    type="submit"
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white rounded-lg text-xs font-bold uppercase transition flex items-center gap-1 border border-red-500 cursor-pointer shrink-0"
                  >
                    <Plus size={12} />
                    Adicionar
                  </button>
                </form>

                {/* Members List */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-lg max-h-52 overflow-y-auto no-scrollbar">
                  {divisionMembers.length === 0 ? (
                    <p className="text-3xs text-neutral-500 text-center py-6 font-mono uppercase tracking-wider">Nenhum integrante cadastrado.</p>
                  ) : (
                    <div className="divide-y divide-neutral-900">
                      {divisionMembers.map((m) => (
                        <div key={m} className="p-2.5 flex items-center justify-between hover:bg-neutral-900/40">
                          <span className="font-mono text-xs text-neutral-300 font-bold uppercase">{m}</span>
                          <button
                            type="button"
                            onClick={() => handleSubRemoveMember(m)}
                            className="p-1.5 bg-red-950/40 hover:bg-red-900/40 text-red-400 hover:text-red-300 rounded border border-red-900/20 transition cursor-pointer"
                            title={`Remover ${m}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

            </div>

            {/* Right Column: History table & specific Excel downloads */}
            <section className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
              <div className="border-b border-neutral-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BarChart3 size={16} className="text-red-500" />
                  <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                    Sua Planilha de Lançamentos
                  </h3>
                </div>

                <div className="flex items-center gap-2 no-print">
                  <button 
                    onClick={handleExportSubExcel}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-green-900/50 hover:bg-green-800 text-green-300 hover:text-white border border-green-800 rounded-lg text-2xs font-bold uppercase transition shadow cursor-pointer"
                    title="Exportar seus dados históricos filtrados para Excel"
                    disabled={filteredSubRecords.length === 0}
                  >
                    <FileSpreadsheet size={12} />
                    Exportar seu Excel
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[500px]">
                  <thead className="bg-neutral-900 text-neutral-400 border-b border-neutral-800 uppercase font-mono text-3xs tracking-widest">
                    <tr>
                      <th className="p-2.5 pl-3">Insight</th>
                      <th className="p-2.5">Data</th>
                      <th className="p-2.5">Participações</th>
                      <th className="p-2.5 pr-3">Observações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-900 text-neutral-300">
                    {filteredSubRecords.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-neutral-500 font-mono uppercase tracking-wider text-2xs">
                          Nenhum lançamento no período selecionado.
                        </td>
                      </tr>
                    ) : (
                      filteredSubRecords.map((rec) => {
                        const yesCount = Object.values(rec.respostas || {}).filter(v => v === "SIM").length;
                        const totalCount = Object.keys(rec.respostas || {}).length;
                        
                        return (
                          <tr key={rec.id || rec.insight} className="hover:bg-neutral-900/20">
                            <td className="p-3 pl-3 font-bold font-mono text-red-500">
                              #{rec.insight}
                            </td>
                            <td className="p-3 font-mono text-2xs text-neutral-400">
                              {formatBrDate(rec.data)}
                            </td>
                            <td className="p-3">
                              <span className="inline-flex items-center gap-1 bg-neutral-900 px-2.5 py-0.5 rounded-full text-2xs font-bold text-neutral-300 border border-neutral-800 font-mono">
                                <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                {yesCount} / {totalCount}
                              </span>
                            </td>
                            <td className="p-3 pr-3 text-neutral-400 text-2xs truncate max-w-[200px]" title={rec.observacao}>
                              {rec.observacao || <span className="italic text-neutral-700 font-mono text-3xs">Sem observação</span>}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

          </div>
        </main>

        <footer className="py-6 mt-12 bg-neutral-950 border-t border-neutral-900 text-center text-2xs text-neutral-600 font-mono no-print">
          {appSettings.footerText}
        </footer>
      </div>
    );
  }

  // --- ADMIN PORTAL VIEW (STANN) ---
  if (user.role === "ADMIN") {
    // 1. Calculate General Summary statistics dynamically
    const summaryData = Object.keys(dynamicMembers).map((div) => {
      const stats = calculateDivisionStats(div, adminRecords[div] || []);
      return {
        division: div,
        memberCount: (dynamicMembers[div] || []).length,
        recordCount: stats.recordCount,
        activeCount: stats.activeCount,
        possibleCount: stats.possibleCount,
        rate: stats.rate
      };
    });

    // Sort divisions by rate descending for the leaderboard
    const sortedSummary = [...summaryData].sort((a, b) => b.rate - a.rate);

    // Calculate overall statistics
    const allUniqueInsights = new Set<string>();
    let grandActiveCount = 0;
    let grandPossibleCount = 0;

    Object.keys(adminRecords).forEach((div) => {
      const filtered = (adminRecords[div] || []).filter(r => isDateInSelectedRange(r.data));
      filtered.forEach(r => {
        allUniqueInsights.add(r.insight);
        grandActiveCount += Object.values(r.respostas || {}).filter(v => v === "SIM").length;
      });
      grandPossibleCount += filtered.reduce((acc, r) => acc + Object.keys(r.respostas || {}).length, 0);
    });

    const averageRate = grandPossibleCount > 0 ? (grandActiveCount / grandPossibleCount) * 100 : 0;
    const bestDivision = sortedSummary.length > 0 && sortedSummary[0].rate > 0 ? sortedSummary[0].division : "-";

    const printDateStr = new Date().toLocaleDateString("pt-BR") + " às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    const toggleCollapse = (divName: string) => {
      setCollapsedDivisions(prev => ({
        ...prev,
        [divName]: !prev[divName]
      }));
    };

    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans relative">
        {/* Header decoration border */}
        <div className="absolute top-0 left-0 w-full h-1 bg-red-600 no-print" />

        {/* Global Action Loading overlay */}
        {loadingData && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 no-print">
            <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-xl flex flex-col items-center gap-3">
              <Loader2 className="animate-spin text-red-500" size={32} />
              <p className="text-sm font-mono text-neutral-300 uppercase tracking-wider">Gravando no banco de dados...</p>
            </div>
          </div>
        )}

        {/* --- PRINT ONLY HEADER --- */}
        <div className="hidden print-only text-black py-4 border-b border-neutral-400 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <img src={appSettings.logoUrl} alt="Logo" className="h-16 w-auto border border-neutral-300 rounded object-contain" onError={(e) => {e.currentTarget.style.display="none";}} />
              <div>
                <h1 className="text-xl font-bold uppercase tracking-wider">{appSettings.appName}</h1>
                <p className="text-xs uppercase font-mono text-neutral-600">Relatório Consolidado de Participação - STANN</p>
              </div>
            </div>
            <div className="text-right font-mono text-2xs text-neutral-600">
              <p>Período: {dateFilter === "todos" ? "Total Geral" : `${formatBrDate(startDate)} a ${formatBrDate(endDate)}`}</p>
              <p>Gerado em: {printDateStr}</p>
            </div>
          </div>
        </div>

        {/* --- WEB NAVIGATION HEADER --- */}
        <header className="bg-neutral-900/80 backdrop-blur border-b border-neutral-800 py-3.5 px-6 sticky top-0 z-30 flex items-center justify-between no-print shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-neutral-800 border border-red-600 rounded-full flex items-center justify-center text-red-500">
              <Skull size={18} />
            </div>
            <div>
              <h2 className="text-md font-bold font-display uppercase tracking-wider text-red-500">
                Relatório Geral STANN
              </h2>
              <p className="text-3xs text-neutral-400 font-mono uppercase tracking-widest">Portal de Gestão de Motoclube</p>
            </div>
          </div>

          {/* Admin Navigation Tabs */}
          <nav className="hidden md:flex items-center bg-neutral-950 border border-neutral-800 p-1 rounded-lg">
            <button
              onClick={() => setAdminActiveTab("insights")}
              className={`px-3 py-1.5 text-3xs font-bold uppercase tracking-wider rounded transition flex items-center gap-1.5 cursor-pointer ${adminActiveTab === "insights" ? "bg-red-600 text-white" : "text-neutral-400 hover:text-neutral-200"}`}
            >
              <BarChart3 size={12} />
              Insights & Ranking
            </button>
            <button
              onClick={() => setAdminActiveTab("users")}
              className={`px-3 py-1.5 text-3xs font-bold uppercase tracking-wider rounded transition flex items-center gap-1.5 cursor-pointer ${adminActiveTab === "users" ? "bg-red-600 text-white" : "text-neutral-400 hover:text-neutral-200"}`}
            >
              <Users size={12} />
              Usuários ({Object.keys(dynamicUsers).length})
            </button>
            <button
              onClick={() => setAdminActiveTab("divisions")}
              className={`px-3 py-1.5 text-3xs font-bold uppercase tracking-wider rounded transition flex items-center gap-1.5 cursor-pointer ${adminActiveTab === "divisions" ? "bg-red-600 text-white" : "text-neutral-400 hover:text-neutral-200"}`}
            >
              <Settings size={12} />
              Divisões
            </button>
            <button
              onClick={() => setAdminActiveTab("appearance")}
              className={`px-3 py-1.5 text-3xs font-bold uppercase tracking-wider rounded transition flex items-center gap-1.5 cursor-pointer ${adminActiveTab === "appearance" ? "bg-red-600 text-white" : "text-neutral-400 hover:text-neutral-200"}`}
            >
              <Palette size={12} />
              Aparência & Logo
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <img src={appSettings.logoUrl} className="w-8 h-8 rounded border border-neutral-800 object-contain" alt="mini logo" onError={(e) => {e.currentTarget.style.display="none";}} />
            <button 
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 hover:text-red-400 rounded-lg text-xs font-bold uppercase transition cursor-pointer"
            >
              <LogOut size={13} />
              Sair
            </button>
          </div>
        </header>

        {/* MOBILE NAVIGATION BAR (no-print) */}
        <div className="md:hidden bg-neutral-900 border-b border-neutral-800 p-2 flex justify-around no-print overflow-x-auto gap-2">
          <button
            onClick={() => setAdminActiveTab("insights")}
            className={`px-2 py-1 text-3xs font-bold uppercase rounded ${adminActiveTab === "insights" ? "bg-red-600 text-white" : "text-neutral-400"}`}
          >
            Insights
          </button>
          <button
            onClick={() => setAdminActiveTab("users")}
            className={`px-2 py-1 text-3xs font-bold uppercase rounded ${adminActiveTab === "users" ? "bg-red-600 text-white" : "text-neutral-400"}`}
          >
            Usuários
          </button>
          <button
            onClick={() => setAdminActiveTab("divisions")}
            className={`px-2 py-1 text-3xs font-bold uppercase rounded ${adminActiveTab === "divisions" ? "bg-red-600 text-white" : "text-neutral-400"}`}
          >
            Divisões
          </button>
          <button
            onClick={() => setAdminActiveTab("appearance")}
            className={`px-2 py-1 text-3xs font-bold uppercase rounded ${adminActiveTab === "appearance" ? "bg-red-600 text-white" : "text-neutral-400"}`}
          >
            Aparência
          </button>
        </div>

        {/* WORKSPACE CONTENT CONTAINER */}
        <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
          
          {isLocalMode && (
            <div className="bg-yellow-950/40 border border-yellow-900/60 p-4 rounded-xl text-yellow-400 text-xs flex items-center gap-3 font-mono no-print">
              <ShieldAlert size={20} className="shrink-0 text-yellow-500 animate-pulse" />
              <div>
                <p className="font-bold uppercase tracking-wider">Modo de Contingência Local Ativo</p>
                <p className="text-3xs text-neutral-400 mt-0.5">Detectamos limitações de permissão na sua conta externa do Firebase. O sistema ativou o armazenamento local seguro (LocalStorage) para que você possa continuar registrando, inserindo membros e extraindo relatórios normalmente sem qualquer perda de dados nesta sessão.</p>
              </div>
            </div>
          )}
          
          {/* --- TAB 1: INSIGHTS & REPORTS (STAN ORIGINAL RELATORIOS) --- */}
          {(adminActiveTab === "insights" || window.matchMedia("print").matches) && (
            <div className="space-y-6">
              
              {/* Filter controls */}
              {renderPeriodSelector()}

              {/* Quick stats metrics cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
                <div className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex items-center gap-4 shadow">
                  <div className="p-3 bg-red-950/40 text-red-500 rounded-lg border border-red-900/50">
                    <Calendar size={20} />
                  </div>
                  <div>
                    <p className="text-3xs text-neutral-400 font-mono uppercase tracking-wider">Lançamentos Coletados</p>
                    <p className="text-2xl font-bold font-display">{allUniqueInsights.size}</p>
                  </div>
                </div>

                <div className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex items-center gap-4 shadow">
                  <div className="p-3 bg-red-950/40 text-red-500 rounded-lg border border-red-900/50">
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <p className="text-3xs text-neutral-400 font-mono uppercase tracking-wider">Check-ins Confirmados</p>
                    <p className="text-2xl font-bold font-display">{grandActiveCount}</p>
                  </div>
                </div>

                <div className="bg-neutral-900 border border-neutral-800 p-4 rounded-xl flex items-center gap-4 shadow">
                  <div className="p-3 bg-red-950/40 text-red-500 rounded-lg border border-red-900/50">
                    <Flame size={20} />
                  </div>
                  <div>
                    <p className="text-3xs text-neutral-400 font-mono uppercase tracking-wider">Aproveitamento Médio</p>
                    <p className="text-2xl font-bold font-display text-red-500">{averageRate.toFixed(1)}%</p>
                  </div>
                </div>
              </div>

              {/* Excel/PDF Exports Actions for Admin */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center justify-between no-print gap-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert size={16} className="text-red-500" />
                  <p className="text-xs font-mono text-neutral-300 uppercase tracking-wider">Ações de Exportação Oficial</p>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={handleExportAdminExcel}
                    className="flex items-center gap-1.5 px-4 py-2 bg-green-900/60 hover:bg-green-800 text-green-300 hover:text-white border border-green-700 rounded-lg text-xs font-bold uppercase transition shadow cursor-pointer"
                  >
                    <FileSpreadsheet size={14} />
                    Exportar Planilha Completa (Excel)
                  </button>

                  <button 
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 hover:text-red-400 rounded-lg text-xs font-bold uppercase transition border border-neutral-700 shadow cursor-pointer"
                  >
                    <Printer size={14} />
                    Imprimir Relatório (PDF / Papel)
                  </button>
                </div>
              </div>

              {/* Ranking Leaderboard */}
              <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl print-card">
                <div className="border-b border-neutral-800 pb-3 flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500 flex items-center gap-2">
                    <BarChart3 size={16} />
                    <span>Ranking e Rendimento das Divisões</span>
                  </h3>
                  <span className="text-neutral-500 font-mono text-3xs uppercase hidden print-only">
                    {appSettings.appName} • GERADO EM {printDateStr}
                  </span>
                </div>

                <div className="overflow-hidden rounded-lg overflow-x-auto border border-neutral-800/60">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-950 text-neutral-400 border-b border-neutral-800 uppercase font-mono text-3xs tracking-widest">
                      <tr>
                        <th className="p-3 pl-4">Posição / Divisão</th>
                        <th className="p-3 text-center">Integrantes</th>
                        <th className="p-3 text-center">Lançamentos</th>
                        <th className="p-3 text-center">Participações</th>
                        <th className="p-3 text-right pr-4">Aproveitamento (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/40 text-neutral-300">
                      {sortedSummary.map((item, idx) => (
                        <tr key={item.division} className="hover:bg-neutral-800/20">
                          <td className="p-3 pl-4 font-bold uppercase font-display flex items-center gap-2">
                            <span className="font-mono text-xs text-neutral-500 w-5">{idx + 1}.</span>
                            {item.division}
                          </td>
                          <td className="p-3 text-center font-mono">{item.memberCount}</td>
                          <td className="p-3 text-center font-mono">{item.recordCount}</td>
                          <td className="p-3 text-center font-mono text-green-400 font-bold">{item.activeCount}</td>
                          <td className="p-3 text-right pr-4">
                            <div className="inline-flex items-center gap-3 w-40 justify-end">
                              <span className="font-bold font-mono text-neutral-100">{item.rate.toFixed(1)}%</span>
                              <div className="w-20 h-2 bg-neutral-950 border border-neutral-800 rounded-full overflow-hidden no-print">
                                <div className="h-full bg-red-600 rounded-full" style={{ width: `${item.rate}%` }} />
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Detailed divisions breakdown */}
              <section className="space-y-6">
                <div className="border-b border-neutral-800 pb-2 no-print">
                  <h3 className="text-3xs uppercase tracking-widest font-mono font-bold text-neutral-500">
                    Acompanhamento de Insights por Divisão
                  </h3>
                </div>

                {Object.keys(dynamicMembers).map((divName) => {
                  const records = adminRecords[divName] || [];
                  const membersList = dynamicMembers[divName] || [];
                  const isCollapsed = !!collapsedDivisions[divName];

                  // Filter records within period
                  const filteredRecords = records.filter(r => isDateInSelectedRange(r.data));

                  // Compute member personal sums
                  const memberTotals: Record<string, number> = {};
                  membersList.forEach(m => {
                    memberTotals[m] = 0;
                  });

                  filteredRecords.forEach(rec => {
                    membersList.forEach(m => {
                      if (rec.respostas?.[m] === "SIM") {
                        memberTotals[m]++;
                      }
                    });
                  });

                  return (
                    <div 
                      key={divName} 
                      className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-md print-card page-break"
                    >
                      {/* Division Header */}
                      <div 
                        onClick={() => toggleCollapse(divName)}
                        className="bg-neutral-950 px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-neutral-900/60 transition no-print"
                      >
                        <div className="flex items-center gap-3">
                          <Skull size={16} className="text-red-500" />
                          <h4 className="font-bold font-display uppercase tracking-wider text-neutral-100">
                            {divName}
                          </h4>
                          <span className="bg-neutral-900 border border-neutral-800 text-neutral-400 font-mono text-3xs px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                            {membersList.length} Integrantes
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-2xs text-neutral-500 uppercase mr-2">
                            {filteredRecords.length} lançamentos no período
                          </span>
                          {isCollapsed ? <ChevronDown size={16} className="text-neutral-500" /> : <ChevronUp size={16} className="text-neutral-500" />}
                        </div>
                      </div>

                      {/* Print-only static header (always expanded in print) */}
                      <div className="hidden print-only px-4 py-2 bg-neutral-100 border-b border-neutral-300 font-bold uppercase flex justify-between items-center text-black">
                        <span>Divisão: {divName}</span>
                        <span className="font-mono text-xs">{membersList.length} INTEGRANTES • {filteredRecords.length} LANÇAMENTOS</span>
                      </div>

                      {/* Expanded/Collapsed details body */}
                      {(!isCollapsed || window.matchMedia("print").matches) && (
                        <div className="p-4 overflow-x-auto">
                          {filteredRecords.length === 0 ? (
                            <p className="text-xs text-neutral-500 italic font-mono text-center py-4">
                              Nenhum registro de lançamento no período selecionado.
                            </p>
                          ) : (
                            <table className="w-full text-center border-collapse text-xs min-w-[600px]">
                              <thead>
                                <tr className="bg-neutral-950 text-neutral-400 font-mono text-3xs uppercase tracking-wider border-b border-neutral-800">
                                  <th className="p-2 border border-neutral-800/80 text-left pl-3 w-20">Insight</th>
                                  <th className="p-2 border border-neutral-800/80 w-24">Data</th>
                                  {membersList.map((m) => (
                                    <th key={m} className="p-2 border border-neutral-800/80 uppercase tracking-tight" title={m}>
                                      {m}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-neutral-800/40 text-neutral-300">
                                {filteredRecords.map((rec) => (
                                  <tr key={rec.id || rec.insight} className="hover:bg-neutral-950/40">
                                    <td className="p-2 text-left pl-3 font-bold font-mono text-red-500 border border-neutral-800/60">
                                      #{rec.insight}
                                    </td>
                                    <td className="p-2 font-mono text-2xs text-neutral-500 border border-neutral-800/60">
                                      {formatBrDate(rec.data)}
                                    </td>
                                    {membersList.map((m) => {
                                      const status = rec.respostas?.[m];
                                      if (status === "SIM") {
                                        return (
                                          <td key={m} className="p-2 border border-neutral-800/60 bg-green-950/20 text-green-400 font-bold text-center">
                                            ✔
                                          </td>
                                        );
                                      } else if (status === "ERROU") {
                                        return (
                                          <td key={m} className="p-2 border border-neutral-800/60 bg-red-950/20 text-red-400 font-bold text-center">
                                            ❌
                                          </td>
                                        );
                                      } else {
                                        return (
                                          <td key={m} className="p-2 border border-neutral-800/60 text-neutral-700 text-center">
                                            -
                                          </td>
                                        );
                                      }
                                    })}
                                  </tr>
                                ))}
                                {/* Total row */}
                                <tr className="bg-neutral-950/80 font-bold text-neutral-100 uppercase border-t-2 border-neutral-800">
                                  <td colSpan={2} className="p-3 text-left pl-3 font-mono text-3xs tracking-wider border border-neutral-800">
                                    Total Participações
                                  </td>
                                  {membersList.map((m) => (
                                    <td key={m} className="p-3 text-center font-mono text-green-400 font-bold border border-neutral-800 bg-neutral-900/60">
                                      {memberTotals[m]}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>

            </div>
          )}


          {/* --- TAB 2: USER ACCOUNTS CRUD MANAGEMENT --- */}
          {adminActiveTab === "users" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
              
              {/* User management form (Left) */}
              <section className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                <div className="border-b border-neutral-800 pb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <UserPlus size={16} className="text-red-500" />
                    <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                      {editingUser ? `Editar Usuário: ${editingUser.username}` : "Criar Novo Usuário"}
                    </h3>
                  </div>
                  {editingUser && (
                    <button 
                      onClick={() => {
                        setEditingUser(null);
                        setUserFormUsername("");
                        setUserFormPass("");
                        setUserFormRole("SUB_DIRETOR");
                        setUserFormDivision("");
                        setUserFormError("");
                        setUserFormSuccess("");
                      }}
                      className="text-3xs text-neutral-400 hover:text-neutral-200 uppercase font-mono tracking-wider bg-neutral-800 px-2 py-1 rounded"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveUserForm} className="space-y-4">
                  <div>
                    <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                      Usuário / Sigla MC
                    </label>
                    <input 
                      type="text" 
                      placeholder="EX: CURITIBA, MATRIZ"
                      className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-bold uppercase"
                      value={userFormUsername}
                      onChange={(e) => setUserFormUsername(e.target.value)}
                      disabled={!!editingUser}
                      required
                    />
                    <span className="text-3xs text-neutral-500 mt-1 block font-mono">Nome de login único (maiúsculas automáticas)</span>
                  </div>

                  <div>
                    <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                      Senha de Acesso
                    </label>
                    <input 
                      type="text" 
                      placeholder="Senha forte do usuário"
                      className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-mono"
                      value={userFormPass}
                      onChange={(e) => setUserFormPass(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                      Nível de Permissão (Role)
                    </label>
                    <select
                      className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600"
                      value={userFormRole}
                      onChange={(e) => {
                        const roleSelected = e.target.value as "ADMIN" | "SUB_DIRETOR";
                        setUserFormRole(roleSelected);
                        if (roleSelected === "ADMIN") {
                          setUserFormDivision("");
                        }
                      }}
                    >
                      <option value="SUB_DIRETOR">SUB-DIRETOR (Preenche Divisão)</option>
                      <option value="ADMIN">ADMINISTRADOR (STAN Geral)</option>
                    </select>
                  </div>

                  {userFormRole === "SUB_DIRETOR" && (
                    <div>
                      <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                        Vincular à Divisão
                      </label>
                      <select
                        className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 uppercase font-bold"
                        value={userFormDivision}
                        onChange={(e) => setUserFormDivision(e.target.value)}
                        required
                      >
                        <option value="">-- Selecione uma Divisão --</option>
                        {Object.keys(dynamicMembers).map((div) => (
                          <option key={div} value={div}>{div}</option>
                        ))}
                      </select>
                      <span className="text-3xs text-neutral-500 mt-1 block font-mono">Dica: Crie a divisão primeiro na aba "Divisões" se ela for nova!</span>
                    </div>
                  )}

                  {userFormError && (
                    <div className="p-3 bg-red-950/40 border border-red-900 rounded-lg text-red-400 text-xs flex items-center gap-2">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{userFormError}</span>
                    </div>
                  )}

                  {userFormSuccess && (
                    <div className="p-3 bg-green-950/40 border border-green-900 rounded-lg text-green-400 text-xs flex items-center gap-2">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{userFormSuccess}</span>
                    </div>
                  )}

                  <button 
                    type="submit"
                    className="w-full py-2.5 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all border border-red-500 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus size={16} />
                    {editingUser ? "Atualizar Usuário" : "Gravar Novo Usuário"}
                  </button>
                </form>
              </section>

              {/* User list table (Right) */}
              <section className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                <div className="border-b border-neutral-800 pb-3 flex items-center gap-2">
                  <Users size={16} className="text-red-500" />
                  <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                    Contas Cadastradas no Sistema
                  </h3>
                </div>

                <div className="bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-900 text-neutral-400 border-b border-neutral-800 uppercase font-mono text-3xs tracking-widest">
                      <tr>
                        <th className="p-2.5 pl-3">Usuário</th>
                        <th className="p-2.5 font-mono">Senha</th>
                        <th className="p-2.5">Nível</th>
                        <th className="p-2.5">Divisão Vinculada</th>
                        <th className="p-2.5 pr-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-900 text-neutral-300">
                      {Object.keys(dynamicUsers).map((username) => {
                        const u = dynamicUsers[username];
                        return (
                          <tr key={username} className="hover:bg-neutral-900/40">
                            <td className="p-3 pl-3 font-bold text-red-500 uppercase">{u.username}</td>
                            <td className="p-3 font-mono text-neutral-400">{u.pass}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded text-3xs font-bold uppercase ${u.role === "ADMIN" ? "bg-red-950 text-red-400 border border-red-900" : "bg-neutral-800 text-neutral-300"}`}>
                                {u.role}
                              </span>
                            </td>
                            <td className="p-3 uppercase text-neutral-400">
                              {u.division || <span className="italic text-neutral-600 font-mono text-3xs">Nenhuma (Admin)</span>}
                            </td>
                            <td className="p-3 pr-3 text-right flex items-center justify-end gap-1.5">
                              <button 
                                onClick={() => handleEditUserClick(u)}
                                className="p-1.5 bg-neutral-800 text-neutral-400 hover:text-white rounded hover:bg-neutral-700 transition cursor-pointer"
                                title="Editar senha/perfil"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button 
                                onClick={() => handleDeleteUserClick(u.username)}
                                className="p-1.5 bg-red-950/60 text-red-400 hover:text-red-300 rounded hover:bg-red-900/40 transition cursor-pointer"
                                title="Deletar conta"
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

            </div>
          )}


          {/* --- TAB 3: DIVISIONS & MEMBERS CONFIG (INTEGRANTES) --- */}
          {adminActiveTab === "divisions" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
              
              {/* Left Side: Create / Delete Division */}
              <div className="lg:col-span-5 space-y-6">
                
                {/* Create division box */}
                <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                  <div className="border-b border-neutral-800 pb-3 flex items-center gap-2">
                    <Plus size={16} className="text-red-500" />
                    <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                      Adicionar Nova Divisão
                    </h3>
                  </div>

                  <form onSubmit={handleCreateDivision} className="space-y-4">
                    <div>
                      <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                        Nome da Divisão
                      </label>
                      <input 
                        type="text" 
                        placeholder="EX: PINHAIS NORTE, COLOMBO"
                        className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600 font-bold uppercase"
                        value={newDivisionName}
                        onChange={(e) => setNewDivisionName(e.target.value)}
                        required
                      />
                    </div>

                    {divisionError && (
                      <div className="p-3 bg-red-950/40 border border-red-900 rounded-lg text-red-400 text-xs flex items-center gap-2">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{divisionError}</span>
                      </div>
                    )}

                    {divisionSuccess && (
                      <div className="p-3 bg-green-950/40 border border-green-900 rounded-lg text-green-400 text-xs flex items-center gap-2">
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>{divisionSuccess}</span>
                      </div>
                    )}

                    <button 
                      type="submit"
                      className="w-full py-2 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all border border-red-500 shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      Criar Divisão Vazia
                    </button>
                  </form>
                </section>

                {/* List of current divisions to select/delete */}
                <section className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                  <div className="border-b border-neutral-800 pb-3">
                    <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                      Divisões Atuais
                    </h3>
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto no-scrollbar">
                    {Object.keys(dynamicMembers).map((divName) => (
                      <div 
                        key={divName} 
                        onClick={() => {
                          setSelectedDivisionForMembers(divName);
                          setDivisionError("");
                          setDivisionSuccess("");
                        }}
                        className={`p-3 border rounded-xl flex items-center justify-between cursor-pointer transition ${selectedDivisionForMembers === divName ? "bg-red-950/20 border-red-600" : "bg-neutral-950 border-neutral-800 hover:bg-neutral-900"}`}
                      >
                        <div className="flex items-center gap-2">
                          <Skull size={14} className={selectedDivisionForMembers === divName ? "text-red-500" : "text-neutral-500"} />
                          <span className="text-xs font-bold uppercase tracking-wide text-neutral-200">{divName}</span>
                          <span className="text-3xs text-neutral-500 font-mono">({(dynamicMembers[divName] || []).length} membros)</span>
                        </div>

                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteDivisionClick(divName);
                          }}
                          className="p-1.5 bg-red-950/50 hover:bg-red-900/60 text-red-400 rounded transition cursor-pointer"
                          title="Excluir divisão inteira"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

              </div>

              {/* Right Side: Members configuration inside the selected division */}
              <section className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-xl space-y-4">
                {selectedDivisionForMembers ? (
                  <>
                    <div className="border-b border-neutral-800 pb-3 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                          Gerenciar Integrantes: {selectedDivisionForMembers}
                        </h3>
                        <p className="text-3xs text-neutral-400 font-mono uppercase mt-0.5">Adicione ou remova guerreiros desta divisão</p>
                      </div>
                      <span className="bg-neutral-950 border border-neutral-800 px-3 py-1 rounded-full text-3xs font-mono text-neutral-400 font-bold">
                        {(dynamicMembers[selectedDivisionForMembers] || []).length} ATIVOS
                      </span>
                    </div>

                    {/* Form to add member */}
                    <form onSubmit={handleAddMember} className="flex gap-2 bg-neutral-950 p-2 border border-neutral-800 rounded-lg">
                      <input 
                        type="text" 
                        placeholder="Nome / Sobrenome de Guerra" 
                        className="flex-1 bg-transparent px-3 py-1.5 text-xs text-neutral-100 focus:outline-none uppercase font-bold"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        required
                      />
                      <button 
                        type="submit"
                        className="bg-red-600 hover:bg-red-700 text-white font-bold uppercase text-3xs px-4 py-1.5 rounded transition cursor-pointer"
                      >
                        Incluir
                      </button>
                    </form>

                    {/* Members list layout */}
                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden">
                      {(dynamicMembers[selectedDivisionForMembers] || []).length === 0 ? (
                        <p className="p-6 text-center text-neutral-500 text-2xs uppercase font-mono italic">
                          Nenhum integrante cadastrado nesta divisão ainda.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3">
                          {(dynamicMembers[selectedDivisionForMembers] || []).map((m) => (
                            <div key={m} className="bg-neutral-900 border border-neutral-850 p-2.5 rounded-lg flex items-center justify-between uppercase">
                              <span className="text-xs font-bold text-neutral-300 font-mono">{m}</span>
                              <button 
                                onClick={() => handleRemoveMember(selectedDivisionForMembers, m)}
                                className="text-neutral-500 hover:text-red-500 p-1 rounded hover:bg-neutral-800 transition cursor-pointer"
                                title="Remover integrante"
                              >
                                <XCircle size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="p-12 text-center text-neutral-500 flex flex-col items-center justify-center h-full">
                    <Skull size={40} className="text-neutral-700 animate-pulse mb-3" />
                    <p className="text-xs uppercase font-mono tracking-wider font-bold">Gerenciador de Integrantes</p>
                    <p className="text-3xs text-neutral-600 mt-2 max-w-xs">Selecione uma divisão na barra lateral esquerda para listar, adicionar ou remover guerreiros.</p>
                  </div>
                )}
              </section>

            </div>
          )}


          {/* --- TAB 4: APPEARANCE CUSTOMIZATION (LOGOTIPO, TITULO, ETC) --- */}
          {adminActiveTab === "appearance" && (
            <section className="max-w-2xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-xl space-y-4 no-print">
              <div className="border-b border-neutral-800 pb-3 flex items-center gap-2">
                <Palette size={16} className="text-red-500" />
                <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-500">
                  Customizar Identidade Visual do Portal
                </h3>
              </div>

              <form onSubmit={handleSaveAppearance} className="space-y-4">
                
                {/* Logo URL input and preview */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center bg-neutral-950 p-4 rounded-xl border border-neutral-850">
                  <div className="md:col-span-1 flex flex-col items-center justify-center border border-neutral-800 p-2 rounded-lg bg-neutral-900 h-28 w-28 mx-auto">
                    <img 
                      src={appearanceLogo || "/logo.jpg"} 
                      alt="Preview Logo" 
                      className="max-h-24 max-w-full object-contain rounded"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <div className="hidden text-center text-neutral-600">
                      <ImageIcon size={32} className="mx-auto text-neutral-700 mb-1" />
                      <span className="text-4xs font-mono">NO LOGO</span>
                    </div>
                  </div>

                  <div className="md:col-span-3 space-y-2">
                    <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400">
                      Link da Imagem de Logotipo (URL)
                    </label>
                    <input 
                      type="text"
                      className="w-full px-3 py-2 bg-neutral-900 border border-neutral-850 rounded-lg text-xs text-neutral-200 focus:outline-none focus:ring-1 focus:ring-red-600"
                      placeholder="Ex: /logo.jpg ou link da web (HTTPS)"
                      value={appearanceLogo}
                      onChange={(e) => setAppearanceLogo(e.target.value)}
                    />
                    <span className="text-4xs text-neutral-500 block font-mono">Dica: Você pode digitar "/logo.jpg" para usar a clássica imagem original das caveiras com livro, ou colar qualquer endereço de imagem HTTPS.</span>
                  </div>
                </div>

                <div>
                  <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                    Título Geral do Portal / Aplicativo
                  </label>
                  <input 
                    type="text"
                    className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-100 focus:outline-none focus:ring-1 focus:ring-red-600 font-bold"
                    placeholder="Ex: Insanos Insights"
                    value={appearanceTitle}
                    onChange={(e) => setAppearanceTitle(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="block text-3xs uppercase font-mono font-bold tracking-wider text-neutral-400 mb-1">
                    Frase do Rodapé ( MC Slogan )
                  </label>
                  <input 
                    type="text"
                    className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-300 focus:outline-none focus:ring-1 focus:ring-red-600"
                    placeholder="Slogan do motoclube"
                    value={appearanceFooter}
                    onChange={(e) => setAppearanceFooter(e.target.value)}
                  />
                </div>

                {appearanceSuccess && (
                  <div className="p-3 bg-green-950/40 border border-green-900 rounded-lg text-green-400 text-xs flex items-center gap-2">
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>{appearanceSuccess}</span>
                  </div>
                )}

                <button 
                  type="submit"
                  className="w-full py-2.5 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold uppercase text-xs tracking-wider rounded-lg transition-all border border-red-500 shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Aplicar Configurações de Aparência
                </button>
              </form>
            </section>
          )}

        </main>

        <footer className="py-6 mt-12 bg-neutral-950 border-t border-neutral-900 text-center text-2xs text-neutral-600 font-mono no-print px-4">
          {appSettings.footerText}
        </footer>
      </div>
    );
  }

  // Fallback visual safety structure
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center">
      <p className="font-mono text-xs text-neutral-500 uppercase">Falha na sessão. Faça login novamente.</p>
    </div>
  );
}

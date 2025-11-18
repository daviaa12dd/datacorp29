import { hashCPF, encryptCPF, validateCPF, normalizeCPF } from "./crypto";
import { consultarProcessosJudiciaisComRetry, type BigdatacorpProcessesResponse } from "./bigdatacorpClient";
import { storage } from "../storage";
import { getSupabaseMaster, isSupabaseMasterConfigured, type DatacorpCheck } from "./supabaseMaster";
import type { 
  InsertDatacorpCheck, 
  ComplianceStatus,
  BigdatacorpDecision,
  BigdatacorpPetition,
  BigdatacorpUpdate,
  BigdatacorpParty,
  BigdatacorpDecisionsWrapper,
  BigdatacorpPetitionsWrapper,
  BigdatacorpUpdatesWrapper,
  BigdatacorpPartiesWrapper,
  RawBigdatacorpDecision,
  RawBigdatacorpPetition,
  RawBigdatacorpUpdate,
  RawBigdatacorpParty,
  RawBigdatacorpLawsuit,
  BigdatacorpLawsuit
} from "@shared/schema";
import { log } from "../vite";
import { db } from "../db";
import { datacorpChecks } from "@shared/schema";
import { eq } from "drizzle-orm";

// ============================================
// NORMALIZATION FUNCTIONS
// ============================================
// These functions extract arrays from wrapper objects {Total: X, Items: [...]}
// and map Portuguese field names to English

function normalizeDecision(raw: RawBigdatacorpDecision): BigdatacorpDecision {
  return {
    Date: raw.Data,
    Content: raw.Teor,
    Description: raw.Descricao
  };
}

function normalizePetition(raw: RawBigdatacorpPetition): BigdatacorpPetition {
  return {
    Date: raw.Data,
    Content: raw.Teor,
    Type: raw.Tipo
  };
}

function normalizeUpdate(raw: RawBigdatacorpUpdate): BigdatacorpUpdate {
  return {
    Date: raw.Data,
    Description: raw.Descricao,
    Content: raw.Teor,
    PublicationDate: raw.DataPublicacao,
    CaptureDate: raw.DataCaptura
  };
}

function normalizeParty(raw: RawBigdatacorpParty): BigdatacorpParty {
  return {
    Name: raw.Nome,
    Document: raw.Documento,
    Type: raw.Tipo,
    Polarity: raw.Polaridade,
    OAB: raw.OAB,
    OABState: raw.EstadoOAB
  };
}

function normalizeDecisions(data: any): BigdatacorpDecision[] {
  if (!data) return [];
  
  // If it's a wrapper object with Total and Items
  if (typeof data === 'object' && 'Total' in data) {
    const wrapper = data as BigdatacorpDecisionsWrapper;
    const items = wrapper.Items || [];
    return items.map(normalizeDecision);
  }
  
  // If already an array, check if it needs field name normalization
  if (Array.isArray(data)) {
    // Check if array items have Portuguese field names (needs normalization)
    if (data.length > 0 && data[0] && ('Data' in data[0] || 'Teor' in data[0] || 'Descricao' in data[0])) {
      return data.map(normalizeDecision);
    }
    // Already normalized (has English field names)
    return data as BigdatacorpDecision[];
  }
  
  return [];
}

function normalizePetitions(data: any): BigdatacorpPetition[] {
  if (!data) return [];
  
  if (typeof data === 'object' && 'Total' in data) {
    const wrapper = data as BigdatacorpPetitionsWrapper;
    const items = wrapper.Items || [];
    return items.map(normalizePetition);
  }
  
  if (Array.isArray(data)) {
    // Check if array items have Portuguese field names (needs normalization)
    if (data.length > 0 && data[0] && ('Data' in data[0] || 'Teor' in data[0] || 'Tipo' in data[0])) {
      return data.map(normalizePetition);
    }
    // Already normalized (has English field names)
    return data as BigdatacorpPetition[];
  }
  
  return [];
}

function normalizeUpdates(data: any): BigdatacorpUpdate[] {
  if (!data) return [];
  
  if (typeof data === 'object' && 'Total' in data) {
    const wrapper = data as BigdatacorpUpdatesWrapper;
    // API can return either Items or Rows
    const items = wrapper.Items || wrapper.Rows || [];
    return items.map(normalizeUpdate);
  }
  
  if (Array.isArray(data)) {
    // Check if array items have Portuguese field names (needs normalization)
    if (data.length > 0 && data[0] && ('Data' in data[0] || 'Descricao' in data[0] || 'Teor' in data[0] || 'DataPublicacao' in data[0])) {
      return data.map(normalizeUpdate);
    }
    // Already normalized (has English field names)
    return data as BigdatacorpUpdate[];
  }
  
  return [];
}

function normalizeParties(data: any): BigdatacorpParty[] {
  if (!data) return [];
  
  if (typeof data === 'object' && 'Total' in data) {
    const wrapper = data as BigdatacorpPartiesWrapper;
    const items = wrapper.Items || [];
    return items.map(normalizeParty);
  }
  
  if (Array.isArray(data)) {
    // Check if array items have Portuguese field names (needs normalization)
    if (data.length > 0 && data[0] && ('Nome' in data[0] || 'Documento' in data[0] || 'Tipo' in data[0] || 'Polaridade' in data[0])) {
      return data.map(normalizeParty);
    }
    // Already normalized (has English field names)
    return data as BigdatacorpParty[];
  }
  
  return [];
}

export function normalizeBigdatacorpResponse(apiResponse: any): any {
  if (!apiResponse || !apiResponse.Result) {
    return apiResponse;
  }

  const normalized = JSON.parse(JSON.stringify(apiResponse));
  
  normalized.Result.forEach((result: any) => {
    if (result.Processes && result.Processes.Lawsuits) {
      result.Processes.Lawsuits = result.Processes.Lawsuits.map((lawsuit: any) => {
        const normalizedLawsuit = { ...lawsuit };
        
        // Normalize Decisions, Petitions, Updates, and Parties
        if (lawsuit.Decisions) {
          normalizedLawsuit.Decisions = normalizeDecisions(lawsuit.Decisions);
        }
        
        if (lawsuit.Petitions) {
          normalizedLawsuit.Petitions = normalizePetitions(lawsuit.Petitions);
        }
        
        if (lawsuit.Updates) {
          normalizedLawsuit.Updates = normalizeUpdates(lawsuit.Updates);
        }
        
        if (lawsuit.Parties) {
          normalizedLawsuit.Parties = normalizeParties(lawsuit.Parties);
        }
        
        return normalizedLawsuit;
      });
    }
  });
  
  return normalized;
}

export interface ComplianceCheckOptions {
  tenantId: string;
  leadId?: string;
  submissionId?: string;
  createdBy?: string;
  personName?: string; // Nome da pessoa (sempre enviado pelo frontend)
  cacheExpirationDays?: number;
  forceNewRecord?: boolean; // Força criação de novo registro mesmo com cache hit (para automação)
}

export interface ComplianceCheckResult {
  checkId: string;
  status: ComplianceStatus;
  riskScore: number;
  fromCache: boolean;
  totalLawsuits: number;
  asAuthor: number;
  asDefendant: number;
  firstLawsuitDate?: string;
  lastLawsuitDate?: string;
  payload: any;
  consultedAt: Date;
  expiresAt: Date;
}

export interface RiskAnalysis {
  status: ComplianceStatus;
  riskScore: number;
  rejectionReason?: string;
}

async function getCachedCheckFromSupabase(
  cpfHash: string, 
  tenantId: string,
  context: {
    leadId?: string;
    submissionId?: string;
    createdBy?: string;
  } = {}
): Promise<DatacorpCheck | null> {
  try {
    const supabase = getSupabaseMaster();
    
    // STEP 1: Verificar se o PRÓPRIO tenant já consultou este CPF
    const { data: ownCheck, error: ownError } = await supabase
      .from('datacorp_checks')
      .select('*')
      .eq('cpf_hash', cpfHash)
      .eq('tenant_id', tenantId)
      .gt('expires_at', new Date().toISOString())
      .order('consulted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (ownError && ownError.code !== 'PGRST116') {
      log(`⚠️ Erro ao buscar cache do próprio tenant: ${ownError.message}`);
    }

    if (ownCheck) {
      log(`✅ Cache HIT (próprio tenant) - CPF hash: ${cpfHash.substring(0, 8)}...`);
      return ownCheck;
    }

    // STEP 2: Buscar cache GLOBAL (qualquer tenant que já consultou)
    const { data: globalCheck, error: globalError } = await supabase
      .from('datacorp_checks')
      .select('*')
      .eq('cpf_hash', cpfHash)
      .gt('expires_at', new Date().toISOString())
      .order('consulted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (globalError && globalError.code !== 'PGRST116') {
      log(`⚠️ Erro ao buscar cache global: ${globalError.message}`);
    }

    if (!globalCheck) {
      return null;
    }

    // ECONOMIA GLOBAL! CPF foi consultado por outro tenant
    const originalTenantId = globalCheck.tenant_id.substring(0, 8);
    log(`💰 ECONOMIA GLOBAL! CPF consultado originalmente por tenant ${originalTenantId}... | Hash: ${cpfHash.substring(0, 8)}... | Economia: R$ 0,05-0,07`);
    
    // Criar entrada para o tenant atual (auditoria + aparece no dashboard dele)
    const { data: newTenantCheck, error: createError } = await supabase
      .from('datacorp_checks')
      .insert({
        cpf_hash: globalCheck.cpf_hash,
        cpf_encrypted: globalCheck.cpf_encrypted,
        tenant_id: tenantId, // Tenant atual
        lead_id: context.leadId || null, // Contexto da requisição atual
        submission_id: context.submissionId || null,
        person_name: globalCheck.person_name, // Copiar nome
        person_cpf: globalCheck.person_cpf, // Copiar CPF formatado
        origin_check_id: globalCheck.id, // RASTREABILIDADE: aponta para consulta original
        status: globalCheck.status,
        risk_score: globalCheck.risk_score,
        payload: globalCheck.payload,
        consulted_at: new Date().toISOString(),
        expires_at: globalCheck.expires_at, // Mesma expiração do original
        source: `${globalCheck.source}_reused`, // Marca como reuso
        api_cost: 0.00, // ZERO - economia total!
        created_by: context.createdBy || null, // Usuário que fez a requisição
      })
      .select()
      .single();

    if (createError) {
      // Se erro for por duplicação (race condition), tentar buscar entrada existente
      if (createError.code === '23505') { // Unique constraint violation
        log(`⚠️ Race condition detectada - entrada já existe para este tenant. Buscando...`);
        const { data: existingCheck } = await supabase
          .from('datacorp_checks')
          .select('*')
          .eq('cpf_hash', cpfHash)
          .eq('tenant_id', tenantId)
          .order('consulted_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        
        if (existingCheck) {
          log(`✅ Entrada encontrada após race condition | Check ID: ${existingCheck.id}`);
          return existingCheck;
        }
      }
      
      log(`❌ ERRO ao criar entrada de reuso para tenant: ${createError.message}`);
      // Em caso de erro, retorna null para forçar nova consulta à API (segurança)
      return null;
    }

    log(`📋 Entrada de reuso criada | Tenant: ${tenantId.substring(0, 8)}... | Check ID: ${newTenantCheck.id} | Origin: ${globalCheck.id}`);
    
    // Criar log de auditoria para o reuso
    await createAuditLogInSupabase({
      checkId: newTenantCheck.id,
      tenantId,
      action: "check",
      userId: context.createdBy,
    });
    
    return newTenantCheck;

  } catch (error: any) {
    log(`❌ Exceção ao buscar cache no Supabase MESTRE: ${error.message}`);
    return null;
  }
}

async function createCheckInSupabase(checkData: {
  cpfHash: string;
  cpfEncrypted: string;
  tenantId: string;
  leadId?: string;
  submissionId?: string;
  status: ComplianceStatus;
  riskScore: number;
  payload: any;
  expiresAt: Date;
  source: string;
  apiCost: number;
  createdBy?: string;
  personName?: string;
  personCpf?: string;
}): Promise<DatacorpCheck> {
  const supabase = getSupabaseMaster();
  const { data, error } = await supabase
    .from('datacorp_checks')
    .insert({
      cpf_hash: checkData.cpfHash,
      cpf_encrypted: checkData.cpfEncrypted,
      tenant_id: checkData.tenantId,
      lead_id: checkData.leadId,
      submission_id: checkData.submissionId,
      person_name: checkData.personName,
      person_cpf: checkData.personCpf,
      status: checkData.status,
      risk_score: checkData.riskScore,
      payload: checkData.payload,
      consulted_at: new Date().toISOString(),
      expires_at: checkData.expiresAt.toISOString(),
      source: checkData.source,
      api_cost: checkData.apiCost,
      created_by: checkData.createdBy,
    })
    .select()
    .single();

  if (error) {
    log(`Erro ao criar check no Supabase MESTRE: ${error.message}`);
    throw new Error(`Falha ao salvar no Supabase MESTRE: ${error.message}`);
  }

  return data;
}

async function createAuditLogInSupabase(logData: {
  checkId: string;
  tenantId: string;
  action: 'view' | 'check' | 'reprocess' | 'export' | 'delete';
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<void> {
  try {
    // Validar se userId é um UUID válido (formato: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validUserId = logData.userId && uuidRegex.test(logData.userId) ? logData.userId : null;
    
    const supabase = getSupabaseMaster();
    const { error } = await supabase
      .from('compliance_audit_log')
      .insert({
        check_id: logData.checkId,
        tenant_id: logData.tenantId,
        action: logData.action,
        user_id: validUserId,
        ip_address: logData.ipAddress,
        user_agent: logData.userAgent,
      });

    if (error) {
      log(`Erro ao criar audit log no Supabase MESTRE: ${error.message}`);
    }
  } catch (error: any) {
    log(`Exceção ao criar audit log no Supabase MESTRE: ${error.message}`);
  }
}

// Extrai o nome da pessoa do payload do Bigdatacorp
function extractPersonName(response: BigdatacorpProcessesResponse): string | null {
  const lawsuits = response.Result?.[0]?.Processes?.Lawsuits || [];
  
  // Tentar extrair o nome das partes dos processos
  for (const lawsuit of lawsuits) {
    if (lawsuit.Parties && lawsuit.Parties.length > 0) {
      for (const party of lawsuit.Parties) {
        if (party.Name && party.Name.length > 3) {
          // Retornar o primeiro nome válido encontrado
          return party.Name.trim();
        }
      }
    }
  }
  
  return null;
}

export function analyzeRisk(response: BigdatacorpProcessesResponse): RiskAnalysis {
  const processData = response.Result?.[0]?.Processes;
  
  if (!processData) {
    throw new Error("Dados de processos não encontrados na resposta da API");
  }
  
  const { TotalLawsuits, TotalLawsuitsAsDefendant, TotalLawsuitsAsAuthor } = processData;

  let riskScore = 0;
  let status: ComplianceStatus = "approved";
  let rejectionReason: string | undefined;

  if (TotalLawsuits === 0) {
    return {
      status: "approved",
      riskScore: 0,
    };
  }

  riskScore += TotalLawsuits * 0.5;
  riskScore += TotalLawsuitsAsDefendant * 2.0;
  riskScore += TotalLawsuitsAsAuthor * 0.3;

  const lawsuits = processData.Lawsuits || [];
  const activeLawsuits = lawsuits.filter(l => 
    l.Status && 
    !l.Status.toLowerCase().includes("arquivado") && 
    !l.Status.toLowerCase().includes("baixado") &&
    !l.Status.toLowerCase().includes("encerrado")
  );
  riskScore += activeLawsuits.length * 1.5;

  const criminalLawsuits = lawsuits.filter(l => 
    l.CourtType?.toLowerCase().includes("criminal")
  );
  riskScore += criminalLawsuits.length * 3.0;

  const laborLawsuits = lawsuits.filter(l => 
    l.CourtType?.toLowerCase().includes("trabalhista")
  );
  riskScore += laborLawsuits.length * 1.0;

  riskScore = Math.min(riskScore, 10);

  if (criminalLawsuits.length >= 3) {
    status = "rejected";
    rejectionReason = "3 ou mais processos criminais identificados";
  } else if (riskScore >= 8.0) {
    status = "rejected";
    rejectionReason = `Score de risco muito alto: ${riskScore.toFixed(2)}`;
  } else if (riskScore >= 5.0 || activeLawsuits.length >= 5) {
    status = "manual_review";
    rejectionReason = `Requer análise manual - Score: ${riskScore.toFixed(2)}, Processos ativos: ${activeLawsuits.length}`;
  } else if (riskScore >= 3.0) {
    status = "manual_review";
    rejectionReason = `Score de risco moderado: ${riskScore.toFixed(2)}`;
  } else {
    status = "approved";
  }

  return {
    status,
    riskScore: parseFloat(riskScore.toFixed(2)),
    rejectionReason,
  };
}

export async function checkCompliance(
  cpf: string,
  options: ComplianceCheckOptions
): Promise<ComplianceCheckResult> {
  const normalizedCPF = normalizeCPF(cpf);
  
  if (!validateCPF(normalizedCPF)) {
    throw new Error("CPF inválido. Verifique os dígitos verificadores.");
  }

  const cpfHash = hashCPF(normalizedCPF);
  const cpfEncrypted = encryptCPF(normalizedCPF);
  const { tenantId, leadId, submissionId, createdBy, personName: userProvidedName, cacheExpirationDays = 60, forceNewRecord = false } = options;

  const useSupabaseMaster = isSupabaseMasterConfigured();
  
  if (useSupabaseMaster) {
    log('🎯 Usando Supabase MESTRE para cache de compliance');
  } else {
    log('⚠️  Usando PostgreSQL Replit local (desenvolvimento apenas)');
  }

  const cachedCheck = useSupabaseMaster 
    ? await getCachedCheckFromSupabase(cpfHash, tenantId, {
        leadId,
        submissionId,
        createdBy,
      })
    : await storage.getCachedCheck(cpfHash, tenantId);

  if (cachedCheck) {
    // CRITICAL: Normalize cached payload to ensure old cached data works with frontend
    const normalizedCachedPayload = normalizeBigdatacorpResponse(cachedCheck.payload);
    const cachedProcessData = normalizedCachedPayload?.Result?.[0]?.Processes || {};
    
    log(`✅ Cache HIT - CPF hash: ${cpfHash.substring(0, 8)}... | Tenant: ${tenantId.substring(0, 8)}... | Economia: R$ 0,05-0,07`);
    
    // Se forceNewRecord=true (automação), criar novo registro no histórico
    if (forceNewRecord && useSupabaseMaster) {
      log(`📝 Criando novo registro no histórico (automação)...`);
      
      const { formatCPF } = await import("@shared/schema");
      const personCpf = formatCPF(normalizedCPF);
      const cachedCheckData = cachedCheck as any;
      const personName = userProvidedName || cachedCheckData.person_name || cachedCheckData.personName;
      const riskScoreValue = cachedCheckData.risk_score ?? cachedCheckData.riskScore ?? 0;
      
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + cacheExpirationDays);
      
      const newHistoryCheck = await createCheckInSupabase({
        cpfHash,
        cpfEncrypted,
        tenantId,
        leadId,
        submissionId,
        status: cachedCheck.status as ComplianceStatus,
        riskScore: typeof riskScoreValue === 'number' ? riskScoreValue : parseFloat(riskScoreValue.toString()),
        payload: normalizedCachedPayload,
        personName,
        personCpf,
        consultedAt: new Date(),
        expiresAt,
        source: 'reused_from_cache',
        apiCost: 0,
        createdBy,
      });
      
      log(`✅ Novo registro criado no histórico: ${newHistoryCheck.id}`);
      
      return {
        checkId: newHistoryCheck.id,
        status: cachedCheck.status as ComplianceStatus,
        riskScore: typeof riskScoreValue === 'number' ? riskScoreValue : parseFloat(riskScoreValue.toString()),
        fromCache: true,
        totalLawsuits: cachedProcessData.TotalLawsuits || 0,
        asAuthor: cachedProcessData.TotalLawsuitsAsAuthor || 0,
        asDefendant: cachedProcessData.TotalLawsuitsAsDefendant || 0,
        firstLawsuitDate: cachedProcessData.FirstLawsuitDate,
        lastLawsuitDate: cachedProcessData.LastLawsuitDate,
        payload: normalizedCachedPayload,
        consultedAt: new Date(),
        expiresAt,
      };
    }
    
    // Comportamento normal para consultas manuais
    const cachedPersonName = (cachedCheck as any).person_name || (cachedCheck as any).personName;
    
    if (userProvidedName && userProvidedName !== cachedPersonName) {
      if (useSupabaseMaster) {
        const supabase = getSupabaseMaster();
        await supabase
          .from('datacorp_checks')
          .update({ person_name: userProvidedName })
          .eq('id', cachedCheck.id);
        
        log(`📝 Nome atualizado no cache: ${userProvidedName}`);
      } else {
        await db.update(datacorpChecks)
          .set({ personName: userProvidedName })
          .where(eq(datacorpChecks.id, cachedCheck.id));
        
        log(`📝 Nome atualizado no cache local: ${userProvidedName}`);
      }
    }
    
    if (useSupabaseMaster) {
      await createAuditLogInSupabase({
        checkId: cachedCheck.id,
        tenantId,
        action: "view",
        userId: createdBy,
      });
    } else {
      await storage.createAuditLog({
        checkId: cachedCheck.id,
        tenantId,
        action: "view",
        userId: createdBy,
      });
    }
    
    const cachedCheckData = cachedCheck as any;
    
    const consultedAtValue = cachedCheckData.consulted_at || cachedCheckData.consultedAt;
    const expiresAtValue = cachedCheckData.expires_at || cachedCheckData.expiresAt;
    const riskScoreValue = cachedCheckData.risk_score ?? cachedCheckData.riskScore ?? 0;
    
    return {
      checkId: cachedCheck.id,
      status: cachedCheck.status as ComplianceStatus,
      riskScore: typeof riskScoreValue === 'number' ? riskScoreValue : parseFloat(riskScoreValue.toString()),
      fromCache: true,
      totalLawsuits: cachedProcessData.TotalLawsuits || 0,
      asAuthor: cachedProcessData.TotalLawsuitsAsAuthor || 0,
      asDefendant: cachedProcessData.TotalLawsuitsAsDefendant || 0,
      firstLawsuitDate: cachedProcessData.FirstLawsuitDate,
      lastLawsuitDate: cachedProcessData.LastLawsuitDate,
      payload: normalizedCachedPayload,
      consultedAt: consultedAtValue instanceof Date ? consultedAtValue : new Date(consultedAtValue),
      expiresAt: expiresAtValue instanceof Date ? expiresAtValue : new Date(expiresAtValue),
    };
  }

  log(`🔄 Cache MISS - Consultando API Bigdatacorp | CPF hash: ${cpfHash.substring(0, 8)}...`);
  const apiResponse = await consultarProcessosJudiciaisComRetry(normalizedCPF);

  // CRITICAL: Normalize the API response BEFORE storing in database
  // This converts {Total: X, Items: [...]} to [...] and maps Portuguese field names to English
  const normalizedResponse = normalizeBigdatacorpResponse(apiResponse);

  const riskAnalysis = analyzeRisk(normalizedResponse);
  
  // Usar nome fornecido pelo usuário OU extrair do payload como fallback
  const extractedName = extractPersonName(normalizedResponse);
  const personName = userProvidedName || extractedName;
  
  // Formatar CPF para exibição
  const { formatCPF } = await import("@shared/schema");
  const personCpf = formatCPF(normalizedCPF);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + cacheExpirationDays);

  let newCheck: any;

  if (useSupabaseMaster) {
    newCheck = await createCheckInSupabase({
      cpfHash,
      cpfEncrypted,
      tenantId,
      leadId,
      submissionId,
      personName: personName || undefined, // Sempre terá o nome do usuário agora
      personCpf,
      status: riskAnalysis.status,
      riskScore: riskAnalysis.riskScore,
      payload: normalizedResponse,
      expiresAt,
      source: "bigdatacorp_v1",
      apiCost: 0.05,
      createdBy: createdBy, // AUDITORIA: usuário que solicitou
    });

    await createAuditLogInSupabase({
      checkId: newCheck.id,
      tenantId,
      action: "check",
      userId: createdBy,
    });
    
    log(`💾 Salvo no Supabase MESTRE | Check ID: ${newCheck.id} | Status: ${riskAnalysis.status} | Custo: R$ 0,05`);
  } else {
    const checkData: InsertDatacorpCheck = {
      cpfHash,
      cpfEncrypted,
      tenantId,
      leadId,
      submissionId,
      personName: personName || undefined, // Sempre terá o nome do usuário agora
      personCpf,
      status: riskAnalysis.status,
      riskScore: riskAnalysis.riskScore.toString(),
      payload: normalizedResponse as any,
      expiresAt,
      source: "bigdatacorp_v1",
      apiCost: "0.07",
      createdBy,
    };

    newCheck = await storage.createCheck(checkData);

    await storage.createAuditLog({
      checkId: newCheck.id,
      tenantId,
      action: "check",
      userId: createdBy,
    });
    
    log(`💾 Salvo no PostgreSQL Replit local | Check ID: ${newCheck.id}`);
  }

  const processData = normalizedResponse.Result[0].Processes;
  
  const newCheckData = newCheck as any;
  const consultedAtValue = newCheckData.consulted_at || newCheckData.consultedAt;
  const expiresAtValue = newCheckData.expires_at || newCheckData.expiresAt;
  
  return {
    checkId: newCheck.id,
    status: riskAnalysis.status,
    riskScore: riskAnalysis.riskScore,
    fromCache: false,
    totalLawsuits: processData.TotalLawsuits,
    asAuthor: processData.TotalLawsuitsAsAuthor,
    asDefendant: processData.TotalLawsuitsAsDefendant,
    firstLawsuitDate: processData.FirstLawsuitDate,
    lastLawsuitDate: processData.LastLawsuitDate,
    payload: normalizedResponse,
    consultedAt: consultedAtValue instanceof Date ? consultedAtValue : new Date(consultedAtValue),
    expiresAt: expiresAtValue instanceof Date ? expiresAtValue : new Date(expiresAtValue),
  };
}

export async function reprocessCheck(checkId: string, tenantId: string, userId?: string): Promise<ComplianceCheckResult> {
  const useSupabaseMaster = isSupabaseMasterConfigured();
  
  let existingCheck: any;
  let riskAnalysis: ReturnType<typeof analyzeRisk>;
  
  if (useSupabaseMaster) {
    const supabase = getSupabaseMaster();
    
    const { data: checkData, error: fetchError } = await supabase
      .from('datacorp_checks')
      .select('*')
      .eq('id', checkId)
      .eq('tenant_id', tenantId)
      .single();
    
    if (fetchError || !checkData) {
      throw new Error("Check não encontrado");
    }
    
    riskAnalysis = analyzeRisk(checkData.payload as BigdatacorpProcessesResponse);
    
    const { data: updatedCheck, error: rpcError } = await supabase.rpc('reprocess_datacorp_check', {
      p_check_id: checkId,
      p_tenant_id: tenantId,
      p_new_status: riskAnalysis.status,
      p_new_risk_score: riskAnalysis.riskScore,
      p_user_id: userId || null,
    });
    
    if (rpcError) {
      log(`❌ Erro ao reprocessar check no Supabase MESTRE: ${rpcError.message}`);
      throw new Error(`Falha ao persistir reprocessamento: ${rpcError.message}`);
    }
    
    if (!updatedCheck || updatedCheck.length === 0) {
      throw new Error("Nenhum dado retornado após reprocessamento");
    }
    
    existingCheck = updatedCheck[0];
    log(`✅ Reprocessamento salvo no Supabase MESTRE (RPC transacional) | Check ID: ${checkId} | Novo status: ${riskAnalysis.status}`);
  } else {
    existingCheck = await storage.getCheckById(checkId);
    
    if (!existingCheck) {
      throw new Error("Check não encontrado");
    }

    if (existingCheck.tenantId !== tenantId) {
      throw new Error("Acesso negado: Check pertence a outro tenant");
    }
    
    riskAnalysis = analyzeRisk(existingCheck.payload as BigdatacorpProcessesResponse);
    
    await db
      .update(datacorpChecks)
      .set({
        status: riskAnalysis.status,
        riskScore: riskAnalysis.riskScore.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(datacorpChecks.id, checkId));
    
    await storage.createAuditLog({
      checkId,
      tenantId,
      action: "reprocess",
      userId,
    });
    
    log(`✅ Reprocessamento salvo no PostgreSQL Replit local | Check ID: ${checkId} | Novo status: ${riskAnalysis.status}`);
  }

  const reprocessProcessData = (existingCheck.payload as any)?.Result?.[0]?.Processes || {};
  const existingCheckData = existingCheck as any;
  
  const consultedAtValue = existingCheckData.consulted_at || existingCheckData.consultedAt;
  const expiresAtValue = existingCheckData.expires_at || existingCheckData.expiresAt;
  
  return {
    checkId: existingCheck.id,
    status: riskAnalysis.status,
    riskScore: riskAnalysis.riskScore,
    fromCache: true,
    totalLawsuits: reprocessProcessData.TotalLawsuits || 0,
    asAuthor: reprocessProcessData.TotalLawsuitsAsAuthor || 0,
    asDefendant: reprocessProcessData.TotalLawsuitsAsDefendant || 0,
    firstLawsuitDate: reprocessProcessData.FirstLawsuitDate,
    lastLawsuitDate: reprocessProcessData.LastLawsuitDate,
    payload: existingCheck.payload,
    consultedAt: consultedAtValue instanceof Date ? consultedAtValue : new Date(consultedAtValue),
    expiresAt: expiresAtValue instanceof Date ? expiresAtValue : new Date(expiresAtValue),
  };
}

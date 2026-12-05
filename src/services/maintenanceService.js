import { supabase } from '../lib/customSupabaseClient.js';
import { createCashInPix, fetchPushinPaySettings } from './pushinPayService.js';
import { generateAsaasPixInvoice, fetchAsaasSettings } from './asaasService.js';
import { generatePixPayload } from '../utils/pixPayloadGenerator.js';

/**
 * Servico de Gestao de Assinaturas, Categorias, Faturas PIX e Atendimento
 * Modulo Central de Manutencao Mensal do MeuPortfolio v2
 *
 * Responsavel por:
 * 1. CRUD de Categorias de Manutencao (maintenance_categories)
 * 2. CRUD de Assinaturas de Clientes (maintenance_subscriptions)
 * 3. Geracao e liquidacao de faturas (maintenance_invoices) integradas com PushinPay
 * 4. Reajuste e programacao de novos precos de planos
 * 5. Confirmacao manual e liquidacao de pagamentos com avanco de ciclo mensal
 * 6. Consulta publica / Portal do Cliente por documento ou e-mail
 * 7. Abertura e consulta de chamados de suporte (support_tickets)
 */

/**
 * Gera um codigo unico e amigavel com prefixo e ano.
 * Exemplo: FAT-2026-A8K2
 *
 * @param {string} prefix Prefixo do identificador (SUB, FAT, TICK)
 * @returns {string} Codigo gerado
 */
export const generateUniqueCode = (prefix = 'COD') => {
    const year = new Date().getFullYear();
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let randomPart = '';
    for (let i = 0; i < 4; i++) {
        randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `${prefix}-${year}-${randomPart}`;
};

/**
 * Higieniza documento (CPF ou CNPJ), mantendo apenas digitos numericos.
 *
 * @param {string} doc Documento com ou sem pontuacao
 * @returns {string} Documento contendo apenas digitos
 */
export const sanitizeDocument = (doc) => {
    if (!doc) return '';
    return String(doc).replace(/\D/g, '');
};

/**
 * Higieniza numero de telefone, mantendo apenas digitos numericos.
 *
 * @param {string} phone Telefone com ou sem mascara
 * @returns {string} Telefone com apenas digitos
 */
export const sanitizePhone = (phone) => {
    if (!phone) return '';
    return String(phone).replace(/\D/g, '');
};

/**
 * Calcula a proxima data de vencimento a partir do dia de faturamento (billing_day).
 * Caso a data de referencia seja omitida, utiliza a data atual.
 *
 * @param {number} billingDay Dia fixo do vencimento (1 a 31)
 * @param {Date|string} [baseDate] Data de partida opcional
 * @returns {string} Data em formato ISO (YYYY-MM-DD)
 */
export const calculateNextDueDate = (billingDay = 10, baseDate = null) => {
    const now = baseDate ? new Date(baseDate) : new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0 a 11
    const currentDay = now.getDate();

    const targetDay = Math.min(Math.max(Number(billingDay) || 10, 1), 31);

    let year = currentYear;
    let month = currentMonth;

    // Se a data base for nula e o dia de faturamento deste mes ja passou, avanca para o proximo mes
    if (!baseDate && currentDay >= targetDay) {
        month += 1;
        if (month > 11) {
            month = 0;
            year += 1;
        }
    } else if (baseDate) {
        // Se foi passada uma data base existente (ex: vencimento atual), avanca exatamente 1 mes
        month += 1;
        if (month > 11) {
            month = 0;
            year += 1;
        }
    }

    // Garante que o dia nao ultrapasse o ultimo dia do mes de destino
    const maxDayInMonth = new Date(year, month + 1, 0).getDate();
    const safeDay = Math.min(targetDay, maxDayInMonth);

    const pad = (n) => String(n).padStart(2, '0');
    return `${year}-${pad(month + 1)}-${pad(safeDay)}`;
};

/* ==========================================================================
   1. CATEGORIAS DE MANUTENCAO (maintenance_categories)
   ========================================================================== */

/**
 * Busca todas as categorias de manutencao cadastradas.
 *
 * @returns {Promise<Array>} Lista de categorias
 */
export const fetchMaintenanceCategories = async () => {
    try {
        const { data, error } = await supabase
            .from('maintenance_categories')
            .select('*')
            .order('name', { ascending: true });

        if (error) {
            console.warn('Aviso ao buscar maintenance_categories:', error.message);
            // Categorias padrao de fallback
            return [
                { id: 'cat-1', name: 'Manutenção Web & Hospedagem', description: 'Gestão, atualizações de segurança e hospedagem para sites e sistemas.', color: 'from-blue-500 to-indigo-600', icon: 'Wrench' },
                { id: 'cat-2', name: 'Suporte Técnico & Infraestrutura', description: 'Suporte contínuo, monitoramento preventivo e infraestrutura em nuvem.', color: 'from-indigo-500 to-purple-600', icon: 'Server' },
                { id: 'cat-3', name: 'Gestão de Tráfego & SEO', description: 'Otimização para motores de busca e gestão de tráfego qualificado.', color: 'from-amber-500 to-orange-600', icon: 'TrendingUp' },
                { id: 'cat-4', name: 'Automações & APIs', description: 'Desenvolvimento, integrações via webhook e rotinas automatizadas.', color: 'from-emerald-500 to-teal-600', icon: 'Cpu' }
            ];
        }

        return data || [];
    } catch (err) {
        console.error('Falha no servico fetchMaintenanceCategories:', err);
        return [];
    }
};

/**
 * Cadastra uma nova categoria de servico de manutencao.
 *
 * @param {Object} categoryData
 * @param {string} categoryData.name Nome da categoria
 * @param {string} [categoryData.description] Descricao da categoria
 * @param {string} [categoryData.color] Gradiente ou cor
 * @param {string} [categoryData.icon] Nome do icone Lucide
 * @returns {Promise<Object>} Categoria criada
 */
export const createMaintenanceCategory = async ({
    name,
    description = '',
    color = 'from-blue-500 to-indigo-600',
    icon = 'Wrench'
}) => {
    if (!name || name.trim() === '') {
        throw new Error('O nome da categoria e obrigatorio.');
    }

    const { data, error } = await supabase
        .from('maintenance_categories')
        .insert([{
            name: name.trim(),
            description: description ? description.trim() : null,
            color,
            icon
        }])
        .select()
        .single();

    if (error) {
        console.error('Erro ao criar categoria de manutencao:', error);
        throw error;
    }

    return data;
};

/* ==========================================================================
   2. ASSINATURAS DE CLIENTES (maintenance_subscriptions)
   ========================================================================== */

/**
 * Lista as assinaturas de manutencao cadastradas com suporte a filtros.
 *
 * @param {Object} [filters] Filtros de busca
 * @param {string} [filters.status] Status da assinatura (ativo, pendente, cancelado)
 * @param {string} [filters.search] Busca textual por nome, documento ou email
 * @param {string} [filters.categoryId] ID da categoria
 * @returns {Promise<Array>} Lista de assinaturas com categoria
 */
export const fetchSubscriptions = async (filters = {}) => {
    try {
        let query = supabase
            .from('maintenance_subscriptions')
            .select(`
                *,
                category:maintenance_categories (
                    id,
                    name,
                    description,
                    color,
                    icon
                )
            `)
            .order('created_at', { ascending: false });

        if (filters.status && filters.status !== 'todos') {
            query = query.eq('status', filters.status);
        }

        if (filters.categoryId) {
            query = query.eq('category_id', filters.categoryId);
        }

        if (filters.search && filters.search.trim() !== '') {
            const cleanSearch = filters.search.trim();
            query = query.or(`client_name.ilike.%${cleanSearch}%,client_email.ilike.%${cleanSearch}%,client_document.ilike.%${cleanSearch}%,subscription_code.ilike.%${cleanSearch}%`);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Erro ao buscar assinaturas:', error);
            throw error;
        }

        return data || [];
    } catch (err) {
        console.error('Falha no servico fetchSubscriptions:', err);
        throw err;
    }
};

/**
 * Busca uma assinatura especifica pelo ID, incluindo faturas associadas.
 *
 * @param {string} id ID da assinatura
 * @returns {Promise<Object>} Dados completos da assinatura e suas faturas
 */
export const getSubscriptionById = async (id) => {
    if (!id) throw new Error('ID da assinatura nao informado.');

    try {
        const { data, error } = await supabase
            .from('maintenance_subscriptions')
            .select(`
                *,
                category:maintenance_categories (
                    id,
                    name,
                    description,
                    color,
                    icon
                ),
                invoices:maintenance_invoices (
                    id,
                    invoice_code,
                    amount,
                    due_date,
                    status,
                    pix_qr_code,
                    pix_qr_code_base64,
                    paid_at,
                    created_at
                )
            `)
            .eq('id', id)
            .single();

        if (error) {
            console.error('Erro ao buscar assinatura por ID:', error);
            throw error;
        }

        return data;
    } catch (err) {
        console.error('Falha no servico getSubscriptionById:', err);
        throw err;
    }
};

/**
 * Cadastra uma nova assinatura de manutencao no sistema.
 *
 * @param {Object} subscriptionData Dados do cliente e do plano
 * @returns {Promise<Object>} Registro da assinatura criada
 */
export const createSubscription = async (subscriptionData) => {
    const {
        client_name,
        client_document,
        client_email,
        client_phone,
        client_company = '',
        category_id = null,
        plan_title,
        plan_description = '',
        current_price,
        next_price = null,
        next_price_effective_date = null,
        billing_day = 10,
        billing_cycle = 'mensal',
        status = 'ativo',
        next_due_date = null,
        covered_websites = '',
        notes = ''
    } = subscriptionData;

    if (!client_email || !client_email.trim()) {
        throw new Error('E-mail do cliente e obrigatorio.');
    }
    const finalClientName = client_name && client_name.trim()
        ? client_name.trim()
        : client_email.split('@')[0];

    if (!plan_title || !plan_title.trim()) {
        throw new Error('Titulo do plano de manutencao e obrigatorio.');
    }
    if (current_price === undefined || current_price === null || Number(current_price) <= 0) {
        throw new Error('Valor mensal atual da assinatura e obrigatorio.');
    }

    const cleanDocument = client_document ? sanitizeDocument(client_document) : null;
    const cleanPhone = client_phone ? sanitizePhone(client_phone) : null;
    const safeBillingDay = Math.min(Math.max(Number(billing_day) || 10, 1), 31);
    const calculatedDueDate = next_due_date || calculateNextDueDate(safeBillingDay);
    const code = subscriptionData.subscription_code || generateUniqueCode('SUB');

    const payload = {
        subscription_code: code,
        client_name: finalClientName,
        client_document: cleanDocument,
        client_email: client_email.trim().toLowerCase(),
        client_phone: cleanPhone,
        client_company: client_company ? client_company.trim() : null,
        category_id: category_id || null,
        plan_title: plan_title.trim(),
        plan_description: plan_description ? plan_description.trim() : null,
        covered_websites: covered_websites ? covered_websites.trim() : null,
        current_price: Number(current_price),
        next_price: next_price !== null && next_price !== undefined ? Number(next_price) : null,
        next_price_effective_date: next_price_effective_date || null,
        billing_day: safeBillingDay,
        billing_cycle,
        status,
        next_due_date: calculatedDueDate,
        notes: notes ? notes.trim() : null
    };

    const { data, error } = await supabase
        .from('maintenance_subscriptions')
        .insert([payload])
        .select(`
            *,
            category:maintenance_categories (
                id,
                name,
                color,
                icon
            )
        `)
        .single();

    if (error) {
        console.error('Erro ao cadastrar assinatura:', error);
        throw error;
    }

    return data;
};

/**
 * Atualiza os dados de uma assinatura existente.
 *
 * @param {string} id ID da assinatura
 * @param {Object} updateData Campos a atualizar
 * @returns {Promise<Object>} Assinatura atualizada
 */
export const updateSubscription = async (id, updateData) => {
    if (!id) throw new Error('ID da assinatura nao informado.');

    const payload = { ...updateData };

    if (payload.client_document) {
        payload.client_document = sanitizeDocument(payload.client_document);
    }
    if (payload.client_phone) {
        payload.client_phone = sanitizePhone(payload.client_phone);
    }
    if (payload.client_email) {
        payload.client_email = payload.client_email.trim().toLowerCase();
    }
    if (payload.current_price !== undefined) {
        payload.current_price = Number(payload.current_price);
    }
    if (payload.next_price !== undefined) {
        payload.next_price = payload.next_price !== null ? Number(payload.next_price) : null;
    }

    payload.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('maintenance_subscriptions')
        .update(payload)
        .eq('id', id)
        .select(`
            *,
            category:maintenance_categories (
                id,
                name,
                color,
                icon
            )
        `)
        .single();

    if (error) {
        console.error('Erro ao atualizar assinatura:', error);
        throw error;
    }

    // Sincroniza dados vivos em faturas pendentes abertas desta assinatura
    if (payload.covered_websites !== undefined) {
        try {
            await supabase
                .from('maintenance_invoices')
                .update({
                    covered_websites: payload.covered_websites,
                    updated_at: new Date().toISOString()
                })
                .eq('subscription_id', id)
                .eq('status', 'pendente');
        } catch (invoiceSyncErr) {
            console.warn('Aviso ao sincronizar faturas pendentes com dados da assinatura:', invoiceSyncErr.message);
        }
    }

    return data;
};

/**
 * Atualiza o valor atual ou programa reajuste futuro na assinatura.
 *
 * @param {string} id ID da assinatura
 * @param {Object} priceOptions
 * @param {number} [priceOptions.currentPrice] Novo valor atual
 * @param {number|null} [priceOptions.nextPrice] Novo valor futuro agendado
 * @param {string|null} [priceOptions.nextPriceEffectiveDate] Data em que o reajuste entra em vigor
 * @returns {Promise<Object>} Assinatura atualizada
 */
export const updateSubscriptionPrice = async (id, {
    currentPrice,
    nextPrice,
    nextPriceEffectiveDate
} = {}) => {
    if (!id) throw new Error('ID da assinatura nao informado.');

    const payload = {
        updated_at: new Date().toISOString()
    };

    if (currentPrice !== undefined && currentPrice !== null) {
        payload.current_price = Number(currentPrice);
    }

    if (nextPrice !== undefined) {
        payload.next_price = nextPrice !== null ? Number(nextPrice) : null;
        payload.next_price_effective_date = nextPrice !== null ? nextPriceEffectiveDate : null;
    }

    return await updateSubscription(id, payload);
};

/**
 * Exclui uma assinatura de manutencao do sistema.
 *
 * @param {string} id ID da assinatura
 * @returns {Promise<boolean>} Sucesso da exclusao
 */
export const deleteSubscription = async (id) => {
    if (!id) throw new Error('ID da assinatura nao informado.');

    const { error } = await supabase
        .from('maintenance_subscriptions')
        .delete()
        .eq('id', id);

    if (error) {
        console.error('Erro ao excluir assinatura:', error);
        throw error;
    }

    return true;
};

/* ==========================================================================
   3. FATURAS E COBRANCAS PIX (maintenance_invoices)
   ========================================================================== */

/**
 * Lista as faturas de manutencao com filtros e dados da assinatura vinculada.
 *
 * @param {Object} [filters]
 * @param {string} [filters.subscriptionId] ID de uma assinatura especifica
 * @param {string} [filters.status] Status da fatura (pendente, pago, cancelado)
 * @param {string} [filters.search] Busca por codigo da fatura ou nome do cliente
 * @returns {Promise<Array>} Lista de faturas
 */
export const fetchInvoices = async (filters = {}) => {
    try {
        let query = supabase
            .from('maintenance_invoices')
            .select(`
                *,
                subscription:maintenance_subscriptions (
                    id,
                    subscription_code,
                    client_name,
                    client_document,
                    client_email,
                    client_phone,
                    plan_title,
                    billing_day
                )
            `)
            .order('due_date', { ascending: false });

        if (filters.subscriptionId) {
            query = query.eq('subscription_id', filters.subscriptionId);
        }

        if (filters.status && filters.status !== 'todos') {
            query = query.eq('status', filters.status);
        }

        if (filters.search && filters.search.trim() !== '') {
            query = query.ilike('invoice_code', `%${filters.search.trim()}%`);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Erro ao buscar faturas:', error);
            throw error;
        }

        return data || [];
    } catch (err) {
        console.error('Falha no servico fetchInvoices:', err);
        throw err;
    }
};

/**
 * Busca uma fatura por ID com todos os detalhes e vinculo de assinatura.
 *
 * @param {string} id ID da fatura
 * @returns {Promise<Object>} Dados da fatura
 */
export const getInvoiceById = async (id) => {
    if (!id) throw new Error('ID da fatura nao informado.');

    try {
        const { data, error } = await supabase
            .from('maintenance_invoices')
            .select(`
                *,
                subscription:maintenance_subscriptions (
                    id,
                    subscription_code,
                    client_name,
                    client_document,
                    client_email,
                    client_phone,
                    plan_title,
                    billing_day,
                    current_price,
                    covered_websites
                )
            `)
            .eq('id', id)
            .single();

        if (error) {
            console.error('Erro ao buscar fatura por ID:', error);
            throw error;
        }

        return data;
    } catch (err) {
        console.error('Falha no servico getInvoiceById:', err);
        throw err;
    }
};

/**
 * Gera uma nova fatura para uma assinatura, integrando com o gateway PushinPay.
 * Calcula o valor correto (considerando reajuste futuro caso a data de vigencia ja tenha chegado)
 * e gera o QR Code e chave Copia e Cola PIX.
 *
 * @param {string} subscriptionId ID da assinatura
 * @param {Object} [options]
 * @param {string} [options.dueDate] Data de vencimento especifica (YYYY-MM-DD)
 * @param {number} [options.customAmount] Valor customizado opcional
 * @param {string} [options.notes] Observacoes na fatura
 * @returns {Promise<Object>} Fatura gerada com dados do Pix
 */
export const generateInvoiceForSubscription = async (subscriptionId, options = {}) => {
    if (!subscriptionId) {
        throw new Error('ID da assinatura e obrigatorio para geracao de fatura.');
    }

    // 1. Busca dados da assinatura
    const subscription = await getSubscriptionById(subscriptionId);
    if (!subscription) {
        throw new Error(`Assinatura nao encontrada para o ID: ${subscriptionId}`);
    }

    // 2. Protecao contra duplicidade: Se ja existe uma fatura pendente e nao foi forcada nova emissao,
    // reaproveita a mesma fatura para o ciclo, garantindo que possua o QR Code PIX ativo.
    if (!options.forceNew) {
        const { data: existingInvoices } = await supabase
            .from('maintenance_invoices')
            .select(`
                *,
                subscription:maintenance_subscriptions (
                    id,
                    subscription_code,
                    client_name,
                    client_document,
                    client_email,
                    client_phone,
                    plan_title,
                    billing_day,
                    current_price,
                    covered_websites
                )
            `)
            .eq('subscription_id', subscriptionId)
            .eq('status', 'pendente')
            .order('created_at', { ascending: false })
            .limit(1);

        if (existingInvoices && existingInvoices.length > 0) {
            const existing = existingInvoices[0];
            return await ensureInvoicePix(existing.id);
        }
    }

    // 3. Determina a data de vencimento
    const dueDate = options.dueDate || subscription.next_due_date || calculateNextDueDate(subscription.billing_day);

    // 3. Determina o valor da fatura
    let invoiceAmount = Number(subscription.current_price);

    if (options.customAmount !== undefined && options.customAmount !== null) {
        invoiceAmount = Number(options.customAmount);
    } else if (
        subscription.next_price &&
        subscription.next_price_effective_date &&
        dueDate >= subscription.next_price_effective_date
    ) {
        // Se a data de vencimento atinge a vigencia do novo valor, aplica o reajuste
        invoiceAmount = Number(subscription.next_price);
    }

    // 4. Gera codigo unico da fatura
    const invoiceCode = generateUniqueCode('FAT');

    // 5. Gera a cobranca via gateway ativo (Asaas ou PushinPay)
    const asaasSettings = await fetchAsaasSettings().catch(() => ({ active_gateway: 'pushinpay' }));
    const activeGateway = options.gateway || asaasSettings.active_gateway || 'pushinpay';

    let gatewayResult = null;
    let gatewayUsed = activeGateway;

    if (activeGateway === 'asaas') {
        try {
            const asaasResponse = await generateAsaasPixInvoice({
                clientName: subscription.client_name,
                clientDocument: subscription.client_document,
                clientEmail: subscription.client_email,
                clientPhone: subscription.client_phone,
                amount: invoiceAmount,
                dueDate,
                description: `${subscription.plan_title} (${subscription.client_name})`,
                invoiceCode
            });
            gatewayResult = {
                id: asaasResponse.paymentId,
                qr_code: asaasResponse.pixQrCode,
                qr_code_base64: asaasResponse.pixQrCodeBase64,
                asaas_id: asaasResponse.paymentId,
                asaas_invoice_url: asaasResponse.invoiceUrl
            };
        } catch (asaasError) {
            console.warn('Aviso: Gateway Asaas retornou erro na emissao, usando fallback:', asaasError.message);
        }
    }

    // Se nao for Asaas ou se Asaas falhou, tenta PushinPay
    if (!gatewayResult?.qr_code && activeGateway === 'pushinpay') {
        try {
            const pushinPayResponse = await createCashInPix({
                amount: invoiceAmount,
                invoiceCode,
                description: `${subscription.plan_title} (${subscription.client_name})`
            });
            gatewayResult = {
                id: pushinPayResponse.id,
                qr_code: pushinPayResponse.qr_code,
                qr_code_base64: pushinPayResponse.qr_code_base64
            };
        } catch (gatewayError) {
            console.warn('Aviso: Gateway PushinPay retornou erro na emissao, usando geracao de contingencia com PIX BR Code:', gatewayError.message);
        }
    }

    // Fallback de contingencia BR Code padrao caso nenhum gateway tenha gerado QR Code
    if (!gatewayResult?.qr_code) {
        try {
            const settings = await fetchPushinPaySettings();
            const defaultKey = settings?.default_pix_key || '55812208000105';
            const brCodePayload = generatePixPayload({
                pixKey: defaultKey,
                amount: invoiceAmount,
                receiverName: 'Rafael Pita Solutions',
                receiverCity: 'Aracaju',
                txid: invoiceCode.replace(/[^a-zA-Z0-9]/g, '')
            });
            gatewayResult = {
                id: 'emv_brcode_' + Date.now().toString(36),
                qr_code: brCodePayload,
                qr_code_base64: null
            };
        } catch (brCodeErr) {
            console.error('Erro ao gerar contingencia BR Code:', brCodeErr);
            gatewayResult = {
                id: 'err_fallback_' + Date.now().toString(36),
                qr_code: null,
                qr_code_base64: null
            };
        }
    }

    // 6. Insere a fatura no banco de dados
    const invoicePayload = {
        subscription_id: subscription.id,
        invoice_code: invoiceCode,
        amount: invoiceAmount,
        due_date: dueDate,
        status: 'pendente',
        pushinpay_id: gatewayResult?.id || null,
        pix_qr_code: gatewayResult?.qr_code || null,
        pix_qr_code_base64: gatewayResult?.qr_code_base64 || null,
        asaas_id: gatewayResult?.asaas_id || null,
        asaas_invoice_url: gatewayResult?.asaas_invoice_url || null,
        gateway: gatewayUsed,
        covered_websites: subscription.covered_websites || null,
        notes: options.notes ? options.notes.trim() : null
    };

    const { data: createdInvoice, error: invoiceError } = await supabase
        .from('maintenance_invoices')
        .insert([invoicePayload])
        .select(`
            *,
            subscription:maintenance_subscriptions (
                id,
                subscription_code,
                client_name,
                client_document,
                client_email,
                client_phone,
                plan_title,
                covered_websites
            )
        `)
        .single();

    if (invoiceError) {
        console.error('Erro ao salvar fatura gerada:', invoiceError);
        throw invoiceError;
    }

    return createdInvoice;
};

/**
 * Garante que a fatura possua um QR Code e codigo Copia e Cola PIX valido e ativo.
 * Se a fatura ja possuir pix_qr_code valido emitido recentemente (menos de 20h para cobrancas dinamicas PushinPay),
 * reaproveita o codigo sem custo extra.
 * Caso o codigo tenha expirado (mais de 20h na PushinPay), ou forceRefresh seja solicitado,
 * ou nao possua codigo valido, emite imediatamente uma nova cobranca na PushinPay
 * ou recorre a geracao estatica BR Code com a chave oficial cadastrada.
 *
 * @param {string} invoiceId ID da fatura
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh=false] Forcar geracao de novo PIX mesmo se existir codigo
 * @returns {Promise<Object>} Fatura atualizada com os dados do PIX
 */
export const ensureInvoicePix = async (invoiceId, options = {}) => {
    const { forceRefresh = false } = options;
    if (!invoiceId) throw new Error('ID da fatura nao informado.');

    const invoice = await getInvoiceById(invoiceId);
    if (!invoice) throw new Error(`Fatura nao encontrada para o ID: ${invoiceId}`);

    // Verifica se o codigo PIX existente ainda e valido ou se e permanente
    const hasPixCode = Boolean(invoice.pix_qr_code && invoice.pix_qr_code.trim() !== '');
    const isErrorFallback = invoice.pushinpay_id?.startsWith('err_fallback_');
    const isStaticBrCode = invoice.pushinpay_id?.startsWith('emv_brcode_');
    const hasInvalidStaticTag = isStaticBrCode && invoice.pix_qr_code?.includes('000201010212');

    // Cobrancas dinamicas da PushinPay/Woovi expiram em 24h.
    // Se a fatura foi criada/atualizada ha mais de 20h, o QR Code dinamico expira no app bancario.
    const lastUpdate = new Date(invoice.updated_at || invoice.created_at || 0).getTime();
    const hoursSinceUpdate = (Date.now() - lastUpdate) / (1000 * 60 * 60);
    const isDynamicExpired = !isStaticBrCode && hoursSinceUpdate >= 20;

    const settings = await fetchPushinPaySettings();
    const asaasSettings = await fetchAsaasSettings().catch(() => ({ active_gateway: 'pushinpay' }));
    const hasGatewayToken = Boolean(
        (settings?.pushinpay_token && settings.pushinpay_token.trim() !== '') ||
        (asaasSettings?.asaas_token && asaasSettings.asaas_token.trim() !== '')
    );

    // Se era contingencia estatica mas ha gateway configurado, ou se tem tag estatica invalida, promove/regenera
    const shouldUpgradeStaticToGateway = isStaticBrCode && hasGatewayToken;

    // Se possui codigo valido, nao e fallback de erro, nao expirou, nao precisa promover e nao foi forcada a atualizacao:
    if (hasPixCode && !isErrorFallback && !isDynamicExpired && !hasInvalidStaticTag && !shouldUpgradeStaticToGateway && !forceRefresh) {
        return invoice;
    }

    const useAsaas = invoice.gateway === 'asaas' || (!invoice.gateway && asaasSettings.active_gateway === 'asaas');

    let gatewayResult = null;
    let asaasId = invoice.asaas_id || null;
    let asaasInvoiceUrl = invoice.asaas_invoice_url || null;

    if (useAsaas) {
        try {
            const asaasResponse = await generateAsaasPixInvoice({
                clientName: invoice.subscription?.client_name || 'Cliente',
                clientDocument: invoice.subscription?.client_document || '',
                clientEmail: invoice.subscription?.client_email || '',
                clientPhone: invoice.subscription?.client_phone || '',
                amount: Number(invoice.amount),
                dueDate: invoice.due_date,
                description: `${invoice.subscription?.plan_title || 'Manutencao'} (${invoice.invoice_code})`,
                invoiceCode: invoice.invoice_code
            });
            gatewayResult = {
                id: asaasResponse.paymentId,
                qr_code: asaasResponse.pixQrCode,
                qr_code_base64: asaasResponse.pixQrCodeBase64
            };
            asaasId = asaasResponse.paymentId;
            asaasInvoiceUrl = asaasResponse.invoiceUrl;
        } catch (asaasError) {
            console.warn('Aviso: Asaas indisponivel para refresh PIX, tentando PushinPay:', asaasError.message);
        }
    }

    if (!gatewayResult?.qr_code) {
        try {
            const pushinPayResponse = await createCashInPix({
                amount: Number(invoice.amount),
                invoiceId: invoice.id,
                invoiceCode: invoice.invoice_code,
                description: `${invoice.subscription?.plan_title || 'Manutencao'} (${invoice.invoice_code})`
            });
            gatewayResult = {
                id: pushinPayResponse.id,
                qr_code: pushinPayResponse.qr_code,
                qr_code_base64: pushinPayResponse.qr_code_base64
            };
        } catch (gatewayError) {
            console.warn('Aviso: PushinPay indisponivel, utilizando geracao de contingencia BR Code:', gatewayError.message);
        }
    }

    let finalPixCode = gatewayResult?.qr_code || null;
    let finalPixBase64 = gatewayResult?.qr_code_base64 || null;
    let finalGatewayId = gatewayResult?.id || null;

    // Se o gateway nao retornou codigo (ou falhou), gera via BR Code EMV padrao
    if (!finalPixCode) {
        const defaultKey = settings?.default_pix_key || '55812208000105';
        finalPixCode = generatePixPayload({
            pixKey: defaultKey,
            amount: Number(invoice.amount),
            receiverName: 'Rafael Pita Solutions',
            receiverCity: 'Aracaju',
            txid: invoice.invoice_code.replace(/[^a-zA-Z0-9]/g, '')
        });
        finalGatewayId = 'emv_brcode_' + Date.now().toString(36);
    }

    // Atualiza a fatura no banco de dados
    const { data: updatedInvoice, error } = await supabase
        .from('maintenance_invoices')
        .update({
            pushinpay_id: finalGatewayId,
            pix_qr_code: finalPixCode,
            pix_qr_code_base64: finalPixBase64,
            asaas_id: asaasId,
            asaas_invoice_url: asaasInvoiceUrl,
            gateway: useAsaas ? 'asaas' : (invoice.gateway || 'pushinpay'),
            updated_at: new Date().toISOString()
        })
        .eq('id', invoice.id)
        .select(`
            *,
            subscription:maintenance_subscriptions (
                id,
                subscription_code,
                client_name,
                client_document,
                client_email,
                client_phone,
                plan_title,
                billing_day,
                current_price,
                covered_websites
            )
        `)
        .single();

    if (error) {
        console.error('Erro ao atualizar fatura com PIX gerado:', error);
        throw error;
    }

    return updatedInvoice;
};

/**
 * Exclui uma fatura do sistema caso necessario (ex: fatura gerada por engano).
 *
 * @param {string} invoiceId ID da fatura
 * @returns {Promise<boolean>} Sucesso da exclusao
 */
export const deleteInvoice = async (invoiceId) => {
    if (!invoiceId) throw new Error('ID da fatura nao informado.');

    const { error } = await supabase
        .from('maintenance_invoices')
        .delete()
        .eq('id', invoiceId);

    if (error) {
        console.error('Erro ao excluir fatura:', error);
        throw error;
    }

    return true;
};

/**
 * Confirma o pagamento manual de uma fatura (ex: transferencia, PIX direto ou dinheiro).
 * Atualiza a fatura para 'pago', registra a data, avanca o proximo vencimento da assinatura
 * em 1 mes e aplica reajuste de preco pendente caso agendado.
 *
 * @param {string} invoiceId ID da fatura
 * @param {Object} [options]
 * @param {string} [options.paidAt] Data/hora do pagamento (ISO)
 * @param {string} [options.notes] Observacoes complementares
 * @returns {Promise<Object>} Objeto com fatura e assinatura atualizadas
 */
export const confirmManualPayment = async (invoiceId, options = {}) => {
    if (!invoiceId) throw new Error('ID da fatura nao informado.');

    const invoice = await getInvoiceById(invoiceId);
    if (!invoice) throw new Error(`Fatura nao encontrada: ${invoiceId}`);

    const subscription = invoice.subscription;
    const paymentTimestamp = options.paidAt || new Date().toISOString();

    // 1. Atualiza a fatura para pago
    const invoiceUpdatePayload = {
        status: 'pago',
        paid_at: paymentTimestamp,
        updated_at: new Date().toISOString()
    };

    if (options.notes) {
        invoiceUpdatePayload.notes = invoice.notes
            ? `${invoice.notes}\n[Pagamento Manual]: ${options.notes}`
            : `[Pagamento Manual]: ${options.notes}`;
    }

    const { data: updatedInvoice, error: invoiceError } = await supabase
        .from('maintenance_invoices')
        .update(invoiceUpdatePayload)
        .eq('id', invoiceId)
        .select()
        .single();

    if (invoiceError) {
        console.error('Erro ao liquidar fatura:', invoiceError);
        throw invoiceError;
    }

    // 2. Se houver assinatura vinculada, avanca o ciclo
    let updatedSubscription = null;
    if (subscription?.id) {
        // Recalcula o proximo vencimento somando 1 mes a partir do vencimento da fatura
        const nextDueDate = calculateNextDueDate(subscription.billing_day, invoice.due_date);

        const subUpdatePayload = {
            last_payment_date: paymentTimestamp,
            next_due_date: nextDueDate,
            updated_at: new Date().toISOString()
        };

        // Se a assinatura estava suspensa ou com atraso, restaura para ativo
        if (subscription.status !== 'ativo') {
            subUpdatePayload.status = 'ativo';
        }

        // Verifica se havia novo preco programado para vigorar
        if (
            subscription.next_price &&
            subscription.next_price_effective_date &&
            nextDueDate >= subscription.next_price_effective_date
        ) {
            subUpdatePayload.current_price = Number(subscription.next_price);
            subUpdatePayload.next_price = null;
            subUpdatePayload.next_price_effective_date = null;
        }

        const { data: subData, error: subError } = await supabase
            .from('maintenance_subscriptions')
            .update(subUpdatePayload)
            .eq('id', subscription.id)
            .select()
            .single();

        if (subError) {
            console.error('Erro ao atualizar ciclo da assinatura:', subError);
        } else {
            updatedSubscription = subData;
        }
    }

    return {
        invoice: updatedInvoice,
        subscription: updatedSubscription || subscription
    };
};

/**
 * Desfaz a confirmacao manual de pagamento de uma fatura (Estorno / Reabertura).
 * Retorna a fatura para o status 'pendente', limpa o 'paid_at', restaura a data de proximo
 * vencimento da assinatura para a data da fatura reaberta e recalcula o ultimo pagamento.
 *
 * @param {string} invoiceId ID da fatura a ter a baixa desfeita
 * @param {Object} [options]
 * @param {string} [options.reason] Motivo do estorno / cancelamento da baixa
 * @returns {Promise<Object>} Objeto com a fatura reaberta e a assinatura atualizada
 */
export const undoManualPayment = async (invoiceId, options = {}) => {
    if (!invoiceId) throw new Error('ID da fatura nao informado.');

    const invoice = await getInvoiceById(invoiceId);
    if (!invoice) throw new Error(`Fatura nao encontrada: ${invoiceId}`);

    if (invoice.status !== 'pago') {
        throw new Error('Apenas faturas pagas ou baixadas podem ter o pagamento desfeito.');
    }

    const subscription = invoice.subscription;

    // 1. Atualiza a fatura de volta para 'pendente' e remove a data de pagamento
    const invoiceUpdatePayload = {
        status: 'pendente',
        paid_at: null,
        updated_at: new Date().toISOString()
    };

    if (options.reason) {
        invoiceUpdatePayload.notes = invoice.notes
            ? `${invoice.notes}\n[Baixa Desfeita]: ${options.reason}`
            : `[Baixa Desfeita]: ${options.reason}`;
    }

    const { data: updatedInvoice, error: invoiceError } = await supabase
        .from('maintenance_invoices')
        .update(invoiceUpdatePayload)
        .eq('id', invoiceId)
        .select()
        .single();

    if (invoiceError) {
        console.error('Erro ao estornar fatura:', invoiceError);
        throw invoiceError;
    }

    // 2. Se houver assinatura vinculada, restaura a data de vencimento e ultimo pagamento
    let updatedSubscription = null;
    if (subscription?.id) {
        // Busca se ainda ha outras faturas pagas anteriores para manter o last_payment_date consistente
        const { data: otherPaidInvoices } = await supabase
            .from('maintenance_invoices')
            .select('paid_at')
            .eq('subscription_id', subscription.id)
            .eq('status', 'pago')
            .neq('id', invoiceId)
            .order('paid_at', { ascending: false })
            .limit(1);

        const previousLastPaymentDate = otherPaidInvoices && otherPaidInvoices.length > 0
            ? otherPaidInvoices[0].paid_at
            : null;

        const subUpdatePayload = {
            next_due_date: invoice.due_date,
            last_payment_date: previousLastPaymentDate,
            updated_at: new Date().toISOString()
        };

        const { data: subData, error: subError } = await supabase
            .from('maintenance_subscriptions')
            .update(subUpdatePayload)
            .eq('id', subscription.id)
            .select()
            .single();

        if (subError) {
            console.error('Erro ao reverter ciclo da assinatura:', subError);
        } else {
            updatedSubscription = subData;
        }
    }

    return {
        invoice: updatedInvoice,
        subscription: updatedSubscription || subscription
    };
};

/* ==========================================================================
   4. PORTAL DO CLIENTE E CONSULTA PUBLICA (SEM SENHA)
   ========================================================================== */

/**
 * Consulta os dados consolidados do cliente para exibicao no Portal Publico.
 * Permite busca unificada por CPF/CNPJ (apenas numeros) ou e-mail (case insensitive).
 *
 * @param {string} documentOrEmail Documento (CPF/CNPJ) ou E-mail do cliente
 * @returns {Promise<Object>} Resumo completo de assinaturas, faturas abertas/pagas e chamados
 */
export const fetchClientPortalData = async (documentOrEmail) => {
    if (!documentOrEmail || !documentOrEmail.trim()) {
        throw new Error('Informe o CPF, CNPJ ou E-mail para acessar o portal.');
    }

    const cleanInput = documentOrEmail.trim();
    const isEmail = cleanInput.includes('@');
    const cleanDoc = sanitizeDocument(cleanInput);

    try {
        let subscriptionQuery = supabase
            .from('maintenance_subscriptions')
            .select(`
                *,
                category:maintenance_categories (
                    id,
                    name,
                    color,
                    icon
                )
            `)
            .order('created_at', { ascending: false });

        if (isEmail) {
            subscriptionQuery = subscriptionQuery.ilike('client_email', cleanInput.toLowerCase());
        } else {
            subscriptionQuery = subscriptionQuery.eq('client_document', cleanDoc);
        }

        const { data: subscriptions, error: subError } = await subscriptionQuery;

        if (subError) {
            console.error('Erro ao buscar dados do cliente no portal:', subError);
            throw subError;
        }

        if (!subscriptions || subscriptions.length === 0) {
            return {
                notFound: true,
                client: null,
                subscriptions: [],
                pendingInvoices: [],
                paidInvoices: [],
                supportTickets: []
            };
        }

        // Dados do cliente a partir da assinatura mais recente
        const primarySub = subscriptions[0];
        const clientProfile = {
            name: primarySub.client_name,
            document: primarySub.client_document,
            email: primarySub.client_email,
            phone: primarySub.client_phone,
            company: primarySub.client_company
        };

        const subscriptionIds = subscriptions.map((s) => s.id);

        // Busca todas as faturas das assinaturas localizadas
        const { data: invoices, error: invError } = await supabase
            .from('maintenance_invoices')
            .select('*')
            .in('subscription_id', subscriptionIds)
            .order('due_date', { ascending: false });

        if (invError) {
            console.warn('Aviso ao buscar faturas no portal:', invError.message);
        }

        const allInvoices = invoices || [];
        const pendingInvoices = allInvoices.filter((inv) => inv.status !== 'pago' && inv.status !== 'cancelado');
        const paidInvoices = allInvoices.filter((inv) => inv.status === 'pago');

        // Busca chamados de suporte vinculados ao documento ou as assinaturas
        let ticketQuery = supabase
            .from('support_tickets')
            .select('*')
            .order('created_at', { ascending: false });

        if (clientProfile.document) {
            ticketQuery = ticketQuery.or(`client_document.eq.${clientProfile.document},client_email.ilike.${clientProfile.email}`);
        } else {
            ticketQuery = ticketQuery.ilike('client_email', clientProfile.email);
        }

        const { data: tickets, error: ticketError } = await ticketQuery;
        if (ticketError) {
            console.warn('Aviso ao buscar chamados no portal:', ticketError.message);
        }

        return {
            notFound: false,
            client: clientProfile,
            subscriptions,
            pendingInvoices,
            paidInvoices,
            supportTickets: tickets || []
        };
    } catch (err) {
        console.error('Falha geral no servico fetchClientPortalData:', err);
        throw err;
    }
};

/**
 * Registra a abertura de um chamado de suporte a partir do Portal do Cliente.
 * Gera codigo unico com prefixo TICK (ex: TICK-2026-X8P1).
 *
 * @param {Object} ticketData
 * @param {string} [ticketData.subscriptionId] ID opcional da assinatura relacionada
 * @param {string} ticketData.clientName Nome do cliente
 * @param {string} ticketData.clientEmail E-mail de contato
 * @param {string} [ticketData.clientDocument] CPF ou CNPJ
 * @param {string} ticketData.subject Assunto do chamado
 * @param {string} ticketData.message Mensagem descritiva da solicitacao
 * @param {string} [ticketData.priority] Prioridade (baixa, normal, alta, urgente)
 * @returns {Promise<Object>} Chamado cadastrado
 */
export const createClientTicket = async ({
    subscriptionId = null,
    clientName,
    clientEmail,
    clientDocument = '',
    subject,
    message,
    priority = 'normal',
    attachmentUrl = null,
    attachments = []
}) => {
    if (!clientName || !clientName.trim()) {
        throw new Error('Nome do solicitante e obrigatorio.');
    }
    if (!clientEmail || !clientEmail.trim()) {
        throw new Error('E-mail do solicitante e obrigatorio.');
    }
    if (!subject || !subject.trim()) {
        throw new Error('Assunto do chamado e obrigatorio.');
    }
    if (!message || !message.trim()) {
        throw new Error('Descricao da solicitacao e obrigatoria.');
    }

    const ticketCode = generateUniqueCode('TICK');
    const cleanDoc = clientDocument ? sanitizeDocument(clientDocument) : null;

    const payload = {
        ticket_code: ticketCode,
        client_name: clientName.trim(),
        client_email: clientEmail.trim().toLowerCase(),
        client_document: cleanDoc,
        subscription_id: subscriptionId || null,
        subject: subject.trim(),
        message: message.trim(),
        status: 'aberto',
        priority: priority || 'normal',
        attachment_url: attachmentUrl || null,
        attachments: attachments || []
    };

    const { data, error } = await supabase
        .from('support_tickets')
        .insert([payload])
        .select()
        .single();

    if (error) {
        console.error('Erro ao abrir chamado de suporte:', error);
        throw error;
    }

    return data;
};

/**
 * Atualiza dados cadastrais do cliente (CPF/CNPJ, WhatsApp, Nome, Empresa) em suas assinaturas.
 * Permite ao cliente completar o cadastro sem senha ao entrar pela primeira vez via e-mail.
 *
 * @param {string} email E-mail do cliente
 * @param {Object} profileData Dados complementares
 * @returns {Promise<Array>} Registros atualizados
 */
export const updateClientProfile = async (email, profileData = {}) => {
    if (!email || !email.trim()) {
        throw new Error('E-mail do cliente e obrigatorio.');
    }

    const cleanEmail = email.trim().toLowerCase();
    const updatePayload = {
        updated_at: new Date().toISOString()
    };

    if (profileData.document !== undefined) {
        updatePayload.client_document = profileData.document ? sanitizeDocument(profileData.document) : null;
    }
    if (profileData.phone !== undefined) {
        updatePayload.client_phone = profileData.phone ? sanitizePhone(profileData.phone) : null;
    }
    if (profileData.name && profileData.name.trim()) {
        updatePayload.client_name = profileData.name.trim();
    }
    if (profileData.company !== undefined) {
        updatePayload.client_company = profileData.company ? profileData.company.trim() : null;
    }

    const { data, error } = await supabase
        .from('maintenance_subscriptions')
        .update(updatePayload)
        .ilike('client_email', cleanEmail)
        .select();

    if (error) {
        console.error('Erro ao atualizar cadastro do cliente:', error);
        throw error;
    }

    return data;
};

/**
 * Consulta o status atualizado de pagamento de uma fatura via endpoint de sincronizacao/webhook
 * (e faz fallback seguro direto no banco de dados caso o endpoint backend nao esteja acessivel).
 *
 * @param {string} invoiceId ID da fatura
 * @returns {Promise<{ status: string, synced_from_gateway?: boolean, paid_at?: string }>}
 */
export const checkInvoicePaymentStatus = async (invoiceId) => {
    if (!invoiceId) throw new Error('ID da fatura nao informado.');

    try {
        const resp = await fetch(`/api/pix/status?invoiceId=${encodeURIComponent(invoiceId)}`, {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
        });
        if (resp.ok) {
            return await resp.json();
        }
    } catch (err) {
        console.warn('[checkInvoicePaymentStatus] Endpoint /api/pix/status indisponivel, consultando banco:', err.message);
    }

    const invoice = await getInvoiceById(invoiceId);
    return {
        status: invoice?.status || 'pendente',
        paid_at: invoice?.paid_at || null,
        invoice_code: invoice?.invoice_code
    };
};


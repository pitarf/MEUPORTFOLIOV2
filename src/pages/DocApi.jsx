import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Copy, Check, Terminal, Code2, Sparkles, KeyRound, Image as ImageIcon, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';

const CATEGORIES_LIST = [
    { id: 1, slug: 'design-grafico', title: 'Design Gráfico' },
    { id: 2, slug: 'fotografia', title: 'Fotografia' },
    { id: 3, slug: 'desenvolvimento-web', title: 'Desenvolvimento de Sites' },
    { id: 4, slug: 'dashboards-power-bi', title: 'Dashboards em Power BI' },
    { id: 5, slug: 'videos-com-ia', title: 'Produção com IA' },
    { id: 6, slug: 'trafego-pago', title: 'Tráfego Pago' },
    { id: 7, slug: 'manutencao-computadores', title: 'Manutenção de Computadores' },
    { id: 8, slug: 'instalacao-cftv', title: 'Instalação de Câmeras (CFTV)' }
];

const PAYLOAD_EXAMPLE = `{
  "title": "Sistema BCont Digital",
  "slug": "sistema-bcont-digital",
  "category_slug": "desenvolvimento-web",
  "client": "BCont Contabilidade Digital",
  "year": 2026,
  "services": ["React", "PostgreSQL", "Docker", "Supabase"],
  "description": "Plataforma completa de gestão contábil e conciliação bancária automatizada.",
  "challenge": "Centralizar extratos bancários em PDF e planilhas com alta performance e segurança.",
  "solution": "Infraestrutura dedicada em Docker com PostgreSQL 17, API própria e painel moderno.",
  "results": "Redução de 70% no tempo operacional de conciliação mensal.",
  "project_url": "https://painel.bcontdigital.com.br",
  "main_image_url": "https://ramiell.com/uploads/projects/bcont-capa.png",
  "gallery_urls": [
    "https://ramiell.com/uploads/projects/bcont-tela1.png"
  ],
  "video_urls": [],
  "main_image_aspect_ratio": "16:9",
  "gallery_aspect_ratio": "4:5",
  "allow_image_download": true,
  "display_order": 1,
  "upsert": true
}`;

const CURL_CREATE_EXAMPLE = `curl -X POST "https://ramiell.com/api/portfolio/projects" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <SUA_API_KEY>" \\
  -d '${PAYLOAD_EXAMPLE}'`;

const AI_SYSTEM_PROMPT = `Você é um assistente responsável por publicar projetos no portfólio oficial via API REST.

Base URL: https://ramiell.com/api/portfolio (ou https://rafaelpitaoficial.com.br/api/portfolio)
Autenticação obrigatória em todas as requisições:
Header: x-api-key: <SUA_API_KEY>

Endpoints disponíveis:
1. GET /categories -> Lista as categorias válidas (id e slug).
2. GET /projects -> Lista os projetos já cadastrados para evitar duplicidade.
3. POST /projects -> Cria um novo projeto (ou atualiza se enviar "upsert": true com o mesmo "slug").
4. DELETE /projects/:idOrSlug -> Remove um projeto pelo ID numérico ou slug.

Regras para montar o JSON do POST /projects:
- "title" (obrigatório): Nome do projeto.
- "slug" (opcional): Gerado automaticamente do title se omitido.
- "category_slug" (recomendado) ou "category_id": Use um dos slugs válidos: design-grafico, fotografia, desenvolvimento-web, dashboards-power-bi, videos-com-ia, trafego-pago, manutencao-computadores, instalacao-cftv.
- "client": Nome do cliente ou marca.
- "year": Ano numérico (ex: 2026).
- "services": Array de strings com tecnologias/serviços (ex: ["React", "Node.js", "PostgreSQL"]).
- "description", "challenge", "solution", "results": Textos descritivos em PT-BR.
- "project_url": URL pública do projeto (se houver).
- Imagens: Envie "main_image_url" (URL) OU "main_image_base64" (data:image/png;base64,...). Para galeria, envie "gallery_urls" (array de URLs) OU "gallery_base64" (array de strings base64). O servidor salva base64 automaticamente em /uploads/projects/.
- "upsert": true permite atualizar caso o slug já exista.

Sempre consulte GET /categories antes de enviar caso tenha dúvida sobre a categoria.`;

/**
 * Página de documentação técnica da API de Portfólio (/doc-api)
 * Voltada para integrações automatizadas e agentes de IA.
 */
const DocApi = () => {
    const { toast } = useToast();
    const [copiedKey, setCopiedKey] = useState(null);

    const handleCopy = async (key, text) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            toast({
                title: 'Copiado!',
                description: 'Conteúdo copiado para a área de transferência.'
            });
            setTimeout(() => setCopiedKey(null), 2500);
        } catch {
            toast({
                variant: 'destructive',
                title: 'Erro ao copiar',
                description: 'Selecione e copie manualmente.'
            });
        }
    };

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://ramiell.com';

    return (
        <>
            <Helmet>
                <title>Documentação da API de Portfólio | /doc-api</title>
                <meta name="robots" content="noindex, nofollow" />
            </Helmet>

            <div className="min-h-screen py-14 px-4 md:px-8 bg-background text-foreground">
                <div className="max-w-5xl mx-auto space-y-10">
                    {/* Cabeçalho */}
                    <div className="space-y-3 border-b border-border pb-6">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-mono font-semibold">
                            <Terminal className="w-3.5 h-3.5" />
                            API REST • PORTFÓLIO AUTOMATIZADO
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
                            Documentação da API de Projetos
                        </h1>
                        <p className="text-muted-foreground text-sm md:text-base max-w-3xl">
                            Especificação completa para cadastrar, atualizar e consultar projetos no portfólio via HTTP/JSON — pronta para uso por agentes de IA, scripts ou automações.
                        </p>
                    </div>

                    {/* Base URL & Autenticação */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-5 rounded-2xl border border-border bg-card space-y-2">
                            <div className="flex items-center gap-2 text-sm font-semibold">
                                <Code2 className="w-4 h-4 text-primary" />
                                Base URL
                            </div>
                            <code className="block text-xs font-mono p-2.5 rounded-lg bg-muted/60 border border-border break-all">
                                {origin}/api/portfolio
                            </code>
                            <p className="text-xs text-muted-foreground">
                                Compartilhado entre <strong>ramiell.com</strong> e <strong>rafaelpitaoficial.com.br</strong> (mesmo banco de dados).
                            </p>
                        </div>

                        <div className="p-5 rounded-2xl border border-border bg-card space-y-2">
                            <div className="flex items-center gap-2 text-sm font-semibold">
                                <KeyRound className="w-4 h-4 text-primary" />
                                Autenticação
                            </div>
                            <code className="block text-xs font-mono p-2.5 rounded-lg bg-muted/60 border border-border break-all">
                                x-api-key: &lt;SUA_API_KEY&gt;
                            </code>
                            <p className="text-xs text-muted-foreground">
                                Também aceita <code>Authorization: Bearer &lt;SUA_API_KEY&gt;</code>. Sem a chave válida, retorna <code>401</code>.
                            </p>
                        </div>
                    </div>

                    {/* Prompt Pronto para IA */}
                    <div className="p-6 rounded-2xl border border-primary/30 bg-primary/5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-lg font-bold flex items-center gap-2">
                                    <Sparkles className="w-5 h-5 text-primary" />
                                    Prompt Pronto para IA
                                </h2>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    Copie e cole estas instruções na sua IA para que ela suba projetos completos sem erros.
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => handleCopy('prompt', AI_SYSTEM_PROMPT)}
                                className="gap-1.5"
                            >
                                {copiedKey === 'prompt' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                {copiedKey === 'prompt' ? 'Prompt Copiado!' : 'Copiar Prompt'}
                            </Button>
                        </div>
                        <pre className="text-xs font-mono p-4 rounded-xl bg-background border border-border overflow-x-auto whitespace-pre-wrap leading-relaxed">
                            {AI_SYSTEM_PROMPT}
                        </pre>
                    </div>

                    {/* Endpoints */}
                    <div className="space-y-4">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            <Database className="w-5 h-5 text-primary" />
                            Endpoints Disponíveis
                        </h2>
                        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
                            <table className="w-full text-left text-xs md:text-sm">
                                <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                                    <tr>
                                        <th className="p-3.5 font-semibold">Método</th>
                                        <th className="p-3.5 font-semibold">Rota</th>
                                        <th className="p-3.5 font-semibold">Descrição</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border font-mono text-xs">
                                    <tr>
                                        <td className="p-3.5 text-emerald-600 dark:text-emerald-400 font-bold">GET</td>
                                        <td className="p-3.5">/api/portfolio/categories</td>
                                        <td className="p-3.5 font-sans text-muted-foreground">Lista todas as categorias disponíveis (id, slug, title).</td>
                                    </tr>
                                    <tr>
                                        <td className="p-3.5 text-emerald-600 dark:text-emerald-400 font-bold">GET</td>
                                        <td className="p-3.5">/api/portfolio/projects</td>
                                        <td className="p-3.5 font-sans text-muted-foreground">Lista todos os projetos cadastrados no portfólio.</td>
                                    </tr>
                                    <tr>
                                        <td className="p-3.5 text-blue-600 dark:text-blue-400 font-bold">POST</td>
                                        <td className="p-3.5">/api/portfolio/projects</td>
                                        <td className="p-3.5 font-sans text-muted-foreground">Cria um novo projeto (ou atualiza se <code>upsert: true</code>).</td>
                                    </tr>
                                    <tr>
                                        <td className="p-3.5 text-rose-600 dark:text-rose-400 font-bold">DELETE</td>
                                        <td className="p-3.5">/api/portfolio/projects/:idOrSlug</td>
                                        <td className="p-3.5 font-sans text-muted-foreground">Remove um projeto pelo ID numérico ou slug.</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Categorias */}
                    <div className="space-y-3">
                        <h2 className="text-xl font-bold">Categorias Válidas</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            {CATEGORIES_LIST.map((cat) => (
                                <div key={cat.id} className="p-3 rounded-xl border border-border bg-card text-xs space-y-1">
                                    <div className="font-semibold text-foreground">{cat.id}. {cat.title}</div>
                                    <code className="text-[11px] font-mono text-primary">{cat.slug}</code>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Upload de Imagens */}
                    <div className="p-5 rounded-2xl border border-border bg-card space-y-2">
                        <h3 className="text-base font-bold flex items-center gap-2">
                            <ImageIcon className="w-4 h-4 text-primary" />
                            Envio de Imagens (URL ou Base64)
                        </h3>
                        <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
                            Você pode enviar URLs públicas em <code>main_image_url</code> e <code>gallery_urls</code>, ou enviar imagens diretamente em Base64 usando <code>main_image_base64</code> e <code>gallery_base64</code> (ex: <code>data:image/png;base64,...</code>). O servidor salva automaticamente em <code>/uploads/projects/</code> e preenche a URL final no banco. Limite por requisição: <strong>25 MB</strong>.
                        </p>
                    </div>

                    {/* Exemplo Payload JSON */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold">Exemplo de Payload (POST /projects)</h2>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleCopy('json', PAYLOAD_EXAMPLE)}
                                className="gap-1.5 text-xs"
                            >
                                {copiedKey === 'json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedKey === 'json' ? 'Copiado!' : 'Copiar JSON'}
                            </Button>
                        </div>
                        <pre className="text-xs font-mono p-4 rounded-2xl bg-card border border-border overflow-x-auto leading-relaxed">
                            {PAYLOAD_EXAMPLE}
                        </pre>
                    </div>

                    {/* Exemplo cURL */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold">Exemplo cURL</h2>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleCopy('curl', CURL_CREATE_EXAMPLE)}
                                className="gap-1.5 text-xs"
                            >
                                {copiedKey === 'curl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedKey === 'curl' ? 'Copiado!' : 'Copiar cURL'}
                            </Button>
                        </div>
                        <pre className="text-xs font-mono p-4 rounded-2xl bg-card border border-border overflow-x-auto leading-relaxed">
                            {CURL_CREATE_EXAMPLE}
                        </pre>
                    </div>
                </div>
            </div>
        </>
    );
};

export default DocApi;

import AppLayout from '@/components/app-layout';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { normalizarBusca } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Filter,
    Music2,
    Search,
    X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

const POR_PAGINA = 20;

function Paginacao({
    paginaAtual,
    totalPaginas,
    onMudar,
}: {
    paginaAtual: number;
    totalPaginas: number;
    onMudar: (p: number) => void;
}) {
    if (totalPaginas <= 1) return null;

    const paginas: (number | 'ellipsis')[] = [];
    if (totalPaginas <= 7) {
        for (let i = 1; i <= totalPaginas; i++) paginas.push(i);
    } else {
        paginas.push(1);
        if (paginaAtual > 3) paginas.push('ellipsis');
        for (
            let i = Math.max(2, paginaAtual - 1);
            i <= Math.min(totalPaginas - 1, paginaAtual + 1);
            i++
        ) {
            paginas.push(i);
        }
        if (paginaAtual < totalPaginas - 2) paginas.push('ellipsis');
        paginas.push(totalPaginas);
    }

    return (
        <div className="flex flex-wrap items-center justify-center gap-1">
            <button
                onClick={() => onMudar(paginaAtual - 1)}
                disabled={paginaAtual === 1}
                className="flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:pointer-events-none disabled:opacity-40"
                aria-label="Página anterior"
            >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Anterior</span>
            </button>

            {paginas.map((p, i) =>
                p === 'ellipsis' ? (
                    <span key={`e-${i}`} className="px-2 text-sm text-gray-400">
                        …
                    </span>
                ) : (
                    <button
                        key={p}
                        onClick={() => onMudar(p)}
                        aria-current={p === paginaAtual ? 'page' : undefined}
                        className="flex h-9 min-w-9 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors"
                        style={
                            p === paginaAtual
                                ? { backgroundColor: '#C7AB65', color: 'white' }
                                : { color: '#374151' }
                        }
                        onMouseEnter={(e) => {
                            if (p !== paginaAtual)
                                e.currentTarget.style.backgroundColor =
                                    '#F5F0E8';
                        }}
                        onMouseLeave={(e) => {
                            if (p !== paginaAtual)
                                e.currentTarget.style.backgroundColor =
                                    'transparent';
                        }}
                    >
                        {p}
                    </button>
                ),
            )}

            <button
                onClick={() => onMudar(paginaAtual + 1)}
                disabled={paginaAtual === totalPaginas}
                className="flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:pointer-events-none disabled:opacity-40"
                aria-label="Próxima página"
            >
                <span className="hidden sm:inline">Próxima</span>
                <ChevronRight className="h-4 w-4" />
            </button>
        </div>
    );
}

interface Tema {
    id: number;
    nome: string;
}

interface Musica {
    id: number;
    numero: number;
    titulo: string;
    letra: string;
    autor?: string | null;
    tom?: string | null;
    temas?: Tema[];
}

interface EstadoCatalogo {
    busca: string;
    tema: string;
    autor: string;
    ordenacao: string;
    pagina: number;
}

const ESTADO_PADRAO: EstadoCatalogo = {
    busca: '',
    tema: '',
    autor: '',
    ordenacao: 'numero',
    pagina: 1,
};

// Estado do catálogo e música clicada, guardados na aba (sessionStorage)
// para restaurar a tela ao voltar de uma música.
const CHAVE_ESTADO = 'catalogo:estado';
const CHAVE_ANCORA = 'catalogo:ancora';

function lerStorage<T>(chave: string): T | null {
    try {
        const valor = sessionStorage.getItem(chave);
        return valor ? (JSON.parse(valor) as T) : null;
    } catch {
        return null;
    }
}

function gravarStorage(chave: string, valor: unknown) {
    try {
        sessionStorage.setItem(chave, JSON.stringify(valor));
    } catch {
        // storage indisponível (ex.: navegação privada): só não restaura
    }
}

function removerStorage(chave: string) {
    try {
        sessionStorage.removeItem(chave);
    } catch {
        // idem
    }
}

// Menor = mais relevante: número exato, título, autor, depois letra
function relevancia(musica: Musica, buscaNorm: string): number {
    if (musica.numero.toString() === buscaNorm) return 0;
    if (normalizarBusca(musica.titulo).includes(buscaNorm)) return 1;
    if (normalizarBusca(musica.autor ?? '').includes(buscaNorm)) return 2;
    return 3;
}

export default function Index({
    musicas,
    temas,
    autores,
}: {
    musicas: Musica[];
    temas: Tema[];
    autores: string[];
}) {
    const [estado, setEstado] = useState<EstadoCatalogo>(ESTADO_PADRAO);
    const [modalAberto, setModalAberto] = useState(false);
    const [ancora, setAncora] = useState<number | null>(null);
    const restaurado = useRef(false);

    const {
        busca,
        tema: temaSelecionado,
        autor: autorSelecionado,
        ordenacao,
    } = estado;

    // Mudar qualquer filtro volta para a primeira página
    const atualizarFiltro = (parcial: Partial<EstadoCatalogo>) =>
        setEstado((e) => ({ ...e, ...parcial, pagina: 1 }));
    const setBusca = (busca: string) => atualizarFiltro({ busca });
    const setTemaSelecionado = (tema: string) => atualizarFiltro({ tema });
    const setAutorSelecionado = (autor: string) => atualizarFiltro({ autor });
    const setOrdenacao = (ordenacao: string) => atualizarFiltro({ ordenacao });

    // Restaura filtros, página e posição ao voltar de uma música. Roda antes
    // da pintura (sem "piscar" a página 1) e fora do render, pois a página
    // também é renderizada no servidor (SSR).
    useLayoutEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const temaUrl = params.get('tema');
        const ancoraSalva = lerStorage<number>(CHAVE_ANCORA);
        const estadoSalvo = lerStorage<EstadoCatalogo>(CHAVE_ESTADO);

        if (temaUrl) {
            // Link "Ver mais músicas de <tema>"
            setEstado({ ...ESTADO_PADRAO, tema: temaUrl });
        } else if (ancoraSalva !== null && estadoSalvo) {
            setEstado({ ...ESTADO_PADRAO, ...estadoSalvo });
            setAncora(ancoraSalva);
        }

        removerStorage(CHAVE_ANCORA);
        restaurado.current = true;
    }, []);

    useEffect(() => {
        if (restaurado.current) gravarStorage(CHAVE_ESTADO, estado);
    }, [estado]);

    // Depois de restaurar, posiciona a tela na música de onde o usuário veio
    useEffect(() => {
        if (ancora === null) return;
        document
            .getElementById(`musica-${ancora}`)
            ?.scrollIntoView({ block: 'center' });
        setAncora(null);
    }, [ancora]);

    // Filtragem e ordenação no frontend
    const musicasFiltradas = useMemo(() => {
        let resultado = [...musicas];
        const buscaNorm = normalizarBusca(busca);

        // Filtro de busca (ignora acentuação e pontuação)
        if (buscaNorm) {
            resultado = resultado.filter(
                (musica) =>
                    musica.numero.toString().includes(buscaNorm) ||
                    normalizarBusca(musica.titulo).includes(buscaNorm) ||
                    normalizarBusca(musica.letra).includes(buscaNorm) ||
                    normalizarBusca(musica.autor ?? '').includes(buscaNorm),
            );
        }

        // Filtro por tema
        if (temaSelecionado) {
            resultado = resultado.filter((musica) =>
                musica.temas?.some((t) => t.id === parseInt(temaSelecionado)),
            );
        }

        // Filtro por autor
        if (autorSelecionado) {
            resultado = resultado.filter(
                (musica) => musica.autor === autorSelecionado,
            );
        }

        // Ordenação
        switch (ordenacao) {
            case 'numero':
                resultado.sort((a, b) => a.numero - b.numero);
                break;
            case 'numero_desc':
                resultado.sort((a, b) => b.numero - a.numero);
                break;
            case 'titulo':
                resultado.sort((a, b) => a.titulo.localeCompare(b.titulo));
                break;
            case 'titulo_desc':
                resultado.sort((a, b) => b.titulo.localeCompare(a.titulo));
                break;
        }

        // Com busca, os mais relevantes vêm primeiro (o sort é estável, então
        // a ordenação escolhida vale dentro de cada grupo)
        if (buscaNorm) {
            resultado.sort(
                (a, b) => relevancia(a, buscaNorm) - relevancia(b, buscaNorm),
            );
        }

        return resultado;
    }, [musicas, busca, temaSelecionado, autorSelecionado, ordenacao]);

    // Paginação (client-side, sobre o resultado já filtrado)
    const totalPaginas = Math.max(
        1,
        Math.ceil(musicasFiltradas.length / POR_PAGINA),
    );
    const paginaAtual = Math.min(estado.pagina, totalPaginas);

    const musicasPagina = musicasFiltradas.slice(
        (paginaAtual - 1) * POR_PAGINA,
        paginaAtual * POR_PAGINA,
    );

    const mudarPagina = (p: number) => {
        setEstado((e) => ({
            ...e,
            pagina: Math.min(Math.max(1, p), totalPaginas),
        }));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const limparFiltros = () => {
        setEstado(ESTADO_PADRAO);
        setModalAberto(false);
    };

    const temFiltrosAtivos =
        busca || temaSelecionado || autorSelecionado || ordenacao !== 'numero';

    return (
        <AppLayout>
            <div className="mx-auto max-w-4xl">
                {/* Header */}
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h1 className="mb-2 text-3xl font-bold text-gray-900 md:text-4xl">
                            Catálogo de Músicas
                        </h1>
                        <p className="text-gray-600">
                            {musicasFiltradas.length} de {musicas.length}{' '}
                            músicas
                        </p>
                    </div>
                    <button
                        onClick={() => setModalAberto(true)}
                        className="relative rounded-lg px-4 py-3 font-medium text-white shadow-lg transition-all hover:shadow-xl"
                        style={{ backgroundColor: '#C7AB65' }}
                        onMouseEnter={(e) =>
                            (e.currentTarget.style.backgroundColor = '#B89B55')
                        }
                        onMouseLeave={(e) =>
                            (e.currentTarget.style.backgroundColor = '#C7AB65')
                        }
                    >
                        <div className="flex items-center gap-2">
                            <Filter className="h-5 w-5" />
                            <span>Filtrar</span>
                        </div>
                        {temFiltrosAtivos && (
                            <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white">
                                !
                            </span>
                        )}
                    </button>
                </div>

                {/* Busca Rápida */}
                <div className="mb-4">
                    <div className="relative">
                        <Search className="absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 transform text-gray-400" />
                        <input
                            type="text"
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Buscar por número, título, letra ou autor..."
                            className="w-full rounded-lg border border-gray-300 bg-white py-3 pr-4 pl-10 shadow-sm transition-shadow focus:shadow-md"
                            style={{
                                borderColor: '#d1d5db',
                            }}
                            onFocus={(e) => {
                                e.currentTarget.style.borderColor = '#C7AB65';
                                e.currentTarget.style.outline =
                                    '2px solid #C7AB65';
                                e.currentTarget.style.outlineOffset = '2px';
                            }}
                            onBlur={(e) => {
                                e.currentTarget.style.borderColor = '#d1d5db';
                                e.currentTarget.style.outline = 'none';
                            }}
                        />
                    </div>
                </div>

                {/* Tags de Filtros Ativos */}
                {temFiltrosAtivos && (
                    <div className="mb-4 flex flex-wrap gap-2">
                        {temaSelecionado && (
                            <span
                                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium"
                                style={{
                                    backgroundColor: '#F5F0E8',
                                    color: '#8B7A45',
                                }}
                            >
                                Tema:{' '}
                                {
                                    temas.find(
                                        (t) =>
                                            t.id === parseInt(temaSelecionado),
                                    )?.nome
                                }
                                <button
                                    onClick={() => setTemaSelecionado('')}
                                    className="rounded-full"
                                    style={{ backgroundColor: 'transparent' }}
                                    onMouseEnter={(e) =>
                                        (e.currentTarget.style.backgroundColor =
                                            '#E5DFD0')
                                    }
                                    onMouseLeave={(e) =>
                                        (e.currentTarget.style.backgroundColor =
                                            'transparent')
                                    }
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        )}
                        {autorSelecionado && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-800">
                                Autor: {autorSelecionado}
                                <button
                                    onClick={() => setAutorSelecionado('')}
                                    className="rounded-full hover:bg-green-200"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        )}
                        {ordenacao !== 'numero' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-sm font-medium text-purple-800">
                                Ordenação:{' '}
                                {ordenacao === 'numero_desc'
                                    ? 'Nº Decrescente'
                                    : ordenacao === 'titulo'
                                      ? 'A-Z'
                                      : 'Z-A'}
                                <button
                                    onClick={() => setOrdenacao('numero')}
                                    className="rounded-full hover:bg-purple-200"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        )}
                        <button
                            onClick={limparFiltros}
                            className="text-sm text-gray-600 underline hover:text-gray-900"
                        >
                            Limpar todos
                        </button>
                    </div>
                )}

                {/* Paginação (abaixo do filtro) */}
                {musicasFiltradas.length > POR_PAGINA && (
                    <div className="mb-4">
                        <Paginacao
                            paginaAtual={paginaAtual}
                            totalPaginas={totalPaginas}
                            onMudar={mudarPagina}
                        />
                    </div>
                )}

                {/* Lista de Músicas */}
                <div className="space-y-3">
                    {musicasPagina.map((musica) => (
                        <Link
                            key={musica.id}
                            id={`musica-${musica.id}`}
                            href={`/musicas/${musica.id}`}
                            onClick={() =>
                                gravarStorage(CHAVE_ANCORA, musica.id)
                            }
                            className="block scroll-mt-24 rounded-lg bg-white p-4 shadow-sm transition-all hover:scale-[1.01] hover:shadow-md"
                        >
                            <div className="flex items-start gap-4">
                                <div
                                    className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg font-bold"
                                    style={{
                                        backgroundColor: '#F5F0E8',
                                        color: '#C7AB65',
                                    }}
                                >
                                    {musica.numero}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h3 className="mb-1 text-lg font-semibold text-gray-900">
                                        {musica.titulo}
                                    </h3>
                                    <div className="flex flex-wrap gap-3 text-sm text-gray-600">
                                        {musica.autor && (
                                            <span className="text-gray-500">
                                                {musica.autor}
                                            </span>
                                        )}
                                        {musica.tom && (
                                            <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">
                                                Tom: {musica.tom}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <Music2 className="h-5 w-5 flex-shrink-0 text-gray-400" />
                            </div>
                        </Link>
                    ))}
                </div>

                {/* Mensagem quando não há resultados */}
                {musicasFiltradas.length === 0 && (
                    <div className="py-12 text-center">
                        <Music2 className="mx-auto mb-4 h-16 w-16 text-gray-300" />
                        <p className="text-gray-600">
                            Nenhuma música encontrada com esses filtros.
                        </p>
                        <button
                            onClick={limparFiltros}
                            className="mt-4 underline transition-colors"
                            style={{ color: '#C7AB65' }}
                            onMouseEnter={(e) =>
                                (e.currentTarget.style.color = '#B89B55')
                            }
                            onMouseLeave={(e) =>
                                (e.currentTarget.style.color = '#C7AB65')
                            }
                        >
                            Limpar filtros
                        </button>
                    </div>
                )}

                {/* Paginação (final da página) */}
                {totalPaginas > 1 && (
                    <div className="mt-6">
                        <Paginacao
                            paginaAtual={paginaAtual}
                            totalPaginas={totalPaginas}
                            onMudar={mudarPagina}
                        />
                        <p className="mt-2 text-center text-sm text-gray-500">
                            Página {paginaAtual} de {totalPaginas}
                        </p>
                    </div>
                )}
            </div>

            {/* Modal de Filtros */}
            {modalAberto && (
                <div className="bg-opacity-50 fixed inset-0 z-50 flex items-center justify-center bg-black p-4">
                    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                        {/* Header do Modal */}
                        <div className="mb-6 flex items-center justify-between">
                            <h2 className="text-2xl font-bold text-gray-900">
                                Filtros
                            </h2>
                            <button
                                onClick={() => setModalAberto(false)}
                                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                            >
                                <X className="h-6 w-6" />
                            </button>
                        </div>

                        {/* Conteúdo do Modal */}
                        <div className="space-y-4">
                            {/* Filtro por Tema */}
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-gray-700">
                                    Tema Litúrgico
                                </label>
                                <Select
                                    value={temaSelecionado || '__all__'}
                                    onValueChange={(v) =>
                                        setTemaSelecionado(
                                            v === '__all__' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Todos os temas" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__all__">
                                            Todos os temas
                                        </SelectItem>
                                        {temas.map((tema) => (
                                            <SelectItem
                                                key={tema.id}
                                                value={String(tema.id)}
                                            >
                                                {tema.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Filtro por Autor */}
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-gray-700">
                                    Autor/Compositor
                                </label>
                                <Select
                                    value={autorSelecionado || '__all__'}
                                    onValueChange={(v) =>
                                        setAutorSelecionado(
                                            v === '__all__' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Todos os autores" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__all__">
                                            Todos os autores
                                        </SelectItem>
                                        {autores.map((autor, index) => (
                                            <SelectItem
                                                key={index}
                                                value={autor}
                                            >
                                                {autor}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Ordenação */}
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-gray-700">
                                    Ordenar por
                                </label>
                                <Select
                                    value={ordenacao}
                                    onValueChange={setOrdenacao}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="numero">
                                            Número Crescente
                                        </SelectItem>
                                        <SelectItem value="numero_desc">
                                            Número Decrescente
                                        </SelectItem>
                                        <SelectItem value="titulo">
                                            Título (A-Z)
                                        </SelectItem>
                                        <SelectItem value="titulo_desc">
                                            Título (Z-A)
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Botões do Modal */}
                        <div className="mt-6 flex gap-3">
                            <button
                                onClick={limparFiltros}
                                className="flex-1 rounded-lg border-2 border-gray-300 bg-white px-4 py-3 font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                            >
                                Limpar
                            </button>
                            <button
                                onClick={() => setModalAberto(false)}
                                className="flex-1 rounded-lg px-4 py-3 font-semibold text-white shadow-lg transition-all hover:shadow-xl"
                                style={{ backgroundColor: '#C7AB65' }}
                                onMouseEnter={(e) =>
                                    (e.currentTarget.style.backgroundColor =
                                        '#B89B55')
                                }
                                onMouseLeave={(e) =>
                                    (e.currentTarget.style.backgroundColor =
                                        '#C7AB65')
                                }
                            >
                                Aplicar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';

export interface NumerosDisponiveis {
    faltantes: number[];
    proximo: number;
}

interface Props {
    value: string;
    onChange: (value: string) => void;
    numerosDisponiveis: NumerosDisponiveis;
    error?: string;
    className?: string;
}

/**
 * Valor inicial do campo: vazio quando há números faltantes (o usuário
 * escolhe no select), senão o número seguinte ao da última música.
 */
export function numeroInicial({ faltantes, proximo }: NumerosDisponiveis) {
    return faltantes.length > 0 ? '' : String(proximo);
}

export default function NumeroMusicaField({
    value,
    onChange,
    numerosDisponiveis,
    error,
    className,
}: Props) {
    const { faltantes } = numerosDisponiveis;

    return (
        <div className="space-y-2">
            <Label htmlFor="numero">
                Número <span className="text-destructive">*</span>
            </Label>
            {faltantes.length > 0 ? (
                // Select nativo: com centenas de opções o Select do Radix
                // demora para abrir, pois monta um componente por item.
                <div className={cn('relative', className)}>
                    <select
                        id="numero"
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className={cn(
                            'flex h-9 w-full appearance-none rounded-md border border-input bg-transparent py-1 pr-8 pl-3 text-base shadow-xs transition-[color,box-shadow] outline-none md:text-sm',
                            'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
                            value === '' && 'text-muted-foreground',
                        )}
                        autoFocus
                    >
                        <option value="" disabled className="bg-background">
                            Selecione
                        </option>
                        {faltantes.map((n) => (
                            <option
                                key={n}
                                value={n}
                                className="bg-background text-foreground"
                            >
                                {n}
                            </option>
                        ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
            ) : (
                <Input
                    id="numero"
                    type="number"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className={className}
                    autoFocus
                />
            )}
            {faltantes.length > 0 && (
                <p className="text-xs text-muted-foreground">
                    {faltantes.length === 1
                        ? '1 número livre'
                        : `${faltantes.length} números livres`}
                </p>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
    );
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Facades\DB;

class Musica extends Model
{
    use HasFactory;

    protected $fillable = [
        'numero',
        'titulo',
        'letra',
        'autor',
        'tom',
        'tags',
        'ativo',
    ];

    protected $casts = [
        'ativo' => 'boolean',
    ];

    public function temas(): BelongsToMany
    {
        return $this->belongsToMany(Tema::class, 'musica_tema')->withTimestamps();
    }

    public function audioInfo(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(AudioInfo::class);
    }

    public function listas(): BelongsToMany
    {
        return $this->belongsToMany(Lista::class, 'lista_musicas')
            ->withPivot('ordem', 'observacao')
            ->withTimestamps()
            ->orderBy('ordem');
    }

    // Scope para busca. Ignora acentuação (COLLATE utf8mb4_general_ci no MySQL)
    // e pontuação: a busca é quebrada em palavras (separadas por espaços ou
    // pontuação) e cada palavra precisa aparecer em algum dos campos. Assim
    // "Senhor que vieste salvar" encontra "Senhor, que vieste salvar...".
    public function scopeSearch($query, $search)
    {
        $isMySQL = DB::connection()->getDriverName() === 'mysql';

        // Quebra a busca em palavras, descartando pontuação e espaços extras.
        $palavras = preg_split('/[^\p{L}\p{N}]+/u', (string) $search, -1, PREG_SPLIT_NO_EMPTY);

        if (empty($palavras)) {
            return $query;
        }

        return $query->where(function ($q) use ($palavras, $isMySQL) {
            foreach ($palavras as $palavra) {
                $term = "%{$palavra}%";
                $q->where(function ($sub) use ($term, $isMySQL) {
                    if ($isMySQL) {
                        $sub->whereRaw('numero LIKE ?', [$term])
                            ->orWhereRaw('titulo COLLATE utf8mb4_general_ci LIKE ?', [$term])
                            ->orWhereRaw('autor COLLATE utf8mb4_general_ci LIKE ?', [$term])
                            ->orWhereRaw('letra COLLATE utf8mb4_general_ci LIKE ?', [$term]);
                    } else {
                        $sub->where('numero', 'like', $term)
                            ->orWhere('titulo', 'like', $term)
                            ->orWhere('autor', 'like', $term)
                            ->orWhere('letra', 'like', $term);
                    }
                });
            }
        });
    }

    /**
     * Números livres entre a primeira e a última música cadastrada, e o
     * próximo número após a última.
     *
     * @return array{faltantes: int[], proximo: int}
     */
    public static function numerosDisponiveis(): array
    {
        $numeros = static::orderBy('numero')->pluck('numero')->map(fn ($n) => (int) $n)->all();

        if (empty($numeros)) {
            return ['faltantes' => [], 'proximo' => 1];
        }

        $primeiro   = $numeros[0];
        $ultimo     = $numeros[count($numeros) - 1];
        $existentes = array_flip($numeros);
        $faltantes  = [];

        for ($n = $primeiro; $n <= $ultimo; $n++) {
            if (!isset($existentes[$n])) {
                $faltantes[] = $n;
            }
        }

        return ['faltantes' => $faltantes, 'proximo' => $ultimo + 1];
    }

    // Ordena resultados de busca por relevância: número exato, depois músicas
    // com todas as palavras no título, depois no autor, e por fim o resto
    // (palavras encontradas na letra). Usar junto com scopeSearch.
    public function scopeOrderByRelevancia($query, $search)
    {
        $palavras = preg_split('/[^\p{L}\p{N}]+/u', (string) $search, -1, PREG_SPLIT_NO_EMPTY);

        if (empty($palavras)) {
            return $query;
        }

        $isMySQL = DB::connection()->getDriverName() === 'mysql';

        $todasEm = function (string $coluna) use ($palavras, $isMySQL): string {
            $expr = $isMySQL ? "{$coluna} COLLATE utf8mb4_general_ci" : $coluna;

            return implode(' AND ', array_fill(0, count($palavras), "{$expr} LIKE ?"));
        };

        $termos = array_map(fn ($p) => "%{$p}%", $palavras);
        $numero = ctype_digit(trim((string) $search)) ? (int) trim((string) $search) : -1;

        return $query->orderByRaw(
            "CASE WHEN numero = ? THEN 0 WHEN ({$todasEm('titulo')}) THEN 1 WHEN ({$todasEm('autor')}) THEN 2 ELSE 3 END",
            [$numero, ...$termos, ...$termos],
        );
    }

    // Scope para filtrar por tema
    public function scopeByTema($query, $temaId)
    {
        return $query->whereHas('temas', fn ($q) => $q->where('temas.id', $temaId));
    }
}

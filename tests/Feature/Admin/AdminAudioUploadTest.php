<?php

use App\Models\{Musica, User};
use Illuminate\Http\UploadedFile;

beforeEach(function () {
    $this->admin  = User::factory()->create(['is_admin' => true]);
    $this->musica = Musica::factory()->create(['numero' => 987654]);
    $this->path   = public_path('audio/987654.mp3');
});

afterEach(function () {
    if (file_exists($this->path)) {
        unlink($this->path);
    }
});

// Cabeçalho ID3 + alguns frames MPEG: o suficiente para ser detectado como audio/mpeg.
function fakeMp3(string $name = 'musica.mp3'): UploadedFile
{
    $frame = "\xFF\xFB\x90\x00" . str_repeat("\x00", 413);

    return UploadedFile::fake()->createWithContent($name, "ID3\x03\x00\x00\x00\x00\x00\x00" . str_repeat($frame, 5));
}

it('anexa um mp3 e salva com o número da música', function () {
    $this->actingAs($this->admin)
        ->post(route('admin.audio.upload', $this->musica), ['audio' => fakeMp3()])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    expect(file_exists($this->path))->toBeTrue();
});

it('substitui o áudio existente', function () {
    file_put_contents($this->path, 'antigo');

    $this->actingAs($this->admin)
        ->post(route('admin.audio.upload', $this->musica), ['audio' => fakeMp3()])
        ->assertSessionHasNoErrors();

    expect(file_get_contents($this->path))->not->toBe('antigo');
});

it('rejeita arquivo que não é mp3', function () {
    $this->actingAs($this->admin)
        ->post(route('admin.audio.upload', $this->musica), [
            'audio' => UploadedFile::fake()->createWithContent('letra.txt', 'só texto'),
        ])
        ->assertSessionHasErrors('audio');

    expect(file_exists($this->path))->toBeFalse();
});

it('bloqueia upload de não-admin', function () {
    $user = User::factory()->create(['is_admin' => false]);

    $this->actingAs($user)
        ->post(route('admin.audio.upload', $this->musica), ['audio' => fakeMp3()])
        ->assertRedirect('/');

    expect(file_exists($this->path))->toBeFalse();
});

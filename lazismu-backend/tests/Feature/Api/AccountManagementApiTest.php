<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Services\Account\AccountService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Tests\Support\CreatesAssessmentSchema;
use Tests\TestCase;

/**
 * Kelola Akun: identitas dari employees, satu karyawan satu akun (dijamin database),
 * password sementara sekali tampil, akun nonaktif tidak dapat memakai token lama,
 * dan audit tanpa password. SQLite in-memory; tidak menyentuh database nyata.
 */
class AccountManagementApiTest extends TestCase
{
    use CreatesAssessmentSchema;

    private const KNOWN_PASSWORD = 'Sandi-Lama-123!';

    /** @var array<string, int> */
    private array $roleIds = [];

    private int $divisionId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->createAssessmentSchema();

        Schema::connection('sqlite')->create('personal_access_tokens', function (Blueprint $table): void {
            $table->id();
            $table->morphs('tokenable');
            $table->text('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });

        foreach (['sda' => 'SDA / Penilai', 'kadiv' => 'Kepala Divisi', 'manager' => 'Manager Eksekutif'] as $name => $display) {
            $this->roleIds[$name] = (int) DB::table('roles')->insertGetId(['name' => $name, 'display_name' => $display]);
        }

        $this->divisionId = $this->createDivision();
    }

    public function test_sda_creates_account_from_employee_identity_without_touching_employee_data(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $employee = $this->makeEmployee('EMP-001', 'Siti Aminah', 'siti@lazismu.test');
        $employeeBefore = (array) DB::table('employees')->where('id', $employee)->first();

        $response = $this->actingAs($sda, 'sanctum')
            ->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'kadiv'])
            ->assertCreated()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.username', 'EMP-001')
            ->assertJsonPath('data.name', 'Siti Aminah')
            ->assertJsonPath('data.role.name', 'kadiv')
            ->assertJsonPath('data.employee.employee_code', 'EMP-001')
            ->assertJsonPath('data.must_change_password', true)
            ->assertJsonPath('email_copied', true);

        $password = $response->json('temporary_password');
        $this->assertGreaterThanOrEqual(12, strlen($password));
        $this->assertMatchesRegularExpression('/[A-Z]/', $password);
        $this->assertMatchesRegularExpression('/[a-z]/', $password);
        $this->assertMatchesRegularExpression('/[0-9]/', $password);

        $row = DB::table('users')->where('employee_id', $employee)->first();
        $this->assertNotNull($row);
        $this->assertSame('EMP-001', $row->username);
        $this->assertSame($this->divisionId, (int) $row->division_id, 'Kadiv mengikuti divisi karyawan.');
        $this->assertSame(1, (int) $row->is_active);
        $this->assertSame(1, (int) $row->must_change_password);
        $this->assertNotSame($password, $row->password, 'Password tidak boleh tersimpan polos.');
        $this->assertTrue(Hash::check($password, $row->password));

        // Data identitas pegawai tidak berubah oleh pembuatan akun maupun perubahan peran.
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$row->id.'/role', ['role' => 'manager'])->assertOk();
        $this->assertEquals($employeeBefore, (array) DB::table('employees')->where('id', $employee)->first());
    }

    public function test_database_itself_guarantees_one_account_per_employee(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $employee = $this->makeEmployee('EMP-002', 'Budi');

        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'manager'])->assertCreated();
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'kadiv'])
            ->assertStatus(409)
            ->assertJsonFragment(['message' => 'Karyawan ini sudah memiliki akun (EMP-002). Satu karyawan hanya boleh memiliki satu akun.']);

        // Tanpa lewat aplikasi pun, database menolak akun kedua untuk karyawan yang sama...
        try {
            DB::table('users')->insert($this->rawUser('akun-ganda', $employee));
            $this->fail('Batas UNIQUE employee_id seharusnya menolak akun ganda.');
        } catch (QueryException $exception) {
            $this->assertSame('23000', (string) $exception->getCode());
        }

        // ...sedangkan beberapa akun lama yang belum tertaut (NULL) tetap diperbolehkan.
        DB::table('users')->insert($this->rawUser('lama-1', null));
        DB::table('users')->insert($this->rawUser('lama-2', null));
        $this->assertSame(2, DB::table('users')->whereNull('employee_id')->where('username', 'like', 'lama-%')->count());
        $this->assertSame(1, DB::table('users')->where('employee_id', $employee)->count());
    }

    public function test_only_sda_can_manage_accounts(): void
    {
        $employee = $this->makeEmployee('EMP-003', 'Citra');
        $target = $this->makeUser('manager', 'target');

        $this->getJson('/api/accounts')->assertUnauthorized();

        foreach (['kadiv', 'manager'] as $role) {
            $actor = $this->makeUser($role, 'aktor-'.$role);
            $this->actingAs($actor, 'sanctum');

            $this->getJson('/api/accounts')->assertForbidden();
            $this->getJson('/api/accounts/employees')->assertForbidden();
            $this->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'sda'])->assertForbidden();
            $this->patchJson('/api/accounts/'.$target->id.'/role', ['role' => 'sda'])->assertForbidden();
            $this->postJson('/api/accounts/'.$target->id.'/reset-access')->assertForbidden();
            $this->postJson('/api/accounts/'.$target->id.'/deactivate')->assertForbidden();
            $this->postJson('/api/accounts/'.$target->id.'/activate')->assertForbidden();
            $this->postJson('/api/accounts/'.$target->id.'/link', ['employee_id' => $employee])->assertForbidden();
        }

        $this->assertSame(0, DB::table('users')->whereNotNull('employee_id')->count());
        $this->assertSame('manager', $this->roleNameOf($target->id));
    }

    public function test_only_the_three_existing_roles_are_accepted(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $employee = $this->makeEmployee('EMP-004', 'Dewi');

        foreach (['admin', 'peserta', 'kandidat', ''] as $role) {
            $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $employee, 'role' => $role])->assertStatus(422);
        }

        $this->assertSame(0, DB::table('users')->where('employee_id', $employee)->count());
        $this->assertSame(3, DB::table('roles')->count(), 'Tidak ada role baru yang dibuat.');
    }

    public function test_employee_search_by_code_or_name_shows_existing_account_without_private_data(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $withAccount = $this->makeEmployee('EMP-100', 'Ahmad Fauzi', 'ahmad@lazismu.test');
        $this->makeEmployee('EMP-200', 'Rina Marlina');
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $withAccount, 'role' => 'manager'])->assertCreated();

        $byCode = $this->actingAs($sda, 'sanctum')->getJson('/api/accounts/employees?search=EMP-100')->assertOk();
        $this->assertCount(1, $byCode->json('data'));
        $this->assertSame('EMP-100', $byCode->json('data.0.employee_code'));
        $this->assertSame('EMP-100', $byCode->json('data.0.account.username'));
        $this->assertSame('Manager Eksekutif', $byCode->json('data.0.account.role'));
        $this->assertArrayNotHasKey('phone', $byCode->json('data.0'));
        $this->assertArrayNotHasKey('email', $byCode->json('data.0'));

        $byName = $this->actingAs($sda, 'sanctum')->getJson('/api/accounts/employees?search=rina')->assertOk();
        $this->assertSame(['EMP-200'], array_column($byName->json('data'), 'employee_code'));
        $this->assertNull($byName->json('data.0.account'));

        // Karakter wildcard dicari apa adanya.
        $this->assertCount(0, $this->actingAs($sda, 'sanctum')->getJson('/api/accounts/employees?search=%25')->json('data'));
    }

    public function test_new_account_must_change_temporary_password_before_using_anything_else(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $employee = $this->makeEmployee('EMP-005', 'Eko Prasetyo');
        $temporary = $this->actingAs($sda, 'sanctum')
            ->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'manager'])
            ->assertCreated()->json('temporary_password');
        $this->app['auth']->forgetGuards();

        $login = $this->postJson('/api/login', ['login' => 'EMP-005', 'password' => $temporary])
            ->assertOk()
            ->assertJsonPath('user.must_change_password', true);
        $token = $login->json('token');
        $this->assertNotNull(DB::table('users')->where('username', 'EMP-005')->value('last_login_at'));

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/me')->assertOk()->assertJsonPath('user.must_change_password', true);
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/employees')->assertForbidden()->assertJsonPath('code', 'PASSWORD_CHANGE_REQUIRED');
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertForbidden()->assertJsonPath('code', 'PASSWORD_CHANGE_REQUIRED');

        // Validasi ganti password.
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->postJson('/api/change-password', ['current_password' => 'salah', 'password' => 'Baru-Sekali-456!', 'password_confirmation' => 'Baru-Sekali-456!'])
            ->assertStatus(422)->assertJsonValidationErrors('current_password');
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->postJson('/api/change-password', ['current_password' => $temporary, 'password' => $temporary, 'password_confirmation' => $temporary])
            ->assertStatus(422)->assertJsonValidationErrors('password');
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->postJson('/api/change-password', ['current_password' => $temporary, 'password' => 'pendek', 'password_confirmation' => 'pendek'])
            ->assertStatus(422)->assertJsonValidationErrors('password');
        $this->assertSame(1, (int) DB::table('users')->where('username', 'EMP-005')->value('must_change_password'));

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->postJson('/api/change-password', ['current_password' => $temporary, 'password' => 'Baru-Sekali-456!', 'password_confirmation' => 'Baru-Sekali-456!'])
            ->assertOk();

        $this->assertSame(0, (int) DB::table('users')->where('username', 'EMP-005')->value('must_change_password'));
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertOk();
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login', ['login' => 'EMP-005', 'password' => $temporary])->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login', ['login' => 'EMP-005', 'password' => 'Baru-Sekali-456!'])->assertOk()->assertJsonPath('user.must_change_password', false);
    }

    public function test_deactivated_account_cannot_use_old_token_or_login_but_history_stays(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $manager = $this->makeUser('manager', 'manajer-1');
        $employee = $this->makeEmployee('EMP-006', 'Farah');
        $assessmentId = $this->makeAssessment($employee, (int) $sda->id);

        $token = $this->postJson('/api/login', ['login' => 'manajer-1', 'password' => self::KNOWN_PASSWORD])->assertOk()->json('token');
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertOk();
        $this->assertSame(1, DB::table('personal_access_tokens')->where('tokenable_id', $manager->id)->count());

        $this->app['auth']->forgetGuards();
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$manager->id.'/deactivate')
            ->assertOk()->assertJsonPath('data.is_active', false);

        $this->assertSame(0, DB::table('personal_access_tokens')->where('tokenable_id', $manager->id)->count(), 'Token lama dicabut.');
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login', ['login' => 'manajer-1', 'password' => self::KNOWN_PASSWORD])->assertStatus(403);

        // Riwayat tetap ada; akun hanya nonaktif, tidak dihapus.
        $this->assertSame(1, DB::table('users')->where('id', $manager->id)->count());
        $this->assertSame(1, DB::table('assessments')->where('id', $assessmentId)->count());

        // Aktif kembali: token lama tetap tidak hidup lagi, login baru berhasil.
        $this->app['auth']->forgetGuards();
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$manager->id.'/activate')->assertOk()->assertJsonPath('data.is_active', true);
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login', ['login' => 'manajer-1', 'password' => self::KNOWN_PASSWORD])->assertOk();
    }

    public function test_reset_access_issues_new_one_time_password_and_revokes_old_credentials(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $kadiv = $this->makeUser('kadiv', 'kadiv-1');
        $token = $this->postJson('/api/login', ['login' => 'kadiv-1', 'password' => self::KNOWN_PASSWORD])->assertOk()->json('token');
        $this->app['auth']->forgetGuards();

        $response = $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$kadiv->id.'/reset-access')
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.must_change_password', true);
        $temporary = $response->json('temporary_password');

        $this->assertSame(0, DB::table('personal_access_tokens')->where('tokenable_id', $kadiv->id)->count());
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login', ['login' => 'kadiv-1', 'password' => self::KNOWN_PASSWORD])->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login', ['login' => 'kadiv-1', 'password' => $temporary])->assertOk()->assertJsonPath('user.must_change_password', true);

        // Reset akun sendiri ditolak (pakai menu ganti password).
        $this->app['auth']->forgetGuards();
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$sda->id.'/reset-access')->assertStatus(409);
    }

    public function test_role_change_rules_and_token_revocation(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $otherSda = $this->makeUser('sda', 'sda-dua');
        $manager = $this->makeUser('manager', 'manajer-1');
        $token = $this->postJson('/api/login', ['login' => 'manajer-1', 'password' => self::KNOWN_PASSWORD])->assertOk()->json('token');
        $this->app['auth']->forgetGuards();

        // Tidak boleh mengubah peran sendiri.
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$sda->id.'/role', ['role' => 'manager'])->assertStatus(409);
        $this->assertSame('sda', $this->roleNameOf($sda->id));

        // Peran sama ditolak; peran tidak dikenal ditolak.
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$manager->id.'/role', ['role' => 'manager'])->assertStatus(422);
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$manager->id.'/role', ['role' => 'root'])->assertStatus(422);

        // Kadiv tanpa divisi dan tanpa tautan karyawan ditolak.
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$manager->id.'/role', ['role' => 'kadiv'])
            ->assertStatus(422)->assertJsonValidationErrors('role');
        $this->assertSame('manager', $this->roleNameOf($manager->id));

        // Setelah ditautkan ke karyawan berdivisi, perubahan ke Kadiv berhasil, divisi mengikuti karyawan, token dicabut.
        $employee = $this->makeEmployee('EMP-007', 'Gita');
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$manager->id.'/link', ['employee_id' => $employee])->assertOk();
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$manager->id.'/role', ['role' => 'kadiv'])
            ->assertOk()->assertJsonPath('data.role.name', 'kadiv')->assertJsonPath('data.division.id', $this->divisionId);
        $this->assertSame(0, DB::table('personal_access_tokens')->where('tokenable_id', $manager->id)->count());
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/notifications')->assertStatus(401);

        // SDA lain boleh diubah SDA yang berwenang.
        $this->app['auth']->forgetGuards();
        $this->actingAs($sda, 'sanctum')->patchJson('/api/accounts/'.$otherSda->id.'/role', ['role' => 'manager'])->assertOk();
        $this->assertSame('manager', $this->roleNameOf($otherSda->id));
    }

    public function test_cannot_deactivate_or_demote_the_only_active_sda_by_a_stale_actor(): void
    {
        // Menirukan balapan: dua SDA saling menonaktifkan. Setelah yang pertama selesai,
        // yang kedua (kini tinggal satu-satunya SDA aktif) harus ditolak.
        $first = $this->makeUser('sda', 'sda-satu');
        $second = $this->makeUser('sda', 'sda-dua');

        $service = app(AccountService::class);
        $service->deactivate($first, $second);

        // $second kini nonaktif sehingga ditolak di pintu otorisasi; satu-satunya SDA aktif adalah $first.
        $this->expectException(AuthorizationException::class);
        $service->deactivate($second, $first);
    }

    public function test_link_legacy_account_changes_only_the_link_and_enforces_uniqueness(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $legacy = $this->makeUser('kadiv', 'kadiv-lama', email: 'lama@lazismu.test');
        $employee = $this->makeEmployee('EMP-008', 'Hana', 'hana@lazismu.test');
        $before = (array) DB::table('users')->where('id', $legacy->id)->first();

        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$legacy->id.'/link', ['employee_id' => $employee])
            ->assertOk()->assertJsonPath('data.employee.employee_code', 'EMP-008');

        $after = (array) DB::table('users')->where('id', $legacy->id)->first();
        $this->assertSame($employee, (int) $after['employee_id']);
        unset($before['employee_id'], $after['employee_id'], $before['updated_at'], $after['updated_at']);
        $this->assertEquals($before, $after, 'Nama, email, divisi, peran, password, dan status tidak berubah oleh penautan.');

        // Akun yang sudah tertaut, atau karyawan yang sudah punya akun, ditolak.
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$legacy->id.'/link', ['employee_id' => $this->makeEmployee('EMP-009', 'Indra')])->assertStatus(409);
        $another = $this->makeUser('manager', 'manajer-lama');
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$another->id.'/link', ['employee_id' => $employee])->assertStatus(409);
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts/'.$another->id.'/link', ['employee_id' => 999999])->assertStatus(422);
        $this->assertNull(DB::table('users')->where('id', $another->id)->value('employee_id'));

        // Tautan yang keliru dapat dilepas tanpa mengubah akun lain.
        $this->actingAs($sda, 'sanctum')->deleteJson('/api/accounts/'.$legacy->id.'/link')->assertOk()->assertJsonPath('data.employee', null);
        $this->assertSame('kadiv-lama', DB::table('users')->where('id', $legacy->id)->value('username'));
    }

    public function test_username_and_email_collisions_do_not_create_ambiguous_logins(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $this->makeUser('manager', 'EMP-010');
        $this->makeUser('manager', 'pemilik-email', email: 'dipakai@lazismu.test');

        // Kode karyawan yang sama dengan username akun lain ditolak.
        $clash = $this->makeEmployee('EMP-010', 'Joko');
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $clash, 'role' => 'manager'])->assertStatus(409);

        // Email karyawan yang sudah dipakai akun lain tidak disalin (users.email belum UNIQUE), akun tetap terbentuk.
        $employee = $this->makeEmployee('EMP-011', 'Kiki', 'DIPAKAI@lazismu.test');
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'manager'])
            ->assertCreated()->assertJsonPath('email_copied', false)->assertJsonPath('data.email', null);
    }

    public function test_listing_supports_search_and_filters(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $kadiv = $this->makeUser('kadiv', 'kadiv-1');
        $this->makeUser('manager', 'manajer-1', active: false);
        $employee = $this->makeEmployee('EMP-012', 'Lina');
        $this->actingAs($sda, 'sanctum')->postJson('/api/accounts', ['employee_id' => $employee, 'role' => 'manager'])->assertCreated();

        $usernames = fn (string $query): array => array_column(
            $this->actingAs($sda, 'sanctum')->getJson('/api/accounts?'.$query)->assertOk()->json('data'),
            'username',
        );

        $this->assertEqualsCanonicalizing(['sda-utama', 'kadiv-1', 'manajer-1', 'EMP-012'], $usernames(''));
        $this->assertSame(['kadiv-1'], $usernames('role=kadiv'));
        $this->assertSame(['manajer-1'], $usernames('status=inactive'));
        $this->assertSame(['EMP-012'], $usernames('linked=yes'));
        $this->assertSame(['EMP-012'], $usernames('search=Lina'));
        $this->assertSame(['EMP-012'], $usernames('search=EMP-012'));
        $this->assertEqualsCanonicalizing(['sda-utama', 'kadiv-1', 'manajer-1'], $usernames('linked=no'));
        $this->assertSame($kadiv->id, (int) DB::table('users')->where('username', 'kadiv-1')->value('id'));

        $payload = json_encode($this->actingAs($sda, 'sanctum')->getJson('/api/accounts')->json());
        $this->assertStringNotContainsString('"password"', $payload);
        $this->assertStringNotContainsString('$2y$', $payload);
    }

    public function test_every_account_action_is_audited_and_never_contains_passwords(): void
    {
        $sda = $this->makeUser('sda', 'sda-utama');
        $legacy = $this->makeUser('manager', 'manajer-lama');
        $created = $this->makeEmployee('EMP-013', 'Maya');
        $linked = $this->makeEmployee('EMP-014', 'Nina');

        $this->actingAs($sda, 'sanctum');
        $secrets = [];
        $new = $this->postJson('/api/accounts', ['employee_id' => $created, 'role' => 'kadiv'])->assertCreated();
        $secrets[] = $new->json('temporary_password');
        $newId = $new->json('data.id');
        $this->postJson('/api/accounts/'.$legacy->id.'/link', ['employee_id' => $linked])->assertOk();
        $this->patchJson('/api/accounts/'.$newId.'/role', ['role' => 'manager'])->assertOk();
        $secrets[] = $this->postJson('/api/accounts/'.$newId.'/reset-access')->assertOk()->json('temporary_password');
        $this->postJson('/api/accounts/'.$newId.'/deactivate')->assertOk();
        $this->postJson('/api/accounts/'.$newId.'/activate')->assertOk();
        $this->deleteJson('/api/accounts/'.$legacy->id.'/link')->assertOk();

        $actions = DB::table('audit_logs')->orderBy('id')->pluck('action')->all();
        $this->assertSame([
            'ACCOUNT_CREATE', 'ACCOUNT_LINK', 'ACCOUNT_ROLE_CHANGE', 'ACCOUNT_RESET_ACCESS',
            'ACCOUNT_DEACTIVATE', 'ACCOUNT_ACTIVATE', 'ACCOUNT_UNLINK',
        ], $actions);

        $rows = DB::table('audit_logs')->get();
        foreach ($rows as $row) {
            $this->assertSame((int) $sda->id, (int) $row->user_id);
            $this->assertSame('users', $row->table_name);
        }

        $everything = json_encode($rows->all());
        foreach ($secrets as $secret) {
            $this->assertStringNotContainsString($secret, $everything, 'Password sementara tidak boleh masuk audit.');
        }
        $this->assertStringNotContainsString('$2y$', $everything, 'Hash password tidak boleh masuk audit.');
        $this->assertStringNotContainsStringIgnoringCase('"password"', $everything);
    }

    public function test_changing_own_password_is_audited_without_the_password(): void
    {
        $manager = $this->makeUser('manager', 'manajer-1');
        $token = $this->postJson('/api/login', ['login' => 'manajer-1', 'password' => self::KNOWN_PASSWORD])->assertOk()->json('token');
        $this->app['auth']->forgetGuards();
        $other = $this->postJson('/api/login', ['login' => 'manajer-1', 'password' => self::KNOWN_PASSWORD])->assertOk()->json('token');
        $this->app['auth']->forgetGuards();

        $this->withToken($token)->postJson('/api/change-password', [
            'current_password' => self::KNOWN_PASSWORD,
            'password' => 'Ganti-Sendiri-789!',
            'password_confirmation' => 'Ganti-Sendiri-789!',
        ])->assertOk();

        $this->assertSame(1, DB::table('personal_access_tokens')->where('tokenable_id', $manager->id)->count(), 'Sesi lain dicabut, sesi ini dipertahankan.');
        $this->app['auth']->forgetGuards();
        $this->withToken($other)->getJson('/api/notifications')->assertStatus(401);

        $audit = json_encode(DB::table('audit_logs')->where('action', 'ACCOUNT_PASSWORD_CHANGE')->get()->all());
        $this->assertStringContainsString('ACCOUNT_PASSWORD_CHANGE', $audit);
        $this->assertStringNotContainsString('Ganti-Sendiri-789!', $audit);
        $this->assertStringNotContainsString(self::KNOWN_PASSWORD, $audit);
    }

    public function test_changing_own_password_keeps_the_cookie_session_alive(): void
    {
        config(['session.driver' => 'array', 'sanctum.stateful' => ['localhost']]);
        $user = $this->makeUser('manager', 'sesi.manager');
        $user->forceFill(['password' => 'Sementara-123!', 'must_change_password' => true])->save();
        $headers = ['Referer' => 'http://localhost', 'Origin' => 'http://localhost'];

        $login = $this->withHeaders($headers)->postJson('/api/login', ['login' => 'sesi.manager', 'password' => 'Sementara-123!']);
        $login->assertOk();
        $cookies = [];
        foreach ($login->headers->getCookies() as $cookie) {
            $cookies[$cookie->getName()] = $cookie->getValue();
        }
        $this->assertNotEmpty($cookies);
        $send = fn () => $this->withHeaders($headers)->withUnencryptedCookies([])->withCookies($cookies);

        $change = $send()->postJson('/api/change-password', [
            'current_password' => 'Sementara-123!',
            'password' => 'Baru-Sekali-456!',
            'password_confirmation' => 'Baru-Sekali-456!',
        ]);
        $change->assertOk();
        foreach ($change->headers->getCookies() as $cookie) {
            $cookies[$cookie->getName()] = $cookie->getValue();
        }

        $send()->getJson('/api/user')->assertOk()->assertJsonPath('user.must_change_password', false);
    }

    private function roleNameOf(int $userId): string
    {
        return (string) DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('users.id', $userId)->value('roles.name');
    }

    private function makeUser(string $role, string $username, ?string $email = null, bool $active = true): User
    {
        $id = DB::table('users')->insertGetId($this->rawUser($username, null) + []);
        DB::table('users')->where('id', $id)->update([
            'role_id' => $this->roleIds[$role],
            'email' => $email,
            'is_active' => $active,
            'division_id' => $role === 'kadiv' ? $this->divisionId : null,
        ]);

        return User::query()->findOrFail($id);
    }

    /**
     * @return array<string, mixed>
     */
    private function rawUser(string $username, ?int $employeeId): array
    {
        return [
            'role_id' => $this->roleIds['manager'],
            'username' => $username,
            'password' => Hash::make(self::KNOWN_PASSWORD),
            'name' => 'Pengguna '.$username,
            'email' => null,
            'division_id' => null,
            'employee_id' => $employeeId,
            'is_active' => true,
            'must_change_password' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ];
    }

    private function makeEmployee(string $code, string $name, ?string $email = null): int
    {
        return (int) DB::table('employees')->insertGetId([
            'employee_code' => $code,
            'name' => $name,
            'position' => 'Staf',
            'division_id' => $this->divisionId,
            'status' => 'Karyawan Tetap',
            'email' => $email,
            'phone' => '08123456789',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_missing_account_migration_gives_a_clear_message_instead_of_a_raw_sql_500(): void
    {
        $sda = $this->createActor('sda');
        Schema::connection('sqlite')->table('users', function (Blueprint $table): void {
            $table->dropUnique(['employee_id']);
            $table->dropColumn('employee_id');
        });

        foreach (['/api/accounts', '/api/accounts/employees?search=a'] as $url) {
            $this->actingAs($sda, 'sanctum')->getJson($url)
                ->assertStatus(409)
                ->assertJsonPath('message', fn (string $message): bool => str_contains($message, 'migrasi database')
                    && str_contains($message, 'users.employee_id'));
        }
    }

    private function makeAssessment(int $employeeId, int $createdBy): int
    {
        $typeId = (int) $this->createType()->id;

        return (int) DB::table('assessments')->insertGetId([
            'assessment_code' => 'ASM-'.uniqid(),
            'employee_id' => $employeeId,
            'assessment_type_id' => $typeId,
            'status' => 'DRAFT',
            'created_by' => $createdBy,
            'total_score' => 0,
            'average_score' => 0,
            'score_percentage' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}

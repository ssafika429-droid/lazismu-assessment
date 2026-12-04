<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class NotificationApiTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['database.default' => 'sqlite']);
        DB::setDefaultConnection('sqlite');
        DB::purge('sqlite');

        Schema::connection('sqlite')->create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('display_name');
        });

        Schema::connection('sqlite')->create('users', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('role_id')->nullable();
            $table->string('username');
            $table->string('password');
            $table->string('name');
            $table->string('email')->nullable();
            $table->unsignedBigInteger('division_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::connection('sqlite')->create('notifications', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('assessment_id')->nullable();
            $table->string('type');
            $table->string('title');
            $table->text('message');
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->nullable();
        });
    }

    public function test_notifications_require_authentication(): void
    {
        $this->getJson('/api/notifications')->assertUnauthorized();
    }

    public function test_authenticated_user_only_receives_their_own_notifications_without_mutation(): void
    {
        $owner = $this->createUser('owner');
        $otherUser = $this->createUser('other');

        $ownedNotificationId = DB::table('notifications')->insertGetId([
            'user_id' => $owner->id,
            'type' => 'review_needed',
            'title' => 'Notification for owner',
            'message' => 'Owner message',
            'is_read' => false,
            'created_at' => now(),
        ]);
        DB::table('notifications')->insert([
            'user_id' => $otherUser->id,
            'type' => 'review_needed',
            'title' => 'Notification for other user',
            'message' => 'Other message',
            'is_read' => false,
            'created_at' => now(),
        ]);

        $this->actingAs($owner, 'sanctum')
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownedNotificationId)
            ->assertJsonPath('data.0.title', 'Notification for owner')
            ->assertJsonPath('data.0.is_read', false);

        $this->assertDatabaseHas('notifications', [
            'id' => $ownedNotificationId,
            'is_read' => false,
            'read_at' => null,
        ]);
    }

    public function test_authenticated_user_receives_an_empty_list_when_they_have_no_notifications(): void
    {
        $this->actingAs($this->createUser('empty-user'), 'sanctum')
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertExactJson(['data' => []]);
    }

    public function test_user_can_mark_their_own_notification_as_read(): void
    {
        $owner = $this->createUser('notification-owner');
        $notificationId = DB::table('notifications')->insertGetId([
            'user_id' => $owner->id,
            'type' => 'review_needed',
            'title' => 'Review required',
            'message' => 'A review is waiting.',
            'is_read' => false,
            'created_at' => now(),
        ]);

        $this->actingAs($owner, 'sanctum')
            ->patchJson('/api/notifications/'.$notificationId.'/read')
            ->assertOk()
            ->assertJsonPath('message', 'Notifikasi berhasil ditandai dibaca.')
            ->assertJsonPath('data.is_read', true);

        $this->assertDatabaseHas('notifications', [
            'id' => $notificationId,
            'user_id' => $owner->id,
            'is_read' => true,
        ]);
        $readAt = DB::table('notifications')->where('id', $notificationId)->value('read_at');
        $this->assertNotNull($readAt);

        $this->actingAs($owner, 'sanctum')
            ->patchJson('/api/notifications/'.$notificationId.'/read')
            ->assertOk();

        $this->assertSame(
            $readAt,
            DB::table('notifications')->where('id', $notificationId)->value('read_at'),
        );
    }

    public function test_user_cannot_mark_another_users_notification_as_read(): void
    {
        $owner = $this->createUser('notification-owner');
        $otherUser = $this->createUser('notification-other');
        $notificationId = DB::table('notifications')->insertGetId([
            'user_id' => $otherUser->id,
            'type' => 'review_needed',
            'title' => 'Private notification',
            'message' => 'Only its owner may update this.',
            'is_read' => false,
            'created_at' => now(),
        ]);

        $this->actingAs($owner, 'sanctum')
            ->patchJson('/api/notifications/'.$notificationId.'/read')
            ->assertNotFound();

        $this->assertDatabaseHas('notifications', [
            'id' => $notificationId,
            'user_id' => $otherUser->id,
            'is_read' => false,
            'read_at' => null,
        ]);
    }

    private function createUser(string $username): User
    {
        return User::query()->forceCreate([
            'role_id' => null,
            'username' => $username,
            'password' => 'test-password',
            'name' => $username,
            'email' => $username.'@example.test',
            'is_active' => true,
        ]);
    }
}

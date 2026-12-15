<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AssessmentAttendanceController;
use App\Http\Controllers\Api\AssessmentConclusionController;
use App\Http\Controllers\Api\AssessmentController;
use App\Http\Controllers\Api\AssessmentFileController;
use App\Http\Controllers\Api\AssessmentInterviewController;
use App\Http\Controllers\Api\AssessmentParticipantController;
use App\Http\Controllers\Api\AssessmentPromotionController;
use App\Http\Controllers\Api\AssessmentScoreController;
use App\Http\Controllers\Api\AssessmentTestController;
use App\Http\Controllers\Api\AssessmentTypeController;
use App\Http\Controllers\Api\AssessmentWorkflowController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ChangePasswordController;
use App\Http\Controllers\Api\DivisionController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\ForgotPasswordController;
use App\Http\Controllers\Api\IndicatorController;
use App\Http\Controllers\Api\ManagerDashboardController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\QuestionBankConfigurationController;
use App\Http\Controllers\Api\QuestionBankConfigurationItemController;
use App\Http\Controllers\Api\QuestionBankQuestionController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ResetPasswordController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/forgot-password', ForgotPasswordController::class)->middleware('throttle:3,1');
Route::post('/reset-password', ResetPasswordController::class)->middleware('throttle:5,1');

Route::middleware(['auth:sanctum', 'password.changed'])->group(function (): void {
    Route::get('/me', [AuthController::class, 'me'])->middleware('active');
    Route::get('/user', [AuthController::class, 'me'])->middleware('active');
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/change-password', ChangePasswordController::class)->middleware(['active', 'throttle:5,1']);

    Route::prefix('accounts')->middleware(['active', 'role:sda'])->group(function (): void {
        Route::get('/', [AccountController::class, 'index']);
        Route::get('/employees', [AccountController::class, 'employees']);
        Route::post('/', [AccountController::class, 'store'])->middleware('throttle:30,1');
        Route::post('/{user}/link', [AccountController::class, 'link'])->middleware('throttle:30,1');
        Route::delete('/{user}/link', [AccountController::class, 'unlink'])->middleware('throttle:30,1');
        Route::patch('/{user}/role', [AccountController::class, 'updateRole'])->middleware('throttle:30,1');
        Route::post('/{user}/reset-access', [AccountController::class, 'resetAccess'])->middleware('throttle:30,1');
        Route::post('/{user}/deactivate', [AccountController::class, 'deactivate'])->middleware('throttle:30,1');
        Route::post('/{user}/activate', [AccountController::class, 'activate'])->middleware('throttle:30,1');
    });
    Route::get('/notifications', [NotificationController::class, 'index'])->middleware('active');
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markAsRead'])
        ->middleware('active');
    Route::get('/assessment-types', [AssessmentTypeController::class, 'index'])
        ->middleware(['active', 'role:sda']);
    Route::get('/assessment-participants', [AssessmentParticipantController::class, 'index'])
        ->middleware(['active', 'role:sda']);
    Route::get('/divisions', [DivisionController::class, 'index'])
        ->middleware(['active', 'role:sda,kadiv,manager']);
    Route::get('/reports', [ReportController::class, 'index'])
        ->middleware(['active', 'role:sda,kadiv,manager']);
    Route::get('/manager/dashboard-summary', [ManagerDashboardController::class, 'summary'])
        ->middleware(['active', 'role:manager']);

    Route::prefix('indicators')->middleware(['active', 'role:sda'])->group(function (): void {
        Route::get('/', [IndicatorController::class, 'index']);
        Route::post('/', [IndicatorController::class, 'store']);
        Route::put('/{indicator}', [IndicatorController::class, 'update']);
        Route::delete('/{indicator}', [IndicatorController::class, 'destroy']);
    });

    Route::prefix('question-bank/questions')->middleware(['active', 'role:sda'])->group(function (): void {
        Route::get('/', [QuestionBankQuestionController::class, 'index']);
        Route::post('/', [QuestionBankQuestionController::class, 'store']);
        Route::get('/{question}/versions', [QuestionBankQuestionController::class, 'versions']);
        Route::post('/{question}/versions', [QuestionBankQuestionController::class, 'storeVersion']);
        Route::post('/{question}/archive', [QuestionBankQuestionController::class, 'archive']);
        Route::post('/{question}/restore', [QuestionBankQuestionController::class, 'restore']);
        Route::delete('/{question}', [QuestionBankQuestionController::class, 'destroy']);
        Route::get('/{question}', [QuestionBankQuestionController::class, 'show']);
    });

    Route::prefix('question-bank/configurations')->middleware(['active', 'role:sda'])->group(function (): void {
        Route::get('/published', [QuestionBankConfigurationController::class, 'published']);
        Route::get('/', [QuestionBankConfigurationController::class, 'index']);
        Route::post('/', [QuestionBankConfigurationController::class, 'store']);
        Route::put('/{configuration}/items/order', [QuestionBankConfigurationItemController::class, 'reorder']);
        Route::post('/{configuration}/publish', [QuestionBankConfigurationController::class, 'publish']);
        Route::post('/{configuration}/activate', [QuestionBankConfigurationController::class, 'activate']);
        Route::get('/{configuration}', [QuestionBankConfigurationController::class, 'show']);
        Route::post('/{configuration}/items', [QuestionBankConfigurationItemController::class, 'store']);
        Route::patch('/{configuration}/items/{item}', [QuestionBankConfigurationItemController::class, 'update']);
        Route::delete('/{configuration}/items/{item}', [QuestionBankConfigurationItemController::class, 'destroy']);
    });

    // Rute probe peran: hanya untuk lokal/testing, tidak didaftarkan di production.
    if (! app()->environment('production')) {
        Route::prefix('test')->group(function (): void {
            Route::get('/sda', fn () => response()->json(['message' => 'Akses SDA berhasil.']))
                ->middleware('role:sda');
            Route::get('/kadiv', fn () => response()->json(['message' => 'Akses Kadiv berhasil.']))
                ->middleware('role:kadiv');
            Route::get('/manager', fn () => response()->json(['message' => 'Akses Manager berhasil.']))
                ->middleware('role:manager');
        });
    }

    Route::prefix('employees')->middleware('active')->group(function (): void {
        Route::get('/', [EmployeeController::class, 'index'])->middleware('role:sda,kadiv,manager');
        Route::get('/count', [EmployeeController::class, 'count'])->middleware('role:sda');
        Route::get('/options', [EmployeeController::class, 'options'])->middleware('role:sda');
        Route::get('/{employee}', [EmployeeController::class, 'show'])->middleware('role:sda,kadiv,manager');

        Route::middleware('role:sda')->group(function (): void {
            Route::post('/', [EmployeeController::class, 'store']);
            Route::put('/{employee}', [EmployeeController::class, 'update']);
            Route::patch('/{employee}', [EmployeeController::class, 'update']);
            Route::delete('/{employee}', [EmployeeController::class, 'destroy']);
        });
    });

    Route::prefix('assessments')->middleware('active')->group(function (): void {
        Route::get('/', [AssessmentController::class, 'index'])->middleware('role:sda,kadiv,manager');
        Route::get('/summary', [AssessmentController::class, 'summary'])->middleware('role:sda,kadiv,manager');
        Route::get('/{assessment}', [AssessmentController::class, 'show'])->middleware('role:sda,kadiv,manager');
        Route::get('/{assessment}/questionnaire', [AssessmentController::class, 'questionnaire'])
            ->middleware('role:sda,kadiv,manager');
        Route::patch('/{assessment}/question-answers', [AssessmentController::class, 'updateQuestionAnswers'])
            ->middleware('role:sda');
        Route::post('/', [AssessmentController::class, 'store'])->middleware('role:sda');
        Route::delete('/{assessment}', [AssessmentController::class, 'destroy'])->middleware('role:sda');

        Route::get('/{assessment}/scores', [AssessmentScoreController::class, 'index'])
            ->middleware('role:sda,kadiv,manager');
        Route::post('/{assessment}/scores', [AssessmentScoreController::class, 'store'])
            ->middleware('role:sda');
        Route::patch('/{assessment}/scores/{score}', [AssessmentScoreController::class, 'update'])
            ->middleware('role:sda');

        Route::get('/{assessment}/promotion', [AssessmentPromotionController::class, 'show'])
            ->middleware('role:sda,kadiv,manager');
        Route::put('/{assessment}/promotion', [AssessmentPromotionController::class, 'update'])
            ->middleware('role:sda');
        Route::get('/{assessment}/attendance', [AssessmentAttendanceController::class, 'show'])
            ->middleware('role:sda,kadiv,manager');
        Route::put('/{assessment}/attendance', [AssessmentAttendanceController::class, 'update'])
            ->middleware('role:sda');
        Route::patch('/{assessment}/attendance', [AssessmentAttendanceController::class, 'update'])
            ->middleware('role:sda');

        Route::get('/{assessment}/interview', [AssessmentInterviewController::class, 'show'])
            ->middleware('role:sda,kadiv,manager');
        Route::put('/{assessment}/interview', [AssessmentInterviewController::class, 'update'])
            ->middleware('role:sda');
        Route::patch('/{assessment}/interview', [AssessmentInterviewController::class, 'update'])
            ->middleware('role:sda');

        Route::put('/{assessment}/conclusion', [AssessmentConclusionController::class, 'update'])
            ->middleware('role:sda');

        // Bagian F: Bukti / Dokumen Pendukung
        Route::get('/{assessment}/files', [AssessmentFileController::class, 'index'])
            ->middleware('role:sda,kadiv,manager');
        Route::post('/{assessment}/files', [AssessmentFileController::class, 'store'])
            ->middleware('role:sda');
        Route::get('/{assessment}/files/{file}/download', [AssessmentFileController::class, 'download'])
            ->whereNumber('file')
            ->middleware('role:sda,kadiv,manager');
        Route::delete('/{assessment}/files/{file}', [AssessmentFileController::class, 'destroy'])
            ->whereNumber('file')
            ->middleware('role:sda');

        Route::get('/{assessment}/test', [AssessmentTestController::class, 'show'])
            ->middleware('role:sda,kadiv');
        Route::put('/{assessment}/test', [AssessmentTestController::class, 'update'])
            ->middleware('role:sda');
        Route::patch('/{assessment}/test', [AssessmentTestController::class, 'update'])
            ->middleware('role:sda');

        Route::post('/{assessment}/submit', [AssessmentWorkflowController::class, 'submit'])
            ->middleware('role:sda');
        Route::post('/{assessment}/kadiv-review', [AssessmentWorkflowController::class, 'kadivReview'])
            ->middleware('role:kadiv');
        Route::post('/{assessment}/manager-review', [AssessmentWorkflowController::class, 'managerReview'])
            ->middleware('role:manager');
        Route::post('/{assessment}/request-revision', [AssessmentWorkflowController::class, 'requestRevision'])
            ->middleware('role:kadiv,manager');
        Route::post('/{assessment}/reject', [AssessmentWorkflowController::class, 'reject'])
            ->middleware('role:manager');
        Route::post('/{assessment}/approve', [AssessmentWorkflowController::class, 'approve'])
            ->middleware('role:kadiv,manager');
        Route::post('/{assessment}/complete', [AssessmentWorkflowController::class, 'complete'])
            ->middleware('role:manager');
    });
});

<?php

$configCache = sys_get_temp_dir()
    .DIRECTORY_SEPARATOR
    .'lazismu-phpunit-config-'
    .bin2hex(random_bytes(16))
    .'.php';

putenv('APP_CONFIG_CACHE='.$configCache);
$_ENV['APP_CONFIG_CACHE'] = $configCache;
$_SERVER['APP_CONFIG_CACHE'] = $configCache;

register_shutdown_function(static function () use ($configCache): void {
    if (is_link($configCache)) {
        error_log('Refusing to remove a symlink at the temporary PHPUnit config-cache path.');

        return;
    }

    if (is_file($configCache) && ! unlink($configCache)) {
        error_log('Unable to remove the temporary PHPUnit config-cache file.');
    }
});

require dirname(__DIR__).'/vendor/autoload.php';

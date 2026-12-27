import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readRepoFile(relativePath) {
  return readFileSync(resolve(ROOT, relativePath), 'utf8');
}

test('assetlinks.json es válido, coincide con applicationId y tiene huella SHA-256 de 32 bytes', () => {
  const assetlinks = JSON.parse(readRepoFile('public/.well-known/assetlinks.json'));
  assert.ok(Array.isArray(assetlinks) && assetlinks.length > 0, 'assetlinks.json debe ser un array no vacío');

  const gradle = readRepoFile('android/app/build.gradle');
  const appIdMatch = gradle.match(/applicationId\s+["']([^"']+)["']/);
  assert.ok(appIdMatch, 'No se encontró applicationId en android/app/build.gradle');
  const applicationId = appIdMatch[1];

  const entry = assetlinks.find((item) => item?.target?.namespace === 'android_app');
  assert.ok(entry, 'Falta una entrada con namespace android_app');
  assert.ok(
    Array.isArray(entry.relation) &&
      entry.relation.includes('delegate_permission/common.handle_all_urls'),
    'Falta la relación delegate_permission/common.handle_all_urls'
  );
  assert.equal(entry.target.package_name, applicationId);

  const fingerprints = entry.target.sha256_cert_fingerprints;
  assert.ok(
    Array.isArray(fingerprints) && fingerprints.length > 0,
    'sha256_cert_fingerprints debe contener al menos una huella'
  );

  for (const fp of fingerprints) {
    assert.match(
      fp,
      /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i,
      `La huella SHA-256 debe tener exactamente 32 bytes en hexadecimal: ${fp}`
    );
  }
});

test('el workflow de Pages incluye include-hidden-files: true en upload-pages-artifact', () => {
  const workflow = readRepoFile('.github/workflows/desplegar-pages.yml');
  const uploadStepMatch = workflow.match(
    /^([ \t]*)-\s+uses:\s+actions\/upload-pages-artifact@[^\n]+(?:\n(?:\1[ \t]+.*|\s*))*$/m
  );
  assert.ok(uploadStepMatch, 'No se encontró el paso actions/upload-pages-artifact');
  assert.match(
    uploadStepMatch[0],
    /^\s+include-hidden-files:\s*true\s*$/m,
    'El paso actions/upload-pages-artifact debe definir include-hidden-files: true'
  );
});

test('DEFAULT_URL del AndroidManifest usa el host del fichero CNAME', () => {
  const cnameHost = readRepoFile('CNAME').trim();
  assert.ok(cnameHost.length > 0, 'CNAME no debe estar vacío');

  const manifest = readRepoFile('android/app/src/main/AndroidManifest.xml');
  const defaultUrlMatch = manifest.match(
    /<meta-data\s+[^>]*android:name="android\.support\.customtabs\.trusted\.DEFAULT_URL"[^>]*android:value="([^"]+)"/
  );
  assert.ok(defaultUrlMatch, 'No se encontró DEFAULT_URL en AndroidManifest.xml');

  const url = new URL(defaultUrlMatch[1]);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.host, cnameHost);
});

test('AndroidManifest declara ManageDataLauncherActivity con MANAGE_SPACE_URL del host CNAME', () => {
  const cnameHost = readRepoFile('CNAME').trim();
  const manifest = readRepoFile('android/app/src/main/AndroidManifest.xml');

  const activityMatch = manifest.match(
    /<activity\b[^>]*android:name="com\.google\.androidbrowserhelper\.trusted\.ManageDataLauncherActivity"[^>]*>[\s\S]*?<\/activity>/
  );
  assert.ok(
    activityMatch,
    'Falta declarar com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity en AndroidManifest.xml'
  );

  const manageSpaceUrlMatch = activityMatch[0].match(
    /<meta-data\s+[^>]*android:name="android\.support\.customtabs\.trusted\.MANAGE_SPACE_URL"[^>]*android:value="([^"]+)"/
  );
  assert.ok(
    manageSpaceUrlMatch,
    'Falta meta-data android.support.customtabs.trusted.MANAGE_SPACE_URL en ManageDataLauncherActivity'
  );

  const url = new URL(manageSpaceUrlMatch[1]);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.host, cnameHost);
});

test('AndroidManifest declara MainActivity como actividad lanzadora en lugar de LauncherActivity', () => {
  const manifest = readRepoFile('android/app/src/main/AndroidManifest.xml');

  assert.doesNotMatch(
    manifest,
    /android:name="com\.google\.androidbrowserhelper\.trusted\.LauncherActivity"/,
    'AndroidManifest no debe declarar com.google.androidbrowserhelper.trusted.LauncherActivity directamente'
  );

  const mainActivityMatch = manifest.match(
    /<activity\b[^>]*android:name="\.MainActivity"[^>]*>[\s\S]*?<\/activity>/
  );
  assert.ok(mainActivityMatch, 'Falta declarar .MainActivity en AndroidManifest.xml');
  assert.match(
    mainActivityMatch[0],
    /<action\s+android:name="android\.intent\.action\.MAIN"\s*\/>/,
    '.MainActivity debe incluir action MAIN'
  );
  assert.match(
    mainActivityMatch[0],
    /<category\s+android:name="android\.intent\.category\.LAUNCHER"\s*\/>/,
    '.MainActivity debe incluir category LAUNCHER'
  );
  assert.match(
    mainActivityMatch[0],
    /android:name="android\.support\.customtabs\.trusted\.DEFAULT_URL"/,
    '.MainActivity debe conservar los meta-data de TWA (DEFAULT_URL)'
  );
});

test('DelegationService registra el ExtraCommandHandler propio sin lanzar actividades para checkAndroidLocationPermission', () => {
  const delegationService = readRepoFile(
    'android/app/src/main/java/ng/foo/gasolinera/DelegationService.java'
  );
  assert.doesNotMatch(
    delegationService,
    /new\s+LocationDelegationExtraCommandHandler\s*\(/,
    'DelegationService no debe registrar LocationDelegationExtraCommandHandler directamente'
  );
  assert.match(
    delegationService,
    /registerExtraCommandHandler\(\s*new\s+SafeLocationDelegationExtraCommandHandler\(\)\s*\)/,
    'DelegationService debe registrar SafeLocationDelegationExtraCommandHandler'
  );

  const handlerSource = readRepoFile(
    'android/app/src/main/java/ng/foo/gasolinera/SafeLocationDelegationExtraCommandHandler.java'
  );
  assert.match(
    handlerSource,
    /implements\s+ExtraCommandHandler/,
    'El handler propio debe implementar ExtraCommandHandler'
  );
  assert.match(
    handlerSource,
    /"checkAndroidLocationPermission"/,
    'El handler propio debe interceptar checkAndroidLocationPermission'
  );
  assert.match(
    handlerSource,
    /"locationPermissionResult"/,
    'El handler propio debe devolver locationPermissionResult en el callback'
  );
  assert.match(
    handlerSource,
    /checkSelfPermission\(/,
    'El handler propio debe comprobar el permiso con checkSelfPermission'
  );
  assert.doesNotMatch(
    handlerSource,
    /startActivity|PermissionRequestActivity/,
    'El handler propio no debe llamar a startActivity ni usar PermissionRequestActivity'
  );
});

test('AndroidManifest usa las claves androix para NAVIGATION_BAR_DIVIDER_COLOR y colores sin raya blanca en OLED', () => {
  const manifest = readRepoFile('android/app/src/main/AndroidManifest.xml');

  assert.doesNotMatch(
    manifest,
    /android:name="android\.support\.customtabs\.trusted\.NAVIGATION_BAR_DIVIDER_COLOR(_DARK)?"/,
    'androidbrowserhelper ignora android.support.customtabs.trusted.NAVIGATION_BAR_DIVIDER_COLOR* y cae al color claro en modo oscuro'
  );
  assert.match(
    manifest,
    /<meta-data\s+[^>]*android:name="androix\.browser\.trusted\.NAVIGATION_BAR_DIVIDER_COLOR"[^>]*android:resource="@color\/navigationDividerColor"/,
    'Falta meta-data androix.browser.trusted.NAVIGATION_BAR_DIVIDER_COLOR'
  );
  assert.match(
    manifest,
    /<meta-data\s+[^>]*android:name="androix\.browser\.trusted\.NAVIGATION_BAR_DIVIDER_COLOR_DARK"[^>]*android:resource="@color\/navigationDividerColorDark"/,
    'Falta meta-data androix.browser.trusted.NAVIGATION_BAR_DIVIDER_COLOR_DARK'
  );

  const colors = readRepoFile('android/app/src/main/res/values/colors.xml');
  assert.match(colors, /<color name="navigationDividerColor">#00000000<\/color>/);
  assert.match(colors, /<color name="navigationDividerColorDark">#00000000<\/color>/);
  assert.match(colors, /<color name="navigationColorDark">#000000<\/color>/);

  const nightColors = readRepoFile('android/app/src/main/res/values-night/colors.xml');
  assert.match(nightColors, /<color name="backgroundColor">#000000<\/color>/);
});

package ng.foo.gasolinera;

import android.Manifest;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

public class MainActivity extends LauncherActivity {

    private static final int REQUEST_LOCATION_PERMISSION = 1001;

    private static final String[] LOCATION_PERMISSIONS = new String[] {
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
    };

    private static final String STATE_TWA_LAUNCHED = "ng.foo.gasolinera.TWA_LAUNCHED";
    private static final String STATE_PERMISSION_REQUESTED = "ng.foo.gasolinera.PERMISSION_REQUESTED";
    private static final String STATE_SHOWING_DIALOG = "ng.foo.gasolinera.SHOWING_DIALOG";
    private static final String STATE_WAITING_FOR_SETTINGS = "ng.foo.gasolinera.WAITING_FOR_SETTINGS";

    private boolean mTwaLaunched;
    private boolean mPermissionRequested;
    private boolean mShowingDialog;
    private boolean mWaitingForSettings;
    private AlertDialog mDialog;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        if (savedInstanceState != null) {
            mTwaLaunched = savedInstanceState.getBoolean(STATE_TWA_LAUNCHED, false);
            mPermissionRequested = savedInstanceState.getBoolean(STATE_PERMISSION_REQUESTED, false);
            mShowingDialog = savedInstanceState.getBoolean(STATE_SHOWING_DIALOG, false);
            mWaitingForSettings = savedInstanceState.getBoolean(STATE_WAITING_FOR_SETTINGS, false);
        }

        super.onCreate(savedInstanceState);

        if (isFinishing() || mTwaLaunched) {
            return;
        }

        if (hasLocationPermission()) {
            launchTwa();
            return;
        }

        if (mWaitingForSettings) {
            return;
        }

        if (mShowingDialog) {
            showDeniedDialog();
            return;
        }

        if (!mPermissionRequested) {
            mPermissionRequested = true;
            requestPermissions(LOCATION_PERMISSIONS, REQUEST_LOCATION_PERMISSION);
        }
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        return !mTwaLaunched && hasLocationPermission();
    }

    @Override
    protected void launchTwa() {
        if (mTwaLaunched || isFinishing()) {
            return;
        }
        mTwaLaunched = true;
        mPermissionRequested = false;
        mShowingDialog = false;
        mWaitingForSettings = false;
        dismissDialog();
        super.launchTwa();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_LOCATION_PERMISSION) {
            return;
        }
        mPermissionRequested = false;

        if (isFinishing() || mTwaLaunched) {
            return;
        }

        if (hasLocationPermission() || isAnyGranted(grantResults)) {
            launchTwa();
        } else {
            showDeniedDialog();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (isFinishing() || mTwaLaunched) {
            return;
        }
        if (mWaitingForSettings) {
            mWaitingForSettings = false;
            if (hasLocationPermission()) {
                launchTwa();
            } else {
                showDeniedDialog();
            }
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putBoolean(STATE_TWA_LAUNCHED, mTwaLaunched);
        outState.putBoolean(STATE_PERMISSION_REQUESTED, mPermissionRequested);
        outState.putBoolean(STATE_SHOWING_DIALOG, mShowingDialog);
        outState.putBoolean(STATE_WAITING_FOR_SETTINGS, mWaitingForSettings);
    }

    @Override
    protected void onDestroy() {
        dismissDialog();
        super.onDestroy();
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    private static boolean isAnyGranted(int[] grantResults) {
        if (grantResults == null || grantResults.length == 0) {
            return false;
        }
        for (int result : grantResults) {
            if (result == PackageManager.PERMISSION_GRANTED) {
                return true;
            }
        }
        return false;
    }

    private int dialogTheme() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return android.R.style.Theme_DeviceDefault_Dialog_Alert;
        }
        int nightMode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMode == Configuration.UI_MODE_NIGHT_YES
                ? android.R.style.Theme_Material_Dialog_Alert
                : android.R.style.Theme_Material_Light_Dialog_Alert;
    }

    private void showDeniedDialog() {
        if (mTwaLaunched || isFinishing() || isDestroyed()) {
            return;
        }
        if (mDialog != null && mDialog.isShowing()) {
            return;
        }
        mShowingDialog = true;
        mDialog = new AlertDialog.Builder(this, dialogTheme())
                .setTitle(R.string.location_dialog_title)
                .setMessage(R.string.location_dialog_message)
                .setCancelable(true)
                .setPositiveButton(R.string.location_dialog_open_settings, (dialog, which) -> {
                    mShowingDialog = false;
                    mDialog = null;
                    openAppSettings();
                })
                .setNegativeButton(R.string.location_dialog_continue, (dialog, which) -> {
                    mShowingDialog = false;
                    mDialog = null;
                    launchTwa();
                })
                .setOnCancelListener(dialog -> {
                    mShowingDialog = false;
                    mDialog = null;
                    launchTwa();
                })
                .create();
        mDialog.show();
    }

    private void openAppSettings() {
        Intent intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getPackageName(), null)
        );
        try {
            mWaitingForSettings = true;
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            mWaitingForSettings = false;
            launchTwa();
        }
    }

    private void dismissDialog() {
        if (mDialog != null) {
            if (mDialog.isShowing()) {
                mDialog.dismiss();
            }
            mDialog = null;
        }
    }
}

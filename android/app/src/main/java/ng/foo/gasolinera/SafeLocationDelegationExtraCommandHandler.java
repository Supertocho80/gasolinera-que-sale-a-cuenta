package ng.foo.gasolinera;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.RemoteException;

import androidx.browser.trusted.TrustedWebActivityCallbackRemote;

import com.google.androidbrowserhelper.locationdelegation.LocationDelegationExtraCommandHandler;
import com.google.androidbrowserhelper.trusted.ExtraCommandHandler;

public class SafeLocationDelegationExtraCommandHandler implements ExtraCommandHandler {

    private static final String COMMAND_CHECK_LOCATION_PERMISSION = "checkAndroidLocationPermission";
    private static final String KEY_LOCATION_PERMISSION_RESULT = "locationPermissionResult";
    private static final String KEY_SUCCESS = "success";

    private final LocationDelegationExtraCommandHandler mDelegate =
            new LocationDelegationExtraCommandHandler();

    @Override
    public Bundle handleExtraCommand(
            Context context,
            String commandName,
            Bundle args,
            TrustedWebActivityCallbackRemote callback
    ) {
        if (COMMAND_CHECK_LOCATION_PERMISSION.equals(commandName)) {
            Bundle result = new Bundle();
            if (callback == null) {
                result.putBoolean(KEY_SUCCESS, false);
                return result;
            }

            Bundle callbackArgs = new Bundle();
            callbackArgs.putBoolean(KEY_LOCATION_PERMISSION_RESULT, hasLocationPermission(context));
            try {
                callback.runExtraCallback(COMMAND_CHECK_LOCATION_PERMISSION, callbackArgs);
                result.putBoolean(KEY_SUCCESS, true);
            } catch (RemoteException e) {
                result.putBoolean(KEY_SUCCESS, false);
            }
            return result;
        }

        return mDelegate.handleExtraCommand(context, commandName, args, callback);
    }

    private static boolean hasLocationPermission(Context context) {
        return context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
                || context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }
}
